import * as THREE from '../vendor/three.module.js';
import { FLOOR, OVERHANG, groundY, random } from './collision.js';
import { STYLE, bays } from './dress.js';
import { area, edges, grow, inBounds, rect, spot } from './layout.js';
import { LAYER } from './materials.js';

// Walls, roofs and parapets of the Walled City; what hangs on them comes from dress.js.
export function buildCity(plan, layout, dressing, walls, plain) {
  const rnd = random(5), between = (a, b) => a + rnd() * (b - a);
  const slate = (lo = .05, hi = .13) => { const g = between(lo, hi); return [g * .95, g, g * 1.08]; }; // roofs on the aerial photograph: dark, slightly blue
  const slab = (poly, y0, y1, color, layer) => { plain.block(edges(poly), y0, y1, color, layer); plain.cap(poly, y0, [.1, .1, .095], LAYER.concrete, false); };
  plan.lots.forEach((lot, i) => {
    const { base, top } = layout.levels[i], { color, seed, faces, shops } = dressing.walls[i];
    if (lot.kind.startsWith('yamen') || lot.kind === 'temple') return addHall(plain, lot, base, top);
    const rim = lot.floors < 5 ? .6 : [.08, .08, .08, .3, .45, .6, .95][Math.floor(rnd() * 7)]; // parapet: half of the roofs have none, only a projecting slab
    const look = { base, floors: lot.floors, storey: FLOOR, seed, color }, tall = top > base + OVERHANG;
    const foot = Math.min(...lot.ground.map((p) => groundY(...p))) - 0.5, low = edges(lot.ground), up = edges(lot.upper);
    low.forEach((e, k) => walls.add(e, foot, tall ? base + OVERHANG : top + rim, { ...look, style: shops[k] === 1 || shops[k] === 2 ? STYLE.front : STYLE.alley, bay: e.l / bays(e.l, shops[k] === 1 || shops[k] === 2 ? STYLE.front : STYLE.alley), shop: shops[k] }));
    if (tall) {
      for (const { e, style } of faces) walls.add(e, base + OVERHANG, top + rim, { ...look, style, bay: e.l / bays(e.l, style) });
      plain.cap(lot.upper, base + OVERHANG, [.3, .29, .26], LAYER.concrete, false);
    }
    const shape = tall ? lot.upper : lot.ground, ring = tall ? up : low;
    plain.cap(ring.map((e) => e.a), top, slate(), rnd() < .35 ? LAYER.dirty : LAYER.concrete);
    if (rim < .1) slab(grow(shape, .24), top - .06, top + .08, slate(.07, .15), LAYER.dirty);
    else for (const e of ring) { // thickness of the parapet
      const o = .13, a = [e.a[0] - e.nx * o, e.a[1] - e.nz * o], b = [e.b[0] - e.nx * o, e.b[1] - e.nz * o], y = top + rim;
      plain.quad([e.b[0], y, e.b[1]], [e.a[0], y, e.a[1]], [a[0], y, a[1]], [b[0], y, b[1]], [.13, .13, .12], LAYER.dirty);
      plain.quad([a[0], top, a[1]], [b[0], top, b[1]], [b[0], y, b[1]], [a[0], y, a[1]], color.map((c) => c * .5), LAYER.cracked);
    }
    const y = top + (rim < .1 ? .1 : .03), turn = Math.atan2(ring[0].tz, ring[0].tx);
    if (lot.kind === 'school') { // its long roof: corrugated sheets in the middle, a paler terrace to the south
      const s = edges(lot.upper).reduce((a, b) => (b.l > a.l ? b : a)), at = (t, d) => [s.a[0] + s.tx * t - s.nx * d, s.a[1] + s.tz * t - s.nz * d], south = s.tz > 0;
      const strip = (t0, t1) => { const [p, q] = south ? [t0, t1] : [1 - t1, 1 - t0]; return [at(s.l * p, .4), at(s.l * q, .4), at(s.l * q, 11.6), at(s.l * p, 11.6)]; };
      plain.cap(strip(.3, .72), y + .1, [.06, .085, .15], LAYER.corrugated); plain.cap(strip(.73, .98), y + .06, [.17, .18, .17], LAYER.concrete);
      return;
    }
    for (let k = 0, n = Math.round(area(shape) / 9); k < n; k++) { // sheets of iron, felt, cardboard, plastic
      const p = spot(shape, .6, rnd), hx = between(.5, 1.7), hz = between(.4, 1.1), q = p && rect(p[0], p[1], hx, hz, turn + (rnd() < .3 ? between(-.5, .5) : 0));
      if (!q || !q.every((c) => inBounds(shape, ...c))) continue;
      const c = rnd(); plain.cap(q, y + .02 + k % 8 * .012, c < .05 ? [.2, .1, .07] : c < .1 ? [.1, .15, .21] : c < .14 ? [.1, .15, .11] : c < .22 ? [.36, .36, .34] : slate(.04, .2), rnd() < .6 ? LAYER.corrugated : LAYER.dirty);
    }
  });
  for (const h of layout.huts) { // what people built on the roofs
    const sides = edges(h.poly), small = h.kind !== 'room', c = h.seed % 17 === 0 ? [.125, .08, .062] : small && h.seed % 19 === 0 ? [.1, .14, .2] : small && h.seed % 13 === 0 ? [.1, .15, .12] : slate(.05, .17);
    if (h.kind === 'room') {
      const wall = dressing.walls[h.lot].color.map((v) => v * (.75 + h.seed % 7 * .05));
      for (const e of sides) { const style = e.l > 2.4 && h.seed % 5 < 2 ? STYLE.front : STYLE.alley; walls.add(e, h.y, h.y + h.h, { base: h.y, floors: 2, storey: 2.8, seed: h.seed, color: wall, style, bay: e.l / bays(e.l, style) }); }
      slab(grow(h.poly, .26), h.y + h.h, h.y + h.h + .13, c, h.seed % 2 ? LAYER.dirty : LAYER.corrugated);
      continue;
    }
    // a sheet roof that slopes, on walls of iron and boards or on four posts
    const roof = rect(h.x, h.z, h.hx + .22, h.hz + .22, h.rot), hi = h.y + h.h, lo = hi - h.drop, Y = [hi, hi, lo, lo], R = roof.map(([x, z], k) => [x, Y[k], z]);
    plain.quad(R[3], R[2], R[1], R[0], c, LAYER.corrugated); plain.quad(R[0], R[1], R[2], R[3], c.map((v) => v * .5), LAYER.corrugated);
    if (h.kind === 'shelter') { for (const [x, z] of rect(h.x, h.z, h.hx, h.hz, h.rot)) plain.block(edges(rect(x, z, .035, .035, h.rot)), h.y, lo + .02, [.2, .15, .1], LAYER.dirty); continue; }
    const wood = h.seed % 5 === 0, tone = wood ? [.13, .1, .07] : h.seed % 7 === 0 ? [.125, .09, .07] : [.1 + h.seed % 6 * .025, .105 + h.seed % 6 * .025, .1 + h.seed % 6 * .024], p = h.poly;
    p.forEach((a, k) => { const b = p[(k + 1) % 4], ya = [hi, hi, lo, lo][k] - .03, yb = [hi, hi, lo, lo][(k + 1) % 4] - .03; plain.quad([b[0], h.y, b[1]], [a[0], h.y, a[1]], [a[0], ya, a[1]], [b[0], yb, b[1]], tone, wood ? LAYER.dirty : LAYER.corrugated); });
  }
  addGate(plain, layout.gate);
}

const BRICK = [.115, .14, .165], GRANITE = [.46, .44, .41], TILE = [.17, .18, .175], PAN = [.12, .085, .07], WOOD = [.13, .06, .045], WHITE = [.52, .52, .48];
const above = (p, n, d, y) => [p[0] + n.nx * d, y, p[1] + n.nz * d];

// Tiled gable roof over four sides: rows of half-round tiles, painted eaves, gables a little higher than the tiles, and a
// ridge of moulded plaster whose ends sweep upwards.
function addTiledRoof(plain, sides, top, rise, over = .55) {
  const long = sides[0].l > sides[1].l ? 0 : 1, f = sides[long], g = sides[(long + 2) % 4], P = above;
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], r0 = mid(f.a, g.b), r1 = mid(f.b, g.a), y = top + rise, drop = over * rise / (Math.hypot(f.a[0] - g.b[0], f.a[1] - g.b[1]) / 2);
  const R0 = [r0[0], y, r0[1]], R1 = [r1[0], y, r1[1]], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  for (const [e, a, b] of [[f, R0, R1], [g, R1, R0]]) {
    const A = P(e.a, e, over, top - drop), B = P(e.b, e, over, top - drop);
    plain.quad(B, A, a, b, PAN, LAYER.dirty);
    const slope = Math.hypot(a[0] - A[0], a[1] - A[1], a[2] - A[2]), up = [e.nx * rise / slope, 1, e.nz * rise / slope], r = .062; // rows of cover tiles
    for (let k = 0, n = Math.round(e.l / .27); k <= n; k++) {
      const s = k / n, p = mix(A, B, s), q = mix(a, b, s), L = (v, side, h) => [v[0] + e.tx * side * r + up[0] * h, v[1] + up[1] * h, v[2] + e.tz * side * r + up[2] * h], c = TILE.map((v) => v * (.75 + (k * 37 % 11) / 22));
      plain.quad(L(p, .5, r), L(p, -.5, r), L(q, -.5, r), L(q, .5, r), c, LAYER.dirty); plain.quad(L(p, 1, 0), L(p, .5, r), L(q, .5, r), L(q, 1, 0), c, LAYER.dirty); plain.quad(L(p, -.5, r), L(p, -1, 0), L(q, -1, 0), L(q, -.5, r), c, LAYER.dirty);
      plain.quad(L(p, 1, 0), L(p, -1, 0), L(p, -.5, r), L(p, .5, r), c, LAYER.render);
    }
    plain.quad(P(e.a, e, over, top - drop - .08), P(e.b, e, over, top - drop - .08), [e.b[0], top - .08, e.b[1]], [e.a[0], top - .08, e.a[1]], WOOD, LAYER.render); // eaves
    plain.quad(P(e.b, e, over, top - drop - .2), P(e.a, e, over, top - drop - .2), P(e.a, e, over, top - drop), P(e.b, e, over, top - drop), [.2, .25, .29], LAYER.render);
    for (let k = 0, n = Math.round(e.l / .5); k < n; k++) { // carved fascia board, its paint mostly gone
      const t = (k + .5) * e.l / n, at = (s, h) => [e.a[0] + e.tx * (t + s) + e.nx * (over + .012), top - drop + h, e.a[1] + e.tz * (t + s) + e.nz * (over + .012)];
      plain.quad(at(.17, -.15), at(-.17, -.15), at(-.1, -.06), at(.1, -.06), [.4, .42, .39], LAYER.render); plain.tri(at(.13, -.2), at(-.13, -.2), at(0, -.28), [.2, .25, .29], LAYER.render, [0, 0], [.2, 0], [.1, .1]); plain.tri(at(-.13, -.2), at(.13, -.2), at(0, -.28), [.2, .25, .29], LAYER.render, [0, 0], [.2, 0], [.1, .1]);
    }
  }
  for (const [e, c, R] of [[sides[(long + 1) % 4], r1, R1], [sides[(long + 3) % 4], r0, R0]]) { // gables
    plain.tri([e.b[0], top, e.b[1]], [e.a[0], top, e.a[1]], R, BRICK, LAYER.greybrick, [0, top], [e.l, top], [e.l / 2, y]);
    for (const p of [e.a, e.b]) {
      const i = .28, q = (v, yy) => [[v[0] + e.nx * .06, yy, v[1] + e.nz * .06], [v[0] - e.nx * i, yy, v[1] - e.nz * i]], [a0, a1] = q(p, top + .18), [b0, b1] = q(c, y + .22), cap = [.2, .205, .2];
      plain.quad(a0, a1, b1, b0, cap, LAYER.dirty); plain.quad(a1, a0, b0, b1, cap, LAYER.dirty); plain.quad([a0[0], top - .05, a0[2]], a0, b0, [b0[0], y - .02, b0[2]], WHITE, LAYER.cracked); plain.quad(a0, [a0[0], top - .05, a0[2]], [b0[0], y - .02, b0[2]], b0, WHITE, LAYER.cracked); }
  }
  const N = 14, sweep = (t) => .34 + .5 * Math.abs(2 * t - 1) ** 7, at = (t) => [r0[0] + (r1[0] - r0[0]) * t, r0[1] + (r1[1] - r0[1]) * t];
  for (let k = 0; k < N; k++) {
    const p = at(k / N), q = at((k + 1) / N), w = .12, A = (c, s, h) => [c[0] + f.nx * s * w, y + h, c[1] + f.nz * s * w], h0 = sweep(k / N), h1 = sweep((k + 1) / N), c = [.24, .25, .245];
    plain.quad(A(q, 1, -.1), A(p, 1, -.1), A(p, 1, h0), A(q, 1, h1), c, LAYER.dirty); plain.quad(A(p, -1, -.1), A(q, -1, -.1), A(q, -1, h1), A(p, -1, h0), c, LAYER.dirty);
    plain.quad(A(q, 1, h1), A(p, 1, h0), A(p, -1, h0), A(q, -1, h1), TILE, LAYER.dirty);
    if (k === 0 || k === N - 1 || k % 3 === 1) for (const s of [1, -1]) { const B = (m, h) => { const v = at((k + m) / N); return [v[0] + f.nx * s * (w + .012), y + h, v[1] + f.nz * s * (w + .012)]; }, Q = [B(.85, .06), B(.15, .06), B(.15, h0 - .08), B(.85, h1 - .08)]; plain.quad(...(s > 0 ? Q : [Q[1], Q[0], Q[3], Q[2]]), WHITE, LAYER.cracked); } // moulded panels
  }
}

// Hall of the old yamen (and the temple): grey brick on a granite base under a tiled roof.
function addHall(plain, lot, base, top) {
  const sides = edges(lot.ground), foot = Math.min(...lot.ground.map((p) => groundY(...p))) - .4;
  plain.block(sides, foot, base + .55, GRANITE, LAYER.granite);
  plain.block(sides, base + .55, top, BRICK, LAYER.greybrick);
  if (sides.length !== 4) return plain.cap(lot.ground, top + .02, TILE, LAYER.rooftile);
  addTiledRoof(plain, sides, top, 1.9);
  const long = sides[0].l > sides[1].l ? 0 : 1, P = above;
  for (const e of [sides[long], sides[long + 2]]) {
    plain.quad(P(e.b, e, .02, top - .5), P(e.a, e, .02, top - .5), P(e.a, e, .02, top - .12), P(e.b, e, .02, top - .12), [.4, .42, .42], LAYER.cracked); // plaster band under the eaves
    const n = Math.max(1, Math.round(e.l / 3.4)); // doors and lattice windows between granite posts
    for (let k = 0; k < n; k++) {
      const t = (k + .5) * e.l / n, door = k === n >> 1, w = door ? .75 : .55, at = (s, d, h) => [e.a[0] + e.tx * s + e.nx * d, h, e.a[1] + e.tz * s + e.nz * d];
      const y0 = door ? base + .1 : base + 1.45, y1 = base + 2.6, face = (s0, s1, d, h0, h1, c, layer, turn) => plain.quad(at(s1, d, h0), at(s0, d, h0), at(s0, d, h1), at(s1, d, h1), c, layer, turn);
      face(t - w - .16, t + w + .16, .05, y0 - (door ? 0 : .14), y1 + .24, GRANITE, LAYER.granite); face(t - w, t + w, .075, y0, y1, door ? WOOD : [.05, .06, .055], LAYER.shutter, true);
      if (door) face(t - .02, t + .02, .085, y0, y1, [.03, .02, .02], LAYER.render);
      else { for (let i = 0; i < 5; i++) face(t - w + (i + .5) * w * .4 - .02, t - w + (i + .5) * w * .4 + .02, .1, y0, y1, WOOD, LAYER.render); for (const h of [.34, .68]) face(t - w, t + w, .105, y0 + (y1 - y0) * h - .02, y0 + (y1 - y0) * h + .02, WOOD, LAYER.render); }
    }
  }
}

// ALMSHOUSE, cut into the lintel when the yamen became a mission almshouse: strokes on a grid 4 wide and 6 high.
const LETTERS = { A: [0, 0, 0, 5, 0, 5, 1, 6, 1, 6, 3, 6, 3, 6, 4, 5, 4, 5, 4, 0, 0, 3, 4, 3], L: [0, 6, 0, 0, 0, 0, 4, 0], M: [0, 0, 0, 6, 0, 6, 2, 3, 2, 3, 4, 6, 4, 6, 4, 0], S: [4, 6, 0, 6, 0, 6, 0, 3, 0, 3, 4, 3, 4, 3, 4, 0, 4, 0, 0, 0],
  H: [0, 0, 0, 6, 4, 0, 4, 6, 0, 3, 4, 3], O: [0, 0, 0, 6, 0, 6, 4, 6, 4, 6, 4, 0, 4, 0, 0, 0], U: [0, 6, 0, 0, 0, 0, 4, 0, 4, 0, 4, 6], E: [4, 6, 0, 6, 0, 6, 0, 0, 0, 0, 4, 0, 0, 3, 3, 3] };
function addGate(plain, G) {
  const { at, part, w, depth, base, top, wall, door } = G, c = w / 2, box = (s0, s1, d0, d1, y0, y1, color, layer) => plain.block(edges(part(s0, s1, d0, d1)), y0, y1, color, layer);
  const foot = base - 1.2, B = [0, w, 0, depth];
  box(B[0], B[1], B[2], B[3], foot, base, GRANITE, LAYER.granite);
  for (const k of [1, 2]) box(c - 1.5, c + 1.5, -.34 * k, 0, foot, base - .13 * k, GRANITE, LAYER.granite); // steps
  for (const s of [c - 1.55, c + 1.55]) { box(s - .22, s + .22, .08, .52, base, base + .34, GRANITE, LAYER.granite); box(s - .14, s + .14, .16, .44, base + .34, top - .28, GRANITE, LAYER.granite); box(s - .12, s + .12, depth - .5, depth - .26, base, top - .28, WOOD, LAYER.dirty); }
  for (const d of [.16, depth - .5]) box(.02, w - .02, d, d + .26, top - .28, top - .02, WOOD, LAYER.dirty); // beams
  box(.02, c - door - .26, wall, wall + .4, base, top, BRICK, LAYER.greybrick); box(c + door + .26, w - .02, wall, wall + .4, base, top, BRICK, LAYER.greybrick); box(c - door - .26, c + door + .26, wall, wall + .4, base + 3.02, top, BRICK, LAYER.greybrick);
  box(.02, w - .02, wall, wall + .4, top, top + .9, BRICK, LAYER.greybrick); // up to the tiles
  for (const s of [c - door - .26, c + door]) box(s, s + .26, wall - .04, wall + .44, base, base + 2.6, GRANITE, LAYER.granite);
  box(c - door - .34, c + door + .34, wall - .05, wall + .45, base + 2.6, base + 3.02, GRANITE, LAYER.granite);
  for (const s of [c - door + .03, c + door - .09]) box(s, s + .06, wall + .42, wall + .42 + door * .92, base, base + 2.55, WOOD, LAYER.shutter); // open leaves of the door
  const size = .04, from = c - ('ALMSHOUSE'.length * 5.6 - 1.6) * size / 2, d = wall - .056;
  [...'ALMSHOUSE'].forEach((l, i) => { const s = LETTERS[l], x = from + i * 5.6 * size; for (let k = 0; k < s.length; k += 4) {
    const a = [x + s[k] * size, s[k + 1] * size], b = [x + s[k + 2] * size, s[k + 3] * size], n = Math.hypot(b[0] - a[0], b[1] - a[1]), t = .013, o = [-(b[1] - a[1]) / n * t, (b[0] - a[0]) / n * t], e = [(b[0] - a[0]) / n * t, (b[1] - a[1]) / n * t];
    const Q = (u, v) => { const [X, Z] = at(u, d); return [X, base + 2.69 + v, Z]; }, q = [Q(a[0] - e[0] - o[0], a[1] - e[1] - o[1]), Q(b[0] + e[0] - o[0], b[1] + e[1] - o[1]), Q(b[0] + e[0] + o[0], b[1] + e[1] + o[1]), Q(a[0] - e[0] + o[0], a[1] - e[1] + o[1])];
    plain.quad(...q, [.04, .04, .04], LAYER.render); plain.quad(...q.reverse(), [.04, .04, .04], LAYER.render); } });
  addTiledRoof(plain, edges(part(0, w, 0, depth)), top, 1.35, .5);
}
