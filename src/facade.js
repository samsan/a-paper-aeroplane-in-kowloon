// Walls with windows. The openings have real depth: each pixel follows its line of sight into the recess,
// finds the reveal, the steel frame or the glass, and behind the glass a curtain or a room.
import * as THREE from '../vendor/three.module.js';
import { LAYER, lit } from './materials.js';

const FACADE = /* glsl */ `
  float band(float x, float a, float b, float w) { return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }
  vec3 fabric(float h) { return h < 0.2 ? vec3(0.42, 0.40, 0.34) : h < 0.4 ? vec3(0.30, 0.14, 0.10) : h < 0.6 ? vec3(0.18, 0.28, 0.24) : h < 0.8 ? vec3(0.45, 0.36, 0.20) : vec3(0.22, 0.26, 0.36); }
`;
const SURFACE = /* glsl */ `
  vec3 n = normalize(vNormal), T = vec3(-n.z, 0.0, n.x), ray = normalize(p - cameraPosition);
  float u = vWall.x, v = vWall.y, seed = floor(vWall.z + 0.5), storey = vStyle.w, floors = vWall.w, bay = vStyle.x;
  int style = int(vStyle.y + 0.5), ground = int(vStyle.z + 0.5);
  float px = max(length(vec2(dFdx(u), dFdy(u))), length(vec2(dFdx(v), dFdy(v)))) + 1e-4; // metres per pixel
  float ku = fract(seed * 0.317), kv = fract(seed * 0.731);

  // the wall itself: paint, age, rain
  vec3 a, r, a2, r2; float q, q2; vec2 uv = vec2(u + seed * 3.7, v + seed * 1.3);
  photo(ku < 0.45 ? PLASTER : ku < 0.8 ? RENDER : CONCRETE, uv, a, r, q);
  photo(CRACKED, uv * 0.8, a2, r2, q2);
  float worn = smoothstep(0.52, 0.74, noise(uv * 0.45) * 0.62 + noise(uv * 1.9) * 0.26 + noise(uv * 7.0) * 0.12 + 0.12 * kv) * (style > 3 ? 0.0 : 0.9);
  vec3 paint = vTint;
  float i = floor(u / bay), j = floor(v / storey), lx = u - (i + 0.5) * bay, ly = v - j * storey;
  float h1 = hash(vec2(i + seed * 7.0, j)), h2 = hash(vec2(j + seed * 3.0, i + 11.0)), h3 = hash(vec2(i - seed, j * 5.0 + 3.0));
  bool ribbon = style == 0 && kv > 0.45; // windows from pier to pier over pale parapets, as on the west side in 1989
  bool inner = !gl_FrontFacing, above = v > floors * storey, below = v < 0.0;
  if (!inner && !above && style < 4 && style != 2 && j > 1.0) { // tenants paint their own piece of wall
    vec3 own = h2 < 0.10 ? vec3(0.36, 0.46, 0.40) : h2 < 0.18 ? vec3(0.52, 0.34, 0.26) : h2 < 0.26 ? vec3(0.62, 0.60, 0.52) : h2 < 0.32 ? vec3(0.34, 0.42, 0.46) : paint;
    paint = mix(paint, own * (0.85 + 0.3 * h3), 0.55 * (1.0 - worn) * band(abs(lx), -1.0, bay * 0.5 - 0.12, px) * band(ly, 0.16, storey - 0.1, px));
  }
  vec3 wall = mix(a * paint, a2 * mix(paint, vec3(0.42, 0.41, 0.38), 0.6), worn) * 2.5;
  vec3 bump = mix(r, r2, worn);
  s.rough = clamp(mix(q, q2, worn), 0.4, 1.0); s.ao = 1.0;

  // opening of this bay: half width, bottom, top, depth
  float hw = 0.0, y0 = 0.9, y1 = 2.25, deep = 0.2; int what = 0; // what: 0 window, 1 balcony, 2 shop, 3 door
  if (!inner && !above && !below) {
    if (style == 0) { hw = min(bay * 0.5 - 0.24, 1.05); y0 = 0.94; y1 = 2.28; deep = 0.18; if (ribbon) { hw = bay * 0.5 - 0.1; y0 = 0.98; y1 = 2.4; deep = 0.3; } }
    else if (style == 1) { hw = bay * 0.5 - 0.2; y0 = h1 < 0.6 ? 0.06 : 0.9; y1 = 2.3; deep = 0.16; }
    else if (style == 2) { hw = hash(vec2(i, seed)) < 0.8 ? 0.34 : 0.0; y0 = 1.1; y1 = 2.1; deep = 0.14; }
    else if (style == 3) { hw = h1 < 0.72 ? mix(0.32, 0.8, h2) : 0.0; y0 = 1.0; y1 = 2.05; deep = 0.14; }
    else if (style == 4) { hw = bay * 0.5 - 0.11; y0 = 1.04; y1 = storey - 0.16; deep = 1.25; what = 1; }
    else if (style == 5) { hw = min(bay * 0.5 - 0.5, 0.95); y0 = 0.9; y1 = 2.15; deep = 0.22; }
    if (j < 1.0 && ground == 1) { hw = bay * 0.5 - 0.14; y0 = 0.04; y1 = 2.5; deep = 0.4; what = 2; }
    else if (j < 1.0 && ground == 3) { hw = h1 < 0.34 ? 0.46 : h1 < 0.6 ? 0.6 : 0.0; y0 = h1 < 0.34 ? 0.02 : 1.35; y1 = 2.1; deep = 0.16; what = h1 < 0.34 ? 3 : 0; }
    else if (j < 1.0 && ground == 2) { hw = h1 < 0.5 ? 0.6 : 0.0; y0 = 1.3; y1 = 2.2; }
  }
  // rain: dark streaks that start under ledges, and grow towards parapet and ground
  float drip = 1.0 - dot(tint(DIRTY, vec2(u * 1.7 + seed, v * 0.2)), vec3(0.333)), soot = noise(vec2(u * 0.23 + seed, v * 0.16));
  float sill = hw > 0.0 ? band(abs(lx), -1.0, hw + 0.1, 0.1) * (1.0 - smoothstep(0.0, 0.95, y0 - ly)) * step(ly, y0) : 0.0;
  float dirt = clamp(0.36 + drip * 1.2 + sill * 0.5 + 0.5 * smoothstep(floors * storey - 2.0, floors * storey + 0.8, v) + 0.45 * smoothstep(1.4, -0.4, v) + 0.5 * soot - 0.25, 0.0, 1.0);
  if (style > 3) dirt *= 0.45;
  // structure: floor slabs, piers, ventilation blocks
  float slab = 0.0, pier = 0.0;
  if (!inner && !above && !below) {
    slab = style < 2 || style > 3 ? band(ly, storey - 0.17, storey + 0.1, px) : 0.0;
    pier = style == 0 || style > 3 ? 1.0 - band(abs(lx), -1.0, bay * 0.5 - 0.13, px) : 0.0;
    wall = mix(wall, (style > 3 ? vec3(0.60, 0.57, 0.5) : vec3(0.43, 0.42, 0.38)) * a * 2.5, max(slab, pier) * (style > 3 ? 0.9 : 0.55));
    wall *= 1.0 - 0.4 * band(ly, storey - 0.36, storey - 0.17, px + 0.05) * (style < 2 || style > 3 ? 1.0 : 0.0);
    if (ribbon && j > 0.5) wall = mix(wall, vec3(0.68, 0.65, 0.56) * a * 2.5, 0.65 * (1.0 - worn) * band(ly, 0.1, 0.96, px));
    if (style == 5) wall = mix(wall, vec3(0.44, 0.31, 0.2) * a * 2.5, 0.75 * band(abs(lx), -1.0, hw, px) * band(ly, 0.12, 0.82, px));
    if (style == 0 && !ribbon && ly > 2.36 && ly < 2.6 && abs(lx) < hw) {
      vec2 g = fract(vec2(lx / 0.15, (ly - 2.36) / 0.12)) - 0.5; float hole = 1.0 - smoothstep(0.26, 0.34, max(abs(g.x), abs(g.y)));
      wall *= 1.0 - 0.85 * mix(0.45, hole, clamp(0.09 / px - 0.6, 0.0, 1.0));
    }
  }
  wall = mix(wall, wall * vec3(0.25, 0.245, 0.23), dirt * 0.8);
  wall = mix(wall, vec3(0.26, 0.12, 0.05), 0.5 * smoothstep(0.55, 0.9, noise(vec2(u * 2.3 + seed, v * 0.35)) * smoothstep(0.35, 0.7, drip + 0.45)) * step(0.4, ku)); // rust from the steelwork
  s.albedo = wall; s.normal = normalize(mat3(T, vec3(0.0, 1.0, 0.0), n) * vec3(bump.xy * (inner ? -1.0 : 1.0), bump.z)); if (inner) s.normal = face;

  if (style == 6 && ground == 4 && i == 1.0 && !inner && !above && !below) { // end walls of the northern slabs: a brown panel per storey between two cream piers
    float m = band(abs(lx), -1.0, 1.3, px), f = band(ly, 0.14, storey - 0.12, px); s.albedo = mix(s.albedo, mix(s.albedo * 0.8, vec3(0.13, 0.085, 0.06) * a * 2.5, f), m);
    s.ao *= 1.0 - 0.45 * m * (1.0 - smoothstep(0.0, 0.35, 1.3 - abs(lx))) * f;
  }
  float hole = hw > 0.0 ? band(abs(lx), -1.0, hw, px) * band(ly, y0, y1, px) : 0.0;
  if (hole > 0.0) {
    vec3 d = vec3(dot(ray, T), ray.y, min(dot(ray, n), -0.02)), sun = vec3(dot(uSun, T), uSun.y, dot(uSun, n));
    float t = deep / -d.z; vec2 b = vec2(lx, ly) + d.xy * t;
    Surface o = s; o.sun = 1.0; float light = 1.0;
    vec2 wallT = vec2(d.x > 0.0 ? hw - lx : lx + hw, d.y > 0.0 ? y1 - ly : ly - y0) / max(abs(d.xy), vec2(1e-4));
    float e = max(0.0, min(wallT.x, wallT.y));
    if (e < t) { // reveal, sill or lintel
      vec3 hit = vec3(lx, ly, 0.0) + d * e; bool sideways = wallT.x < wallT.y;
      vec3 m = sideways ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, -sign(d.y), 0.0);
      o.albedo = (what == 1 ? vec3(0.52, 0.49, 0.42) : mix(paint, vec3(0.4), 0.4)) * tint(PLASTER, sideways ? vec2(hit.z * 1.0, hit.y) : vec2(hit.x, hit.z)) * 0.7; o.rough = 0.9;
      o.normal = T * m.x + vec3(0.0, m.y, 0.0); o.ao = mix(0.9, 0.35, clamp(-hit.z / deep, 0.0, 1.0));
      float s1 = sun.z > 0.0 ? -hit.z / sun.z : 1e3; vec2 x = hit.xy + sun.xy * s1; o.sun = abs(x.x) < hw && x.y > y0 && x.y < y1 && s1 < 50.0 ? 1.0 : 0.0;
    } else {
      float s1 = sun.z > 0.02 ? deep / sun.z : 1e3; vec2 x = b + sun.xy * s1; o.sun = s1 < 100.0 ? band(abs(x.x), -1.0, hw, 0.02) * band(x.y, y0, y1, 0.02) : 0.0;
      o.ao = what == 1 ? 0.35 : 0.75; o.normal = n;
      float ow = hw, o0 = y0, o1 = y1; vec2 w = b; bool opening = true; vec3 back = vec3(0.4);
      if (what == 1) { // back of the gallery: door and window of each flat
        float side = step(0.0, b.x); w.x = side > 0.5 ? b.x - hw * 0.5 : b.x + hw * 0.5;
        ow = side > 0.5 ? 0.42 : 0.6; o0 = side > 0.5 ? 0.0 : 1.1; o1 = 2.1;
        opening = abs(w.x) < ow && w.y > o0 && w.y < o1; o.albedo = mix(vec3(0.42, 0.45, 0.38), vec3(0.5, 0.42, 0.3), h1) * tint(PLASTER, b);
        if (opening && side > 0.5) { o.albedo = fabric(h2) * 0.9; opening = false; }
      }
      if (what == 3 || (what == 2 && h1 < 0.45)) { // steel door or roller shutter
        vec3 sa, sr; float sq; photo(SHUTTER, what == 3 ? b.yx : b, sa, sr, sq);
        vec3 c = h2 < 0.3 ? vec3(0.22, 0.34, 0.28) : h2 < 0.6 ? vec3(0.42, 0.42, 0.40) : h2 < 0.8 ? vec3(0.36, 0.2, 0.14) : vec3(0.26, 0.32, 0.4);
        o.albedo = c * sa * 2.5 * mix(1.0, 0.5, drip); o.normal = normalize(T * sr.x + vec3(0.0, sr.y, 0.0) + n * sr.z); o.rough = 0.5; o.metal = 0.0; opening = false;
      }
      if (opening) {
        float cols = max(2.0, floor(ow * 2.0 / 0.42 + 0.5)), rows = what == 2 ? 1.0 : max(2.0, floor((o1 - o0) / 0.42 + 0.5));
        vec2 g = vec2((w.x + ow) / (2.0 * ow) * cols, (w.y - o0) / (o1 - o0) * rows), c = floor(g), m = abs(fract(g) - 0.5), size = vec2(2.0 * ow / cols, (o1 - o0) / rows);
        vec2 edge = (0.5 - m) * size; float bar = mod(c.x, 2.0) < 0.5 ? 0.016 : 0.022, wide = px * 0.8;
        float frameX = 1.0 - clamp((edge.x - bar) / wide + 0.5, 0.0, 1.0), frameY = 1.0 - clamp((edge.y - bar) / wide + 0.5, 0.0, 1.0);
        float frame_ = what == 2 ? 0.0 : max(frameX, frameY); frame_ = mix(frame_, 0.16, clamp(px * 5.0 - 0.8, 0.0, 1.0));
        float hp = hash(c + vec2(i, j) * 7.0 + seed);
        // behind the glass
        vec3 roomD = normalize(vec3(d.x, d.y, d.z)); vec3 box = vec3((sign(roomD.x) * bay * 0.5 - w.x) / (abs(roomD.x) + 1e-4) * sign(roomD.x), ((roomD.y > 0.0 ? 2.55 : 0.0) - w.y) / (abs(roomD.y) + 1e-4) * sign(roomD.y), 2.8 / -roomD.z);
        float tr = min(box.x, min(box.y, box.z)); vec3 at = vec3(w, 0.0) + roomD * tr;
        bool isLit = h3 < (what == 2 ? 1.0 : mix(0.3, 0.62, uNight)); vec3 lamp = hash(vec2(h3, 3.0)) < (what == 2 ? 0.85 : mix(0.62, 0.8, uNight)) ? vec3(0.84, 0.97, 1.0) : vec3(1.0, 0.68, 0.36);
        vec3 room = (tr == box.y ? (roomD.y > 0.0 ? vec3(0.6) : vec3(0.22, 0.17, 0.13)) : mix(vec3(0.5, 0.52, 0.44), vec3(0.42, 0.5, 0.5), h2)) * (0.75 + 0.5 * noise(at.xy * 2.7 + at.z * 3.1 + seed));
        room *= 1.0 - 0.75 * step(at.y, 0.4 + 1.5 * hash(floor(vec2(at.x + at.z, seed) * 2.2)) * h1) * step(0.3, tr);  // furniture, boxes
        if (what == 2 && tr != box.y) { // shelves of goods in most shops, plain tiles and a chart or two in the clinics
          vec2 g2 = vec2((at.x + at.z) * 5.5, at.y * 2.7), k2 = floor(g2); float h4 = hash(k2 + seed);
          if (h2 < 0.6) room = 0.55 * (at.y > 2.2 ? vec3(0.5) : fract(g2.y) < 0.1 ? vec3(0.2, 0.15, 0.1) : fract(g2.y) < 0.3 + 0.6 * h4 ? mix(vec3(0.5, 0.42, 0.3), fabric(hash(k2 + 4.0)) * 1.5, 0.7) * (0.45 + 0.8 * hash(k2 + 2.0)) * (0.5 + noise(vec2(at.x + at.z, at.y) * 23.0)) : vec3(0.12, 0.1, 0.08));
          else room = vec3(0.66, 0.68, 0.64) * (0.92 + 0.08 * step(0.06, fract(at.y * 5.0))) * 1.0;
          if (h2 >= 0.6) { // charts and certificates on the wall, a counter in front
            vec2 g3 = vec2((at.x + at.z) * 1.9, at.y * 1.5 + 0.15), f3 = fract(g3), k3 = floor(g3); vec2 m3 = abs(f3 - 0.5);
            if (k3.y == 2.0 && hash(k3 + seed) < 0.6 && m3.x < 0.3 && m3.y < 0.36) room = m3.x > 0.275 || m3.y > 0.34 ? vec3(0.12, 0.08, 0.05) : mix(vec3(0.62, 0.6, 0.52), fabric(hash(k3 + 3.0)), step(0.55, fract(f3.y * 9.0)) * step(m3.x, 0.2) * 0.7);
            if (at.y < 0.95) room = at.y > 0.9 ? vec3(0.3, 0.28, 0.25) : mix(vec3(0.16, 0.12, 0.09), vec3(0.3, 0.33, 0.32), h4) * (0.7 + 0.3 * step(0.04, fract((at.x + at.z) * 1.6)));
          }
        }
        vec3 inside_ = room * (isLit ? lamp * (what == 2 ? mix(0.045, 0.1, uNight) : mix(0.022, 0.05, uNight)) * mix(0.45, 1.0, at.y / 2.5) : vec3(0.00025)) + room * uOpen * 0.03 * b1open;
        float cloth = h2 < 0.55 && what != 2 ? step(hash(vec2(h1, 9.0)) * 1.6 - 0.5, (w.x / ow) * (h1 < 0.5 ? 1.0 : -1.0) + 0.4) : 0.0;
        vec3 curtain = fabric(h1) * (0.7 + 0.3 * sin(w.x * 38.0 + sin(w.y * 2.0) * 2.0));
        inside_ = mix(inside_, curtain * (isLit ? lamp * mix(0.011, 0.026, uNight) : vec3(0.0002)) + curtain * uOpen * 0.25 * b1open, cloth);
        bool patched = hp < 0.06 && what != 2; // boards, paper, film in place of a pane
        vec3 steel = ku < 0.4 ? vec3(0.10, 0.20, 0.15) : ku < 0.6 ? vec3(0.22, 0.13, 0.09) : ku < 0.8 ? vec3(0.45, 0.44, 0.40) : vec3(0.16, 0.22, 0.26);
        o.albedo = mix(patched ? fabric(hp * 10.0) * 0.8 : vec3(0.012), steel, frame_);
        o.rough = mix(patched ? 0.8 : 0.07 + 0.1 * h1, 0.55, frame_); o.glow = patched ? vec3(0.0) : inside_ * (1.0 - frame_);
        if (!patched && what != 2) o.normal = normalize(n + (T * (hp - 0.5) + vec3(0.0, hash(c.yx + seed) - 0.5, 0.0)) * 0.035 * (1.0 - frame_)); // every pane tilts a little
        if (what == 2) { o.rough = 1.0; }
      }
    }
    s.albedo = mix(s.albedo, o.albedo, hole); s.normal = normalize(mix(s.normal, o.normal, hole)); s.rough = mix(s.rough, o.rough, hole);
    s.glow = o.glow * hole; s.ao = mix(s.ao, o.ao, hole); s.sun = mix(1.0, o.sun, hole);
  }
`;

export function createFacade(quality) {
  const L = { PLASTER: LAYER.plaster, RENDER: LAYER.render, CONCRETE: LAYER.concrete, CRACKED: LAYER.cracked, DIRTY: LAYER.dirty, SHUTTER: LAYER.shutter };
  return lit({
    defines: { ATTRIBUTES: 'in vec3 color; in vec4 aWall; in vec4 aStyle;', ...L }, side: THREE.DoubleSide,
    varyings: 'vary vec3 vTint; vary vec4 vWall; flat vary vec4 vStyle;',
    vertex: 'vTint = color; vWall = aWall; vStyle = aStyle;',
    functions: FACADE, surface: `float b1open = clamp(baked(p + normalize(vNormal) * 0.7).mean.g / max(uOpen.g, 1e-5) * 2.0, 0.0, 1.0);\n${SURFACE}`,
  }, quality);
}

// Collects wall polygons for that material.
export class Walls {
  position = []; normal = []; color = []; wall = []; style = [];
  // edge from layout.edges(); bottom, top: heights; base: where storey 0 starts
  add(e, bottom, top, { base, floors, storey, seed, color, bay, style, shop = 0 }) {
    const a = [e.a[0], e.a[1], 0], b = [e.b[0], e.b[1], e.l];
    for (const [q, y] of [[b, bottom], [a, bottom], [a, top], [b, bottom], [a, top], [b, top]]) {
      this.position.push(q[0], y, q[1]); this.normal.push(e.nx, 0, e.nz); this.color.push(...color);
      this.wall.push(q[2], y - base, seed, floors); this.style.push(bay, style, shop, storey);
    }
  }
  mesh(material) {
    const g = new THREE.BufferGeometry(), set = (name, data, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
    set('position', this.position, 3); set('normal', this.normal, 3); set('color', this.color, 3); set('aWall', this.wall, 4); set('aStyle', this.style, 4);
    return new THREE.Mesh(g, material);
  }
}
