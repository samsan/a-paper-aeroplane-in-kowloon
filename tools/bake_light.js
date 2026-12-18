// Indirect light of the city, for the afternoon and for the night -> data/light-{day,night}.bin.gz, data/light.json
// deno run --allow-read --allow-write tools/bake_light.js        (about a minute on 8 threads)
//
// A grid of probes, 1 m apart, gathers the light arriving from every direction: sky, sunlit walls, lamps, and
// light already bounced off other walls (three rounds). Each probe stores the mean radiance (rgb) and the
// direction it mostly comes from, so that walls facing the light end up brighter than walls facing away.
import { Solids, groundY, setTerrain } from '../src/collision.js';
import { createLayout } from '../src/layout.js';
import { GRID, LAMP_REACH, MOODS, SUN, TOP, lampPower } from '../src/light-grid.js';

const VOXEL = 0.5; // metres; the walls the light bounces off
const V = { nx: GRID.nx / VOXEL, ny: Math.round(GRID.ny * GRID.dy / VOXEL), nz: GRID.nz / VOXEL };
const strideY = V.nx, strideZ = V.nx * V.ny;
const AIR = 0, PLASTER = 1, DARK = 2; // DARK: below the ground surface
const ALBEDO = { 1: [0.46, 0.43, 0.37], 2: [0.2, 0.19, 0.17] };

if (typeof WorkerGlobalScope === 'undefined') await main(); else self.onmessage = (e) => work(e.data);

async function main() {
  const data = new URL('../data/', import.meta.url), read = (n) => JSON.parse(Deno.readTextFileSync(new URL(n, data)));
  setTerrain(read('terrain.json'), Deno.readFileSync(new URL('terrain.bin', data)).buffer);
  const solids = new Solids(), layout = createLayout(read('plan.json'), read('survey.json'), read('osm.json'), solids);
  const sky = JSON.parse(Deno.readTextFileSync(new URL('../assets/sky.json', import.meta.url)));
  let t = performance.now();
  const lap = (what) => { console.log(what, ((performance.now() - t) / 1000).toFixed(1) + ' s'); t = performance.now(); };

  const shared = (type, n) => new type(new SharedArrayBuffer(n * type.BYTES_PER_ELEMENT));
  const vox = shared(Uint8Array, V.nx * V.ny * V.nz), dist = shared(Uint8Array, vox.length), floor = shared(Float32Array, V.nx * V.nz);
  for (let k = 0; k < V.nz; k++) for (let i = 0; i < V.nx; i++) {
    const cols = [[.25, .25], [.75, .25], [.25, .75], [.75, .75]].map(([a, b]) => solids.column(GRID.x + (i + a) * VOXEL, GRID.z + (k + b) * VOXEL));
    const ground = groundY(GRID.x + (i + .5) * VOXEL, GRID.z + (k + .5) * VOXEL);
    floor[k * V.nx + i] = (ground - GRID.y) / VOXEL;
    for (let j = 0; j < V.ny; j++) {
      const y = GRID.y + (j + .5) * VOXEL;
      let n = 0; for (const c of cols) if (y < c.full || (y > c.ceil && y < c.roof)) n++;
      vox[k * strideZ + j * strideY + i] = y < ground ? DARK : n > 1 ? PLASTER : AIR;
    }
  }
  // steps to the nearest wall, so that rays can skip empty space
  for (let i = 0; i < vox.length; i++) dist[i] = vox[i] ? 0 : 60;
  const around = []; for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (c < 0 || (c === 0 && (b < 0 || (b === 0 && a < 0)))) around.push(c * strideZ + b * strideY + a);
  for (const way of [1, -1]) for (let i = way > 0 ? 0 : dist.length - 1; i >= 0 && i < dist.length; i += way) {
    let d = dist[i]; if (!d) continue;
    for (const o of around) { const v = dist[i + o * way] ?? 60; if (v + 1 < d) d = v + 1; }
    dist[i] = d;
  }
  lap('voxels');

  const n = GRID.nx * GRID.ny * GRID.nz;
  // probe positions: the free voxel closest to the middle of the cell; none -> filled in from the neighbours later
  const at = shared(Float32Array, n * 3), valid = shared(Uint8Array, n);
  for (let k = 0; k < GRID.nz; k++) for (let j = 0; j < GRID.ny; j++) for (let i = 0; i < GRID.nx; i++) {
    const p = (k * GRID.ny + j) * GRID.nx + i, y0 = (j * GRID.dy) / VOXEL, y1 = ((j + 1) * GRID.dy) / VOXEL;
    let best = 99;
    for (let c = k * 2; c < k * 2 + 2; c++) for (let b = Math.floor(y0); b < Math.min(V.ny, y1); b++) for (let a = i * 2; a < i * 2 + 2; a++) {
      if (vox[c * strideZ + b * strideY + a]) continue;
      const d = Math.abs(b + .5 - (y0 + y1) / 2) - .3 * Math.min(3, dist[c * strideZ + b * strideY + a]);
      if (d < best) { best = d; valid[p] = 1; at[p * 3] = a + .5; at[p * 3 + 1] = b + .5; at[p * 3 + 2] = c + .5; }
    }
  }
  console.log('probes', n, 'in the open', valid.reduce((a, b) => a + b, 0), 'lamps', layout.lamps.length);

  const workers = Array.from({ length: navigator.hardwareConcurrency }, () => new Worker(import.meta.url, { type: 'module' }));
  const run = (msg) => Promise.all(workers.map((w, id) => new Promise((ok, no) => { w.onmessage = ok; w.onerror = no; w.postMessage({ ...msg, id, of: workers.length }); })));
  const common = { vox, dist, floor, at, valid, lamps: layout.lamps, sky: sky.low };
  for (const mood of Object.keys(MOODS)) {
    let from = shared(Float32Array, n * 7);
    for (const [round, rays] of [[0, 96], [1, 96], [2, 192]]) {
      const to = shared(Float32Array, n * 7);
      await run({ ...common, mood, round, rays, from, to });
      fill(to, valid, n);
      from = to;
      lap(`${mood}, round ${round + 1}`);
    }
    await write(from, new URL(`light-${mood}.bin.gz`, data), n);
  }
  workers.forEach((w) => w.terminate());
}

// Probes inside walls take the mean of their open neighbours, or wall surfaces would sample darkness.
function fill(f, valid, n) {
  let known = Uint8Array.from(valid);
  const steps = [1, -1, GRID.nx, -GRID.nx, GRID.nx * GRID.ny, -GRID.nx * GRID.ny];
  for (let pass = 0; pass < 4; pass++) {
    const next = Uint8Array.from(known);
    for (let p = 0; p < n; p++) if (!known[p]) {
      let m = 0; const sum = new Float64Array(7);
      for (const s of steps) if (known[p + s]) { m++; for (let c = 0; c < 7; c++) sum[c] += f[(p + s) * 7 + c]; }
      if (m) { for (let c = 0; c < 7; c++) f[p * 7 + c] = sum[c] / m; next[p] = 1; }
    }
    known = next;
  }
}

async function write(f, url, n) {
  const out = new Uint8Array(n * 8);
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let p = 0; p < n; p++) {
    const s = p * 7, lum = f[s] * .2126 + f[s + 1] * .7152 + f[s + 2] * .0722 || 1e-9;
    for (let c = 0; c < 3; c++) { out[p * 4 + c] = byte((f[s + c] / TOP) ** .25); out[(n + p) * 4 + c] = byte(f[s + 3 + c] / lum * .5 + .5); }
    out[p * 4 + 3] = 255; out[(n + p) * 4 + 3] = byte(Math.sqrt(f[s + 6]));
  }
  const gz = new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  Deno.writeFileSync(url, gz);
  console.log(url.pathname.split('/').pop(), (gz.length / 1e6).toFixed(1) + ' MB');
}

function work({ vox, dist, floor, at, valid, lamps, sky, mood, round, rays, from, to, id, of }) {
  const M = MOODS[mood], { nx, ny, nz } = V;
  // March from a point in voxel units. Returns the distance, or -1 for the open sky; hit* describe the wall.
  let hitI = 0, hx = 0, hy = 0, hz = 0, nX = 0, nY = 0, nZ = 0;
  const march = (x, y, z, dx, dy, dz, max) => {
    const fast = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
    let t = 0, px = Math.floor(x), py = Math.floor(y), pz = Math.floor(z);
    while (t < max) {
      const X = x + dx * t, Y = y + dy * t, Z = z + dz * t, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z);
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
      const c = k * strideZ + j * strideY + i, d = dist[c];
      if (!d) {
        hitI = c; hx = X; hy = Y; hz = Z; nX = nY = nZ = 0;
        const a = i !== px ? Math.abs(dx) : 0, b = j !== py ? Math.abs(dy) : 0, e = k !== pz ? Math.abs(dz) : 0;
        if (b >= a && b >= e) nY = -Math.sign(dy); else if (a >= e) nX = -Math.sign(dx); else nZ = -Math.sign(dz);
        return t;
      }
      px = i; py = j; pz = k;
      t += Math.max(.35, d - 1) / fast;
    }
    return max;
  };
  // light gathered in the previous round, at a point just off a wall, for that wall's normal (irradiance / pi)
  const E = [0, 0, 0];
  const gathered = (x, y, z) => {
    const i = Math.min(GRID.nx - 1, Math.max(0, Math.floor(x * VOXEL))), j = Math.min(GRID.ny - 1, Math.max(0, Math.floor(y * VOXEL / GRID.dy))), k = Math.min(GRID.nz - 1, Math.max(0, Math.floor(z * VOXEL)));
    const s = ((k * GRID.ny + j) * GRID.nx + i) * 7, lum = from[s] * .2126 + from[s + 1] * .7152 + from[s + 2] * .0722 || 1e-9;
    const g = Math.max(0, 1 + 2 * (from[s + 3] * nX + from[s + 4] * nY + from[s + 5] * nZ) / lum);
    for (let c = 0; c < 3; c++) E[c] = from[s + c] * g;
  };
  const dirs = [];
  for (let r = 0; r < rays; r++) {
    const y = 1 - (2 * r + 1) / rays, a = r * 2.399963, s = Math.sqrt(1 - y * y);
    const d = [Math.cos(a) * s, y, Math.sin(a) * s];
    // radiance of the sky in that direction; the picture has the sun in the middle column
    const el = Math.max(0, Math.asin(y) / Math.PI * 2), turn = Math.atan2(d[2], d[0]) - Math.atan2(SUN[2], SUN[0]);
    const u = ((turn / (2 * Math.PI) + .5) % 1 + 1) % 1, px = sky[Math.min(7, Math.floor((1 - el) * 8))][Math.min(31, Math.floor(u * 32))];
    const below = y < 0 ? .45 : 1; // past the edge of the grid: roofs and ground, dimmer than the sky
    dirs.push({ d, sky: px.map((v, c) => v * M.sky[c] * below) });
  }
  const near = new Map(), cell = LAMP_REACH; // lamps by square
  lamps.forEach((l) => { const key = Math.floor(l.x / cell) * 1000 + Math.floor(l.z / cell); near.has(key) ? near.get(key).push(l) : near.set(key, [l]); });

  for (let k = id; k < GRID.nz; k += of) for (let p = k * GRID.ny * GRID.nx; p < (k + 1) * GRID.ny * GRID.nx; p++) {
    if (!valid[p]) continue;
    const x = at[p * 3], y = at[p * 3 + 1], z = at[p * 3 + 2], o = p * 7;
    let r0 = 0, r1 = 0, r2 = 0, lx = 0, ly = 0, lz = 0, open = 0;
    const add = (a, b, c, d) => { r0 += a; r1 += b; r2 += c; const l = a * .2126 + b * .7152 + c * .0722; lx += l * d[0]; ly += l * d[1]; lz += l * d[2]; };
    for (const { d, sky: s } of dirs) {
      const t = march(x, y, z, d[0], d[1], d[2], 900);
      if (t < 0) { add(s[0], s[1], s[2], d); if (d[1] > 0) open++; continue; }
      const al = ALBEDO[vox[hitI]], qx = hx + nX * .6 - d[0] * .1, qy = hy + nY * .6 - d[1] * .1, qz = hz + nZ * .6 - d[2] * .1;
      if (round) gathered(qx, qy, qz); else E[0] = E[1] = E[2] = 0;
      const cos = nX * SUN[0] + nY * SUN[1] + nZ * SUN[2], keep = [nX, nY, nZ];
      const sun = cos > 0 && M.sun[0] && march(qx, qy, qz, ...SUN, 900) < 0 ? cos / Math.PI : 0;
      const glow = keep[1] === 0 && hy > floor[Math.min(nz - 1, Math.max(0, Math.floor(qz))) * nx + Math.min(nx - 1, Math.max(0, Math.floor(qx)))] + 8 ? 1 : 0; // lit windows, averaged over the wall
      add(al[0] * (E[0] + sun * M.sun[0]) + glow * M.windows[0], al[1] * (E[1] + sun * M.sun[1]) + glow * M.windows[1], al[2] * (E[2] + sun * M.sun[2]) + glow * M.windows[2], d);
    }
    const w = 1 / rays;
    let m = [r0 * w, r1 * w, r2 * w, lx * w, ly * w, lz * w];
    const wx = x * VOXEL + GRID.x, wy = y * VOXEL + GRID.y, wz = z * VOXEL + GRID.z;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const l of near.get((Math.floor(wx / cell) + a) * 1000 + Math.floor(wz / cell) + b) ?? []) {
      if (l.kind === 'street' && !M.street) continue;
      const dx = l.x - wx, dy = l.y - wy, dz = l.z - wz, d = Math.hypot(dx, dy, dz);
      if (d > LAMP_REACH) continue;
      const u = [dx / d, dy / d, dz / d], front = l.kind === 'street' ? Math.max(.1, u[1]) : .35 + .65 * Math.max(0, -(u[0] * l.nx + u[2] * l.nz));
      if (d > 1 && march(x, y, z, u[0], u[1], u[2], d / VOXEL - 1.2) < d / VOXEL - 1.3) continue;
      const e = lampPower(l, M) * front / (4 * Math.PI) / Math.max(.35, d * d) * (1 - d / LAMP_REACH) ** .5;
      const c = l.color, lum = c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
      m = [m[0] + e * c[0], m[1] + e * c[1], m[2] + e * c[2], m[3] + e * lum * u[0], m[4] + e * lum * u[1], m[5] + e * lum * u[2]];
    }
    for (let c = 0; c < 6; c++) to[o + c] = m[c];
    to[o + 6] = open / (rays / 2);
  }
  self.postMessage('done');
}
