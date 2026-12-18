import * as THREE from '../vendor/three.module.js';
import { geo, groundY, inside, random } from './collision.js';
import { STYLE, bays } from './dress.js';
import { PARK, ROADS, along, edges, rect, roadDistance } from './layout.js';
import { LAYER, lit } from './materials.js';

const INNER = 720, PIXELS = 3072; // metres and pixels of the painted ground plan

// Buildings around the city, with the same walls as the city itself.
export function buildBlocks(blocks, walls, plain) {
  for (const b of blocks) {
    const color = new THREE.Color(b.color).toArray(), sides = edges(b.poly), foot = Math.min(...b.poly.map((p) => groundY(...p))) - .5, long = Math.max(...sides.map((e) => e.l));
    const rim = b.kind === 'squat' ? .02 : b.kind === 'shop' ? .25 : .9;
    for (const e of sides) {
      let style = STYLE.front, shop = 0;
      if (b.kind === 'slab') { style = e.l > 20 ? STYLE.gallery : STYLE.plain; shop = e.l > 20 ? 0 : 4; }
      else if (b.kind === 'joint') style = STYLE.plain;
      else if (b.kind === 'estate') style = e.l < 12 && long > 25 ? STYLE.blind : STYLE.estate;
      else if (b.kind === 'shop' || b.kind === 'squat' || b.kind === 'flat') style = STYLE.alley;
      else if (e.l < long * .7 && e.l > 12) style = STYLE.blind;
      if ((b.kind === 'shop' || b.kind === 'tenement') && e.l > 3) shop = 1;
      walls.add(e, foot, b.top + rim, { base: b.base, floors: b.floors, storey: b.storey, seed: b.seed, color, bay: e.l / bays(e.l, style), style, shop });
    }
    if (b.kind === 'squat') plain.block(edges(b.poly.map(([x, z]) => { const c = b.poly.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]); return [c[0] + (x - c[0]) * 1.12, c[1] + (z - c[1]) * 1.12]; })), b.top, b.top + .07, b.seed % 13 ? [.17, .17, .165].map((v) => v * (.8 + b.seed % 5 * .2)) : [.3, .16, .1], LAYER.corrugated);
    else plain.cap(b.poly, b.top, b.kind === 'estate' ? [.42, .41, .39] : b.kind === 'slab' || b.kind === 'shop' ? [.26, .26, .25] : [.2, .195, .185], LAYER.dirty);
    if (b.kind === 'estate' && b.floors < 20 && b.poly.length > 4) { const c = b.poly.reduce((s, p) => [s[0] + p[0] / b.poly.length, s[1] + p[1] / b.poly.length], [0, 0]); plain.block(edges(rect(c[0], c[1], 4, 3, .6)), b.top, b.top + 4.5, [.5, .47, .42], LAYER.render); }
  }
}

// Plan of the ground, painted in eight plain colours; each stands for one surface.
// black earth, red asphalt, green paving, blue grass, yellow alley floor, magenta sprayed concrete, cyan forest floor, white sports court
function paintPlan(plan, survey) {
  const c = document.createElement('canvas'); c.width = c.height = PIXELS;
  const g = c.getContext('2d', { alpha: false, willReadFrequently: true }), k = PIXELS / INNER;
  g.scale(k, k); g.translate(INNER / 2, INNER / 2); g.lineJoin = g.lineCap = 'round';
  const path = (pts, close) => { g.beginPath(); pts.forEach((p) => g.lineTo(...p)); if (close) g.closePath(); };
  const fill = (pts, color) => { g.fillStyle = color; path(pts, true); g.fill(); }, stroke = (pts, w, color) => { g.strokeStyle = color; g.lineWidth = w; path(pts); g.stroke(); };
  const dot = (x, z, r, color, rz = r) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, z, r, rz, 0, 0, 7); g.fill(); };
  const rnd = random(12), S = INNER / 2;
  g.fillStyle = '#0f0'; g.fillRect(-S, -S, INNER, INNER);
  g.fillStyle = '#0ff'; g.beginPath(); g.ellipse(-95, -250, 250, 158, 0, 0, 7); g.fill();
  fill([[-30, -120], [100, -132], [112, -300], [-40, -300]], '#000');
  for (let i = 0; i < 260; i++) dot(-30 + rnd() * 140, -125 - rnd() * 175, 2 + rnd() * 5, rnd() < .6 ? '#0ff' : '#0f0');
  fill(survey.rockSlope, '#f0f');
  fill(PARK, '#000');
  for (const [x, z] of [[150, -62], [215, 20], [260, -60], [230, 110]]) for (let i = 0; i < 26; i++) dot(x + (rnd() - .5) * 60, z + (rnd() - .5) * 50, 2 + rnd() * 6, '#00f');
  const smooth = (p) => { for (let t = 0; t < 3; t++) p = p.flatMap((a, i) => { const b = p[i + 1]; return !b ? [a] : [...(i ? [] : [a]), [a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]]; }); return p; };
  for (const [w, p] of survey.paths) stroke(smooth(p), w, '#0f0');
  const [ax, az, ar] = survey.amphitheatre; dot(ax, az, ar + 4, '#0f0');
  for (const [x, z, hx, hz] of survey.courts) { g.fillStyle = '#fff'; g.fillRect(x - hx, z - hz, hx * 2, hz * 2); }
  for (const r of ROADS) stroke(r.pts, r.w + 6, '#0f0');
  for (const r of ROADS) stroke(r.pts, r.w, '#f00');
  stroke([...plan.envelope, plan.envelope[0]], 3, '#0f0');
  fill(plan.envelope, '#ff0'); fill(plan.compound, '#0f0');
  const t = new THREE.DataTexture(new Uint8Array(g.getImageData(0, 0, PIXELS, PIXELS).data.buffer), PIXELS, PIXELS); t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.flipY = false;
  return t;
}

const GROUND = `
  vec2 at = vPos.xz, wob = vec2(noise(at * 1.7), noise(at.yx * 1.7 + 9.0)) - 0.5;
  const float uRough = 0.12; vec3 m = texture(uPlan, (at + wob * uRough) / ${INNER.toFixed(1)} + 0.5).rgb, k = 1.0 - m;
  float w[8]; w[0] = k.r * k.g * k.b; w[1] = m.r * k.g * k.b; w[2] = k.r * m.g * k.b; w[3] = k.r * k.g * m.b; w[4] = m.r * m.g * k.b; w[5] = m.r * k.g * m.b; w[6] = k.r * m.g * m.b; w[7] = m.r * m.g * m.b;
  int one = 0, two = 1; float a1 = -1.0, a2 = -1.0;
  for (int i = 0; i < 8; i++) { if (w[i] > a1) { a2 = a1; two = one; a1 = w[i]; one = i; } else if (w[i] > a2) { a2 = w[i]; two = i; } }
  vec3 c1, n1, c2, n2; float q1, q2, wet1, wet2; look(one, at, c1, n1, q1, wet1);
  float mixed = clamp(a2 / (a1 + a2) * 2.0, 0.0, 1.0);
  bool paved = one == 2 || two == 2, road = one == 1 || two == 1;
  if (mixed > 0.04) { look(two, at, c2, n2, q2, wet2); float t = paved ? smoothstep(0.46, 0.54, mixed * 0.5) : smoothstep(0.2, 0.8, mixed * 0.5 + (noise(at * 3.1) * 0.5 + noise(at * 11.0) * 0.5 - 0.5) * 0.7); c1 = mix(c1, c2, t); n1 = normalize(mix(n1, n2, t)); q1 = mix(q1, q2, t); wet1 = mix(wet1, wet2, t);
    if (paved && !road) { float kerb = smoothstep(0.55, 0.75, mixed); c1 = mix(c1, vec3(0.36, 0.345, 0.30) * (0.7 + 0.5 * noise(at * 4.0)), kerb * 0.85); } }  // kerbstones along the paths
  float broad = noise(at * 0.07) * 0.6 + noise(at * 0.31) * 0.4; c1 *= 0.72 + 0.5 * broad;
  mat3 F = mat3(vec3(1, 0, 0), vec3(0, 0, -1), vec3(0, 1, 0)); vec3 micro = F * vec3(n1.xy, n1.z);
  float lane = clamp((w[4] - 0.35) * 3.0, 0.0, 1.0), px = fwidth(at.x) + fwidth(at.y);
  if (lane < 1.0) {
  float pool = wet1 * smoothstep(0.4, 0.56, noise(at * 0.55 + 3.0) * 0.55 + noise(at * 1.9) * 0.3 + noise(at * 7.0) * 0.15);    // water in the hollows
  s.albedo = c1 * mix(1.0, 0.45, max(pool, wet1 * 0.5)); s.rough = mix(clamp(q1, 0.3, 1.0), 0.06, pool); float film = wet1 * smoothstep(0.35, 0.6, noise(at * 1.3 + 8.0) * 0.6 + noise(at * 5.0) * 0.4); s.rough = mix(s.rough, 0.26, film * 0.9); // a film of water over rough cement glitters
  s.normal = normalize(face + vec3(micro.x, 0.0, micro.z) * (1.0 - pool * 0.9) * (1.0 + film * 1.2));
  }
  if (lane > 0.0) { // the floor of the alleys: worn cement in slabs and lumps, running with water that catches every lamp
    vec2 p = at + wob * 0.15; vec3 u = uneven(p, px); float h0 = u.x; vec2 g = u.yz;
    float water = smoothstep(0.49, 0.44, h0), damp = smoothstep(0.80, 0.50, h0 + 0.10 * noise(p * 0.7 + 20.0));
    s.albedo = mix(s.albedo, c1 * mix(0.62, 0.30, max(water, damp * 0.8)) * (0.75 + 0.5 * h0), lane);
    vec3 bent = normalize(face + vec3(-g.x, 0.0, -g.y) * 0.28 * (1.0 - water) + vec3(micro.x, 0.0, micro.z) * 0.45 * (1.0 - water) + (water > 0.0 ? vec3(noise(p * 5.0 + uTime * 0.5) - 0.5, 0.0, noise(p * 5.0 - uTime * 0.4 + 7.0) - 0.5) * 0.03 * water : vec3(0.0)));
    s.normal = normalize(mix(s.normal, bent, lane)); s.rough = mix(s.rough, mix(mix(0.55, 0.2, damp), 0.07, water), lane); s.ao *= mix(1.0, 0.7 + 0.5 * h0, lane);
  }`;
const LOOK = `uniform sampler2D uPlan;
  vec3 noised(vec2 p) { // noise() and its slope
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f); float a = hash(i), b = hash(i + vec2(1, 0)) - a, c = hash(i + vec2(0, 1)) - a, e = hash(i + vec2(1, 1)) - a - b - c;
    return vec3(a + b * u.x + c * u.y + e * u.x * u.y, d * vec2(b + e * u.y, c + e * u.x));
  }
  vec3 uneven(vec2 p, float px) { // height of the alley floor and its slope: slabs a little out of level, broken joints, lumps; the small ones fade with distance
    const vec2 SLAB = vec2(1.3, 0.9); vec2 q = p / SLAB, i = floor(q), f = fract(q) - 0.5, lean = (vec2(hash(i), hash(i + 9.0)) - 0.5) * 0.5;
    float broken = smoothstep(0.35, 0.6, noise(p * 0.8 + 11.0)), k; vec3 h = vec3(0.08 + dot(f, lean) * (1.0 - broken), lean / SLAB * (1.0 - broken)), n;
    n = noised(p * 0.9) * 0.45; h += vec3(n.x, n.yz * 0.9); n = noised(p * 3.3 + 4.0) * 0.28; h += vec3(n.x, n.yz * 3.3 * smoothstep(0.5, 0.15, px));
    k = 0.17 * (0.4 + broken) * smoothstep(0.2, 0.05, px); if (k > 0.0) { n = noised(p * 8.0) * k; h += vec3(n.x, n.yz * 8.0); }
    k = 0.07 * (0.3 + broken) * smoothstep(0.08, 0.02, px); if (k > 0.0) { n = noised(p * 21.0) * k; h += vec3(n.x, n.yz * 21.0); }
    k = 0.06 * (1.0 - broken * 0.7) * smoothstep(0.1, 0.03, px); if (k > 0.0) { vec2 t = clamp((abs(f) * SLAB - vec2(0.60, 0.40)) / 0.045, 0.0, 1.0), s = t * t * (3.0 - 2.0 * t); h -= vec3(s.x + s.y, 6.0 * t * (1.0 - t) / 0.045 * sign(f)) * k; }
    return h;
  }
  void twice(int layer, vec2 p, out vec3 c, out vec3 n, out float q) { // the same picture at two angles and scales, so that the tiles do not show
    vec3 d, e; float f, t = smoothstep(0.35, 0.65, noise(p * 0.4) * 0.6 + noise(p * 1.7) * 0.4); photo(layer, p, c, n, q); photo(layer, mat2(0.79, 0.61, -0.61, 0.79) * p * 0.63 + 5.0, d, e, f); c = mix(c, d, t); n = normalize(mix(n, e, t)); q = mix(q, f, t);
  }
  void look(int kind, vec2 p, out vec3 c, out vec3 n, out float q, out float wet) {
    wet = 0.0;
    if (kind == 0) { twice(LAYER_PATH, p, c, n, q); c = mix(c, mix(vec3(0.30, 0.205, 0.115), vec3(0.22, 0.175, 0.12), noise(p * 0.13)), 0.6); float patch_ = noise(p * 0.085 + 3.0) * 0.55 + noise(p * 0.31) * 0.3 + noise(p * 2.3) * 0.15, weeds = smoothstep(0.5, 0.62, patch_) * smoothstep(0.25, 0.6, noise(p * 3.7) * 0.6 + noise(p * 11.0) * 0.4); c = mix(c, mix(vec3(0.085, 0.08, 0.035), vec3(0.16, 0.115, 0.05), noise(p * 0.6)), weeds * 0.8); } // scrub in patches
    else if (kind == 1) { photo(LAYER_ASPHALT, p, c, n, q); c *= 0.32; wet = 0.35 * uNight; }
    else if (kind == 2) { photo(LAYER_PAVEMENT, p, c, n, q); c = mix(c, vec3(dot(c, vec3(0.333))), 0.7) * vec3(0.46, 0.465, 0.46); wet = 0.25 * uNight; }
    else if (kind == 3) { twice(LAYER_GRASS, p, c, n, q); c = mix(c, vec3(dot(c, vec3(0.333))), 0.45) * mix(vec3(0.55, 0.60, 0.36), vec3(0.92, 0.70, 0.42), noise(p * 0.35)); }
    else if (kind == 4) { photo(LAYER_GRANITE, p.yx * 1.3, c, n, q); vec3 d, e; float f; photo(LAYER_DIRTY, p * 0.7, d, e, f); c = c * d * 1.25 * vec3(1.0, 0.96, 0.9); n = normalize(n + vec3(e.xy, 0.0)); wet = 1.0; }
    else if (kind == 5) { twice(LAYER_SHOTCRETE, p, c, n, q); vec2 e = abs(fract((p + 2.0 * noise(p * 0.12)) / vec2(9.0, 7.0)) - 0.5); c = mix(c, vec3(dot(c, vec3(0.333))), 0.7) * (0.45 + 0.35 * noise(p * vec2(0.16, 0.07))) * (1.0 - 0.45 * smoothstep(0.475, 0.49, max(e.x, e.y))); } // panels with drains between them
    else if (kind == 6) { twice(LAYER_JUNGLE, p, c, n, q); c = mix(c, vec3(0.04, 0.055, 0.022), 0.6); }
    else { photo(LAYER_DIRTY, p, c, n, q); c *= vec3(0.42, 0.45, 0.42); }
  }`;

export function createGround(plan, survey, quality) {
  const group = new THREE.Group(), layers = Object.fromEntries(['path', 'asphalt', 'pavement', 'grass', 'granite', 'dirty', 'shotcrete', 'jungle'].map((n) => [`LAYER_${n.toUpperCase()}`, LAYER[n]]));
  const drape = (size, step, height, material) => {
    const n = Math.round(size / step), g = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2), p = g.attributes.position, m = g.attributes.normal, e = step / 2;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), h = height; p.setY(i, h(x, z)); const v = new THREE.Vector3(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize(); m.setXYZ(i, v.x, v.y, v.z); }
    return new THREE.Mesh(g, material);
  };
  const near = drape(INNER, 3, groundY, lit({ defines: layers, uniforms: { uPlan: { value: paintPlan(plan, survey) } }, functions: LOOK, surface: GROUND }, quality));
  // the hills and the rest of Kowloon, from the same terrain model
  const far = drape(9600, 60, (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < INNER / 2 - 30 ? -40 : groundY(x, z) - 1.2), lit({ surface: `
    float steep = 1.0 - face.y, high = smoothstep(38.0, 75.0, vPos.y + 18.0 * noise(vPos.xz * 0.012)), patchy = noise(vPos.xz * 0.02) * 0.6 + noise(vPos.xz * 0.11) * 0.4;
    vec3 town = mix(vec3(0.20, 0.19, 0.17), vec3(0.36, 0.34, 0.30), step(0.5, hash(floor(vPos.xz / vec2(16.0, 24.0))))), wood = mix(vec3(0.016, 0.021, 0.012), vec3(0.042, 0.045, 0.026), patchy * patchy * 1.6);
    s.albedo = mix(town, mix(wood, vec3(0.25, 0.22, 0.18), smoothstep(0.32, 0.6, steep + patchy * 0.25 - 0.1)), high); s.rough = 1.0; s.normal = normalize(face + vec3(noise(vPos.xz * 0.05) - 0.5, 0.0, noise(vPos.zx * 0.05 + 4.0) - 0.5) * 0.5);
    vec2 cell = floor(vPos.xz / 17.0), spot = fract(vPos.xz / 17.0) - 0.5 + 0.6 * (vec2(hash(cell), hash(cell + 7.0)) - 0.5); float wide = fwidth(vPos.x) / 17.0 + fwidth(vPos.z) / 17.0; // street lamps of Kowloon
    s.glow = uNight * (1.0 - high) * step(0.4, hash(cell + 3.0)) * mix(smoothstep(0.1 + wide, 0.04, length(spot)), 0.03, clamp(wide * 1.5 - 0.3, 0.0, 1.0)) * vec3(0.16, 0.095, 0.036);` }, quality));
  const flat = (w, d, color, rough) => new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), lit({ surface: `s.albedo = vec3(${color}); s.rough = ${rough}; s.normal = normalize(face + vec3(noise(vPos.xz * 0.2 + uTime * 0.3) - 0.5, 0.0, noise(vPos.zx * 0.23 - uTime * 0.2) - 0.5) * ${rough < .3 ? '0.06' : '0.0'});` }, quality));
  const sea = flat(16000, 16000, '0.02, 0.035, 0.035', .12); sea.position.y = 1.5;
  const a = geo(22.3245, 114.1935), b = geo(22.3045, 114.214), l = Math.hypot(b[0] - a[0], b[1] - a[1]), strip = new THREE.Group(), tarmac = flat(60, l, '0.07, 0.07, 0.07', .9); // Kai Tak
  tarmac.position.y = .4; strip.add(flat(230, l, '0.16, 0.17, 0.09', .95), tarmac); strip.position.set((a[0] + b[0]) / 2, 7.5, (a[1] + b[1]) / 2); strip.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
  group.add(near, far, sea, strip);
  for (const m of [far, sea, ...strip.children]) m.material.userData.depth = null;
  return group;
}

// Blocks beyond the plane's reach, so that the city does not stand alone in the haze.
export function buildDistance(walls, plain) {
  const rnd = random(31), between = (a, b) => a + rnd() * (b - a);
  for (let i = 0; i < 1700; i++) {
    const x = between(-1500, 1500), z = between(-900, 1500), d = Math.hypot(x, z), y = groundY(x, z);
    if (d < 480 || y > 45 || y < 3 || roadDistance(x, z) < 14) continue;
    const poly = rect(x, z, between(7, 22), between(6, 12), .475), f = Math.floor(between(5, z < 0 || d > 1000 ? 18 : 10)), k = between(.75, 1.1), color = [.5 * k, .48 * k, .43 * k];
    edges(poly).forEach((e) => walls.add(e, y - 4, y + f * 2.8 + .8, { base: y, floors: f, storey: 2.8, seed: 1 + Math.floor(rnd() * 400), color, bay: e.l / bays(e.l, STYLE.estate), style: STYLE.estate }));
    plain.cap(poly, y + f * 2.8, [.3, .29, .27], LAYER.dirty);
  }
}

// Kerbs, road markings, vehicles, lamp posts, and the park as it was in 1989.
export function buildStreets(plan, survey, layout, plain, solids) {
  const rnd = random(64), between = (a, b) => a + rnd() * (b - a), Y = (x, z, h) => [x, groundY(x, z) + h, z];
  const strip = (pts, off, width, h, color, layer, gap = 0, dash = 0) => { // a ribbon on the ground, optionally dashed
    const p = along(pts, 1.5, off); for (let i = 0; i + 1 < p.length; i++) {
      if (gap && (i * 1.5) % (gap + dash) > dash) continue;
      const a = p[i], b = p[i + 1], s = (q, d) => Y(q.x - Math.sin(q.rot) * d, q.z + Math.cos(q.rot) * d, h);
      if (Math.hypot(b.x - a.x, b.z - a.z) > 3) continue;
      plain.quad(s(a, width / 2), s(b, width / 2), s(b, -width / 2), s(a, -width / 2), color, layer);
    } };
  const post = (x, z, y0, y1, r, color, layer = LAYER.render) => plain.block(edges(rect(x, z, r, r, .4)), groundY(x, z) + y0, groundY(x, z) + y1, color, layer);
  for (const r of ROADS) {
    const main = r.name !== undefined; if (!main) { strip(r.pts, 0, .12, .04, [.62, .6, .54], LAYER.render, 4, 3); continue; }
    strip(r.pts, 0, .12, .04, [.66, .64, .58], LAYER.render, 4, 3);
    for (const side of [-1, 1]) { const o = side * r.w / 2; strip(r.pts, o * .96, .1, .04, [.6, .46, .1], LAYER.render); strip(r.pts, o * .96 - side * .18, .1, .04, [.6, .46, .1], LAYER.render); strip(r.pts, o + side * .1, .28, .15, [.42, .41, .38], LAYER.granite); strip(r.pts, o + side * 1.5, 2.6, .14, [.42, .4, .36], LAYER.pavement); }
  }
  for (const l of layout.lamps) if (l.kind === 'street') { const x = l.x - l.nx * 1.6, z = l.z - l.nz * 1.6, y = l.y + .1, g = groundY(x, z); plain.block(edges(rect(x, z, .09, .09, 0)), g, y, [.34, .35, .34], LAYER.render); plain.block(edges(rect((x + l.x) / 2, (z + l.z) / 2, .85, .045, Math.atan2(l.nz, l.nx))), y - .06, y + .03, [.34, .35, .34], LAYER.render); plain.block(edges(rect(l.x, l.z, .36, .13, Math.atan2(l.nz, l.nx))), y - .1, y + .05, [.4, .4, .38], LAYER.render); }

  // park: pavilions, amphitheatre, footbridge, rocks, ponds, retaining wall, hedged courts
  for (const [x, z, r] of survey.pavilions) {
    const y = groundY(x, z), sides = edges(rect(x, z, r, r, .1)), cap = [x, y + 2.9 + r * .42, z], white = [.74, .73, .69];
    for (const e of sides) { plain.quad([e.b[0], y + 2.5, e.b[1]], [e.a[0], y + 2.5, e.a[1]], [e.a[0], y + 2.9, e.a[1]], [e.b[0], y + 2.9, e.b[1]], white, LAYER.render); plain.tri([e.b[0], y + 2.9, e.b[1]], [e.a[0], y + 2.9, e.a[1]], cap, white, LAYER.concrete, [0, 0], [e.l, 0], [e.l / 2, r * 1.1]); post(x + (e.a[0] - x) * .86, z + (e.a[1] - z) * .86, 0, 2.6, .16, white); post(x + (e.a[0] + e.b[0] - 2 * x) * .43, z + (e.a[1] + e.b[1] - 2 * z) * .43, 0, 2.6, .12, white); }
    plain.cap(sides.map((e) => e.a), y + 2.5, [.5, .49, .46], LAYER.render, false); plain.cap(sides.map((e) => e.a), y + .12, [.42, .4, .36], LAYER.pavement); plain.block(edges(rect(x, z, r * .22, r * .22, .1)), cap[1] - .5, cap[1] + .4, white, LAYER.render);
    solids.prism(rect(x, z, r, r, .1), y + 3.6, y + 2.5);
  }
  const wall = (pts, h, t, color, layer, solid = true, lift = 0) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 4)); for (let k = 0; k < n; k++) { const p = (s) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], c = p((k + .5) / n), y = groundY(...c), box = rect(c[0], c[1], l / n / 2 + .02, t, Math.atan2(b[1] - a[1], b[0] - a[0])); plain.block(edges(box), y + lift - (lift ? 0 : .6), y + lift + h, color, layer); if (solid) solids.prism(box, y + lift + h, lift ? y + lift : undefined); } } };
  wall(survey.retainingWall, 1.5, .18, [.5, .47, .4], LAYER.cracked);
  const [ax, az, ar] = survey.amphitheatre, arc = (r, from, to, n = 22) => Array.from({ length: n }, (_, i) => { const t = from + (to - from) * i / (n - 1); return [ax + Math.cos(t) * r, az + Math.sin(t) * r]; });
  wall(arc(ar, -2.9, .55), 1.5, .2, [.52, .46, .36], LAYER.concrete); for (let k = 1; k < 4; k++) wall(arc(ar + k * .85, -2.8, .45), 1.5 - k * .42, .42, [.44, .41, .35], LAYER.concrete, false); wall(arc(ar, .6, 2.9), .35, .2, [.5, .46, .38], LAYER.granite, false);
  { // footbridge: a sloping deck between two parapets
    const line = survey.footbridge, deck = (p) => groundY(p.x, p.z), pts = [...along(line, 3, 0)], y0 = deck(pts[0]) + 2.7, y1 = deck(pts.at(-1)) + 2.7, grey = [.27, .27, .26];
    const at = (i, side, h) => { const p = pts[i], o = 1.45 * side; return [p.x - Math.sin(p.rot) * o, y0 + (y1 - y0) * i / (pts.length - 1) + h, p.z + Math.cos(p.rot) * o]; };
    const face = (a, b, c, d) => { plain.quad(a, b, c, d, grey, LAYER.concrete); plain.quad(b, a, d, c, grey, LAYER.concrete); };
    for (let i = 0; i + 1 < pts.length; i++) {
      face(at(i, 1, .02), at(i + 1, 1, .02), at(i + 1, -1, .02), at(i, -1, .02)); face(at(i, 1, -.35), at(i + 1, 1, -.35), at(i + 1, -1, -.35), at(i, -1, -.35));
      for (const s of [-1, 1]) face(at(i, s, -.35), at(i + 1, s, -.35), at(i + 1, s, .95), at(i, s, .95));
      const [x, y, z] = at(i, 0, 0), q = pts[i + 1]; solids.prism(rect((x + q.x) / 2, (z + q.z) / 2, 1.55, 1.5, pts[i].rot), y + 1, y - .5);
    }
  }
  for (const p of along(survey.footbridge, 9)) post(p.x, p.z, -.3, 2.6, .35, [.42, .4, .36], LAYER.concrete);
  for (const [x, z, r] of survey.rockery) for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d, h = between(.6, 2.8) * (1 - d / r * .6), w = between(.6, 1.6), y = groundY(cx, cz) - .2; // boulders
    const ring = (k, yy) => Array.from({ length: 6 }, (_, q) => [cx + Math.cos(q * 1.047 + a) * w * k * (.8 + .4 * ((q * 7 + i) % 5) / 5), y + yy * (.85 + .3 * ((q * 3 + i) % 4) / 4), cz + Math.sin(q * 1.047 + a) * w * k]), A = ring(1, 0), B = ring(.85, h * .6), C = ring(.4, h), c = [.4, .34, .25];
    for (const [P, Q] of [[A, B], [B, C]]) for (let q = 0; q < 6; q++) plain.quad(P[(q + 1) % 6], P[q], Q[q], Q[(q + 1) % 6], c, LAYER.shotcrete); for (let q = 1; q < 5; q++) plain.tri(C[0], C[q + 1], C[q], c, LAYER.shotcrete, [0, 0], [1, 0], [1, 1]); solids.prism(rect(cx, cz, w * .8, w * .8, 0), y + h); }
  for (const [x, z, hx, hz] of survey.courts) { const c = [.6, .6, .55]; // lines of the pitches
    for (const [p, q] of [[[x - hx + 1, z - hz + 1], [x + hx - 1, z - hz + 1]], [[x - hx + 1, z + hz - 1], [x + hx - 1, z + hz - 1]], [[x - hx + 1, z - hz + 1], [x - hx + 1, z + hz - 1]], [[x + hx - 1, z - hz + 1], [x + hx - 1, z + hz - 1]], [[x, z - hz + 1], [x, z + hz - 1]]]) strip([p, q], 0, .1, .04, c, LAYER.render); }
}
export function createPonds(survey, quality) {
  const group = new THREE.Group(), water = lit({ surface: 's.albedo = vec3(0.02, 0.028, 0.018); s.rough = 0.05; s.normal = normalize(face + vec3(noise(vPos.xz * 1.6 + uTime * 0.4) - 0.5, 0.0, noise(vPos.zx * 1.6 - uTime * 0.3) - 0.5) * 0.05);' }, quality);
  for (const [x, z, a, b] of survey.ponds) { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2).scale(a, 1, b), water); let y = 0; for (let t = 0; t < 6; t++) y = Math.max(y, groundY(x + Math.cos(t) * a * .9, z + Math.sin(t) * b * .9)); m.position.set(x, y + .05, z); group.add(m); }
  return group;
}
