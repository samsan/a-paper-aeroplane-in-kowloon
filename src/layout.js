// Where everything stands. Pure logic, no three.js: the page, the light baking and the flight tests share it.
import { FLOOR, OVERHANG, addCity, centroid, fromEN, geo, groundY, inside, random } from './collision.js';
export { inside as inBounds };

// Road centre lines, © OpenStreetMap contributors (ODbL).
export const ROADS = [{ w: 11, name: 'Carpenter Road', pts: [[22.33069, 114.18709], [22.33067, 114.18769], [22.33066, 114.18823], [22.33064, 114.18866], [22.33061, 114.18934], [22.33056, 114.19047], [22.33054, 114.19133], [22.33057, 114.19156], [22.33067, 114.19181], [22.33087, 114.19213], [22.33129, 114.19253], [22.33190, 114.19307], [22.33216, 114.19331]].map((p) => geo(...p)) }];
// North-south streets of Kowloon City: metres east of the South Gate (OpenStreetMap).
const CITY_STREETS = [-325, -270, -208, -154, -97, -39, 18, 75, 137];
for (const e of CITY_STREETS) ROADS.push({ w: 9, pts: [fromEN(e, -139), fromEN(e, -520)] });
ROADS.push({ w: 10, pts: [fromEN(-380, -331), fromEN(190, -331)] });
const main = ROADS.slice(0, 1); // and, from the survey, the two roads along the city with the lane behind the slabs

export const PARK = [[-245, 58], [-95, 158], [5, 215], [128, 203], [98, 120], [100, 76], [-101, 72], [-116, 40], [-122, -36], [-132, -60], [-165, -84], [-235, -120]];

export function rect(cx, cz, hx, hz, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]);
}
export function lineDistance(pts, x, z) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}
export const roadDistance = (x, z) => Math.min(...ROADS.map((r) => lineDistance(r.pts, x, z) - r.w / 2));
// Does this wall of the city look on to one of the two streets with shops, to the north and to the east?
export const onStreet = (e) => (e.nz < -.5 || e.nx > .6) && roadDistance((e.a[0] + e.b[0]) / 2 + e.nx * 4, (e.a[1] + e.b[1]) / 2 + e.nz * 4) < 4;
// Points every `gap` metres along a line, moved sideways by `off`.
export function along(pts, gap, off = 0) {
  const out = []; let carry = gap / 2;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az, l = Math.hypot(dx, dz);
    for (; carry < l; carry += gap) out.push({ x: ax + (dx * carry - dz * off) / l, z: az + (dz * carry + dx * off) / l, rot: Math.atan2(dz, dx) });
    carry -= l;
  }
  return out;
}
export function edges(poly) { // outward normals; polygons in plan.json may wind either way
  const sum = poly.reduce((s, a, i) => { const b = poly[(i + 1) % poly.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  const p = sum > 0 ? poly : [...poly].reverse();
  return p.map((a, i) => {
    const b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1e-6;
    return { a, b, l, tx: dx / l, tz: dz / l, nx: dz / l, nz: -dx / l };
  });
}
// Random point at least `margin` from the polygon's edges.
export function spot(poly, margin, rnd) {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  for (let i = 0; i < 25; i++) {
    const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
    if (inside(poly, x, z) && lineDistance([...poly, poly[0]], x, z) > margin) return [x, z];
  }
  return null;
}

export function createLayout(plan, survey, osm, solids) {
  if (main.length === 1) for (const [w, name, pts] of survey.roads) { main.push({ w, name, pts }); ROADS.push(main.at(-1)); }
  const levels = addCity(solids, plan);
  plan.lots.forEach((lot, i) => { // the old halls are taller than one modern storey, with a pitched roof
    if (!lot.kind.startsWith('yamen') && lot.kind !== 'temple') return;
    const [x, z] = centroid(lot.ground), inner = lot.ground.map((p) => [x + (p[0] - x) * .5, z + (p[1] - z) * .5]);
    levels[i].top = levels[i].base + 4;
    solids.stand(lot.ground, levels[i].top); solids.stand(inner, levels[i].top + 1.7);
  });
  const blocks = addBlocks(survey, osm, solids);
  const gate = yamenGate(plan, solids), huts = addHuts(plan, levels, solids);
  const lamps = placeLamps(plan, levels, solids);
  const trees = plantTrees(survey, solids);
  return { levels, blocks, gate, huts, lamps, trees };
}

// Buildings around the city.
function addBlocks(survey, osm, solids) {
  const blocks = [], rnd = random(800), pick = (a) => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
  const add = (poly, floors, kind, color, storey = FLOOR) => {
    const h = poly.map((p) => groundY(...p)), base = kind === 'estate' || kind === 'slab' ? h.reduce((a, b) => a + b) / h.length : Math.min(...h);
    const top = base + floors * storey;
    blocks.push({ poly, floors, storey, kind, color, base, top, seed: 1 + Math.floor(rnd() * 400) });
    solids.prism(poly, top);
  };
  for (const [x, z, hx, hz, rot] of survey.slabs) add(rect(x, z, hx, hz, rot), 8, 'slab', '#cfc4a6', 2.6);
  for (const [x, z] of survey.slabJoints) add(rect(x, z, 4, 5, -0.2), 8, 'joint', '#b9b09a', 2.55);
  for (const t of osm.towers) add(t.poly, t.floors, 'estate', '#e6e2da', 2.75);
  const free = (poly, gap = .5) => poly.every(([x, z]) => solids.top(x, z) < groundY(x, z) + .1 && roadDistance(x, z) > gap), mid = (p) => p[0].map((v, k) => (v + p[2][k]) / 2);
  const infill = (road, from, to, rows, floors) => { // rows of narrow houses along a road
    for (const [depth, off] of rows) for (const p of along(road.pts, 7.2, off)) {
      if (p.x < from[0] || p.x > to[0] || p.z < from[1] || p.z > to[1]) continue;
      const f = pick(floors), poly = rect(p.x, p.z, 3.5, depth / 2, p.rot + between(-.04, .04));
      if (free(poly) && free([mid(poly)])) add(poly, f, f > 2 ? 'tenement' : 'shop', pick(['#c9c1a8', '#b8b5a6', '#a8b4a8', '#c4b196', '#b5aa98', '#cfc8b4']), between(2.8, 3.1));
    }
  };
  const [x0, z0, hx0, hz0, r0] = survey.workshop; add(rect(x0, z0, hx0, hz0, r0), 1, 'shop', '#b9b093', 4.6);
  infill(main[1], [-84, -100], [84, -50], [[7.5, -10.2], [6.5, -18], [5, -24.4]], [1, 2, 2, 3, 3, 4]);   // between the slabs and Tung Tau Tsuen Road
  infill(main[2], [90, -80], [150, 45], [[8, -9], [8, -18], [7, -26.5], [7, -35]], [2, 3, 3, 4, 5]);       // across Tung Tsing Road
  for (const [x, z, hx, hz, rot, h] of survey.flatBuildings) add(rect(x, z, hx, hz, rot), 1, 'flat', '#dcdad0', h);
  // south: the street grid of Kowloon City, kept low under the airport's flight path
  for (let s = 0; s + 1 < CITY_STREETS.length; s++)
    for (const e of [CITY_STREETS[s] + 14, CITY_STREETS[s + 1] - 14])
      for (const [from, to] of [[-152, -322], [-340, -515]])
        for (let n = from; n > to;) {
          const w = between(7, 14), [x, z] = fromEN(e, n - w / 2);
          add(rect(x, z, 9, w / 2 - 0.1, 0.4752), Math.floor(between(4, 9)), 'tenement', pick(['#cfc3aa', '#b9b4a6', '#c4a98f', '#a9b8b0', '#d8d2c2']));
          n -= w;
        }
  // west and north-east: a few blocks towards Lok Fu and the resite area on the hill
  for (let i = 0; i < 40; i++) {
    const x = between(-460, -290), z = between(-200, 60);
    if (roadDistance(x, z) > 24) add(rect(x, z, between(8, 18), 7, 0.5), Math.floor(between(6, 13)), 'estate', pick(['#d8d2c2', '#c9c4b4', '#bfc6bd']));
  }
  for (let i = 0; i < 420; i++) {
    const x = between(-25, 105), z = between(-260, -124), poly = rect(x, z, between(1.8, 4), between(1.5, 2.6), between(-0.5, 0.2));
    if (roadDistance(x, z) > 6 && poly.every(([a, b]) => solids.top(a, b) < groundY(a, b) + 0.1 && !inside(survey.rockSlope, a, b))) add(poly, 1, 'squat', pick(['#b3aea0', '#9a9c96', '#a98c78', '#96a39a', '#bfb49a']), between(2.6, 4.6));
  }
  return blocks;
}

// Keeps the part of a polygon where a * x + b * z < c.
function clip(poly, a, b, c) {
  const out = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], u = a * p[0] + b * p[1] - c, v = a * q[0] + b * q[1] - c;
    if (u < 0) out.push(p);
    if (u < 0 !== v < 0) { const t = u / (u - v); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  });
  return out;
}
// Moves every side outwards by d metres (inwards if negative).
export function grow(poly, d) {
  const s = edges(poly);
  return s.map((e, i) => { const p = s[(i + s.length - 1) % s.length], k = d / Math.max(.35, 1 + e.nx * p.nx + e.nz * p.nz); return [e.a[0] + (e.nx + p.nx) * k, e.a[1] + (e.nz + p.nz) * k]; });
}
export const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;

// What stands on the roofs, after the aerial photograph of 1989: a wide extra storey over part of the building, flush with
// its walls, then sheds of corrugated iron and open shelters. Kinds: room, shed, shelter.
function addHuts(plan, levels, solids) {
  const rnd = random(1987), huts = [], between = (a, b) => a + rnd() * (b - a);
  plan.lots.forEach((lot, i) => {
    if (lot.floors < 5) return;
    const { top } = levels[i], up = lot.upper, long = edges(up).reduce((a, b) => (b.l > a.l ? b : a)), rot = Math.atan2(long.tz, long.tx);
    const add = (kind, poly, h, more) => { huts.push({ lot: i, kind, poly, y: top, h, rot, seed: 1 + Math.floor(rnd() * 400), ...more }); if (kind === 'shelter') solids.hang(poly, top + h - .3, top + h + .05); else solids.hang(poly, top - .1, top + h); }; // from the roof up: below it, where the storeys overhang, is the open alley
    if (lot.kind !== 'school' && rnd() < .66) {
      const across = rnd() < .5, [a, b] = across ? [long.nx, long.nz] : [long.tx, long.tz], d = up.map(([x, z]) => a * x + b * z), lo = Math.min(...d), hi = Math.max(...d), part = between(.34, .72);
      const cut = rnd() < .5 ? clip(up, a, b, lo + (hi - lo) * part) : clip(up, -a, -b, -(hi - (hi - lo) * part));
      if (cut.length > 2 && area(cut) > 7) { const p = grow(cut, -.16); if (area(p) > 5) add('room', p, between(2.2, 2.65)); }
    }
    for (let k = 0, n = Math.min(7, 1 + Math.round(area(up) / 26 + rnd())); k < n; k++) {
      const p = lot.kind === 'school' ? [-9 + k * 3.1 + rnd(), -8 + k * 2.2 * rnd()] : spot(up, .9, rnd); if (!p) break;
      let hx = between(.9, 2.3), hz = between(.8, 1.5), poly; const turn = rot + (rnd() < .2 ? between(-.3, .3) : 0);
      const fits = () => (poly = rect(p[0], p[1], hx, hz, turn)).every((c) => inside(up, ...c) && solids.top(...c) < top + .1); // never over the edge of the roof
      for (let t = 0; t < 5 && !fits(); t++) { hx *= .8; hz *= .85; }
      if (hx < .6 || !fits() || solids.top(...p) > top + .1) continue;
      add(rnd() < .62 ? 'shed' : 'shelter', poly, between(1.8, 2.35), { drop: between(.15, .45), x: p[0], z: p[1], hx, hz, rot: turn });
    }
  });
  return huts;
}

// Entrance of the yamen, between the two southern wings: a porch with granite columns and a doorway under a granite lintel.
// The plane can fly through. Corner a, u along the front, v inwards.
function yamenGate(plan, solids) {
  const lot = (k) => plan.lots.find((l) => l.kind === k).ground, [, , a] = lot('yamen-front'), b = lot('yamen-east')[3], w = Math.hypot(b[0] - a[0], b[1] - a[1]), depth = 4.2;
  const u = [(b[0] - a[0]) / w, (b[1] - a[1]) / w], v = [u[1], -u[0]], at = (s, d) => [a[0] + u[0] * s + v[0] * d, a[1] + u[1] * s + v[1] * d];
  const base = Math.max(groundY(...at(0, 0)), groundY(...at(w, 0)), groundY(...at(w / 2, depth))) + .3, top = base + 3.5, wall = 1.5, door = .85;
  const part = (s0, s1, d0, d1) => [at(s0, d0), at(s1, d0), at(s1, d1), at(s0, d1)];
  solids.stand(part(0, w, 0, depth), base); solids.hang(part(-.2, w + .2, -.4, depth + .4), top - .1, top + 1.5);
  solids.stand(part(0, w / 2 - door, wall, wall + .4), top); solids.stand(part(w / 2 + door, w, wall, wall + .4), top); solids.hang(part(0, w, wall, wall + .4), base + 2.6, top);
  return { at, part, w, depth, base, top, wall, door, poly: part(0, w, 0, depth) };
}

// power: irradiance one metre in front of the lamp, where 1 is the open sky on a horizontal surface by day.
function placeLamps(plan, levels, solids) {
  const rnd = random(77), lamps = [];
  const far = (x, z, d) => lamps.every((l) => Math.hypot(l.x - x, l.z - z) > d);
  plan.lots.forEach((lot, i) => {
    for (const e of edges(lot.ground)) {
      if (e.l < 1.4) continue;
      const t = 0.3 + rnd() * 0.4, x = e.a[0] + (e.b[0] - e.a[0]) * t, z = e.a[1] + (e.b[1] - e.a[1]) * t, g = groundY(x, z);
      const clear = solids.ray(x + e.nx * 0.2, g + 3, z + e.nz * 0.2, e.nx, 0, e.nz, 9, 0.2);
      if (clear < 0.5) continue;
      const street = clear > 4 && onStreet(e), open = street || clear > 8;
      if (lot.kind.startsWith('yamen') || lot.kind === 'temple') {
        if (far(x, z, 6)) lamps.push({ x: x + e.nx * 0.15, y: g + 2.3, z: z + e.nz * 0.15, nx: e.nx, nz: e.nz, kind: 'bulb', color: [1, 0.62, 0.3], power: 0.07 });
      } else if (street) {
        if (far(x, z, 3.4)) lamps.push({ x: x + e.nx * 0.5, y: g + 3.1, z: z + e.nz * 0.5, nx: e.nx, nz: e.nz, kind: 'shop', color: [[0.95, 1, 0.95], [1, 0.82, 0.6], [0.8, 1, 0.92], [1, 0.7, 0.66]][Math.floor(rnd() * 4)], power: 0.34 });
      } else if (!open && far(x, z, 5.5)) {
        lamps.push({ x: x + e.nx * 0.12, y: g + 2.95, z: z + e.nz * 0.12, nx: e.nx, nz: e.nz, kind: 'tube', color: rnd() < 0.8 ? [0.82, 1, 0.94] : [1, 0.72, 0.42], power: 0.06 });
      }
    }
  });
  for (const r of main) for (const side of [-1, 1])
    along(r.pts, 34, side * (r.w / 2 + 0.8)).forEach((p, k) => {
      if (k % 2 === (side > 0 ? 1 : 0) || Math.hypot(p.x, p.z) > 330 || solids.top(p.x, p.z) > groundY(p.x, p.z) + 0.1) return;
      const nx = Math.sin(p.rot) * side, nz = -Math.cos(p.rot) * side;
      lamps.push({ x: p.x + nx * 1.6, y: groundY(p.x, p.z) + 8.2, z: p.z + nz * 1.6, nx, nz, kind: 'street', color: [0.84, 0.94, 1], power: 8 });
    });
  return lamps;
}


const noisy = (x, z) => Math.sin(x * .11 + 2) * Math.cos(z * .13) + Math.sin(x * .047 - z * .061) > .35; // scrub grows in patches

// The park of 1989 was new: a few saplings and scrub on bare earth. Old trees stand by the courts, the road and on the hill.
function plantTrees(survey, solids) {
  const trees = [], rnd = random(41), between = (a, b) => a + rnd() * (b - a);
  const clear = (x, z, r) => solids.top(x, z) < groundY(x, z) + 0.1 && solids.top(x + r, z) < groundY(x + r, z) + 0.1 && solids.top(x - r, z) < groundY(x - r, z) + 0.1 && solids.top(x, z + r) < groundY(x, z + r) + 0.1 && solids.top(x, z - r) < groundY(x, z - r) + 0.1;
  const plant = (kind, x, z, s, gap = 4) => {
    if (!clear(x, z, 1.5) || roadDistance(x, z) < 1 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < gap)) return;
    trees.push({ kind, x, z, y: groundY(x, z), s, rot: rnd() * 6.283, v: rnd() });
  };
  const onPath = (x, z) => survey.paths.some(([w, p]) => lineDistance(p, x, z) < w / 2 + 1.2) || lineDistance(survey.footbridge, x, z) < 4
    || Math.hypot(x - survey.amphitheatre[0], z - survey.amphitheatre[1]) < 16 || survey.ponds.some(([a, b, hx]) => Math.hypot(x - a, z - b) < hx + 1)
    || survey.courts.some(([cx, cz, hx, hz]) => Math.abs(x - cx) < hx + 2 && Math.abs(z - cz) < hz + 2) || survey.pavilions.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + 3);
  // seen on the aerial photograph
  for (const [x, z, s] of [[-122, -46, .9], [-117, -50, .8], [-126, -40, .7], [-154, -8, 1], [-148, -4, .9], [-112, 95, .6], [104, 82, 1.2], [108, 92, 1.3], [102, 98, 1.1], [112, 84, 1], [118, 94, 1.1], [28, 100, .8], [24, 104, .9], [30, 92, .7], [-4, 128, .8], [-8, 133, .7], [20, 84, .7], [-42, 133, .8], [-46, 138, .7], [20, 36.5, .85], [-3, 30.5, .55]]) plant('ficus', x, z, s, 2);
  for (const l of survey.hedges) for (const p of along(l, 2.6)) trees.push({ kind: 'shrub', x: p.x, z: p.z, y: groundY(p.x, p.z), s: between(.8, 1.3), rot: rnd() * 6.3, v: rnd() });
  const bush = (x, z, s) => { if (roadDistance(x, z) > .5 && solids.top(x, z) < groundY(x, z) + .1) trees.push({ kind: 'shrub', x, z, y: groundY(x, z), s, rot: rnd() * 6.3, v: rnd() }); };
  for (let x = -96; x < 104; x += 1.5) { // the overgrown strip along the south front
    let z = 0; for (const dx of [-3, 0, 3]) { let q = 84; while (q > 55 && solids.top(x + dx, q) < groundY(x + dx, q) + .1) q -= .5; z = Math.max(z, q); } // the line of the fronts, not the mouths of the alleys
    for (let k = 0; k < 2; k++) bush(x + between(-.7, .7), z + between(1.6, 5.5), between(.7, 1.7));
    if (rnd() < .07) plant('flame', x, z + 4.5, between(.35, .5), 3);
  }
  for (let z = -34; z < 44; z += 1.3) { // and the one behind the garden wall on the west side
    let x = -125; while (x < -80 && solids.top(x, z) < groundY(x, z) + 3) x += .5;
    for (let k = 0; k < 2; k++) if (rnd() < .8) bush(x - between(1.5, 4.5), z + between(-.6, .6), between(.6, 1.5));
  }
  for (let i = 0, n = 0; i < 4000 && n < 420; i++) {
    const x = between(-235, 125), z = between(-80, 212);
    if (!inside(PARK, x, z) || onPath(x, z)) continue;
    const edge = survey.paths.some(([w, p]) => lineDistance(p, x, z) < w / 2 + 3.4);
    if (noisy(x, z) && rnd() < (edge ? 1 : .35)) { bush(x, z, between(.45, 1.15)); n++; } else if (rnd() < .004) plant(rnd() < .5 ? 'flame' : 'ficus', x, z, between(.35, .55), 8);
  }
  for (let i = 0; i < 1700; i++) {
    const x = between(-250, 95), z = between(-330, -112);
    if (!inside(survey.rockSlope, x, z)) plant(rnd() < 0.86 ? 'ficus' : 'flame', x, z, between(.7, 1.3), 4.6);
  }
  for (let i = 0; i < 130; i++) plant(rnd() < 0.5 ? 'flame' : 'ficus', between(125, 330), between(-170, 150), between(.6, 1.05), 8);
  for (const p of along(main[1].pts, 13, -(main[1].w / 2 + 2.6))) if (p.x < -112 || p.z < -118) plant('ficus', p.x, p.z, between(.8, 1.1), 6);
  for (const t of trees) if (t.kind !== 'shrub' && t.s > .6) solids.prism(rect(t.x, t.z, .3 * t.s + .08, .3 * t.s + .08, t.rot), t.y + 4.2 * t.s);
  return trees;
}
