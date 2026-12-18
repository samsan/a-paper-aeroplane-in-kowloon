// The parts that stick out of the walls, modelled after the photographs, each in a near and a far version.
// Local frame of a part: x along the wall, y up, z out of the wall.
import * as THREE from '../vendor/three.module.js';
import { LAYER, lit } from './materials.js';
import { U } from './light.js';

// What a face is made of, beyond its photographic layer.
const M = { solid: 0, bars: 1, grille: 2, cloth: 3, lamp: 4, sign: 5, glass: 6, leaf: 7, farCage: 8, farGlazed: 9, enamel: 10, window: 11, head: 12, tail: 13, gate: 14, sodium: 15 };

class Part {
  position = []; normal = []; color = []; uv = []; mode = []; index = [];
  // Corner o, sides a and b (the normal is a x b). uv in metres. tinted: takes the colour of the instance.
  quad(o, a, b, { color = [1, 1, 1], layer = LAYER.render, mode = M.solid, tinted = true, uv } = {}) {
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n) || 1, k = this.position.length / 3;
    const la = Math.hypot(...a), lb = Math.hypot(...b), t = uv ?? [[0, 0], [la, 0], [la, lb], [0, lb]];
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([s, r], i) => {
      this.position.push(o[0] + a[0] * s + b[0] * r, o[1] + a[1] * s + b[1] * r, o[2] + a[2] * s + b[2] * r);
      this.normal.push(n[0] / l, n[1] / l, n[2] / l); this.color.push(...color); this.uv.push(...t[i], layer); this.mode.push(mode, tinted ? 1 : 0);
    });
    this.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    return this;
  }
  // any four corners, anticlockwise from outside; `out` lifts the face off what is behind it
  hex(a, b, c, d, o = {}, out = 0) {
    const u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1, k = this.position.length / 3;
    for (const p of [a, b, c, d]) { this.position.push(...p.map((v, i) => v + n[i] / l * out)); this.normal.push(...n.map((v) => v / l)); this.color.push(...(o.color ?? [1, 1, 1])); this.uv.push(p[0] + p[2], p[1], o.layer ?? LAYER.render); this.mode.push(o.mode ?? M.solid, o.tinted === false ? 0 : 1); }
    this.index.push(k, k + 1, k + 2, k, k + 2, k + 3); return this;
  }
  disc(c, r, side, sides, o = {}) { for (let i = 0; i < sides; i += 2) { const at = (t) => [c[0] + Math.cos(t * side) * r, c[1] + Math.sin(t * side) * r, c[2]], s = 2 * Math.PI / sides; this.hex(c, at(i * s), at((i + 1) * s), at((i + 2) * s), o); } return this; }
  box(x0, y0, z0, x1, y1, z1, o = {}, skip = '') {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, q = (c, ...a) => skip.includes(c) || this.quad(...a, o);
    q('f', [x0, y0, z1], [w, 0, 0], [0, h, 0]); q('k', [x1, y0, z0], [-w, 0, 0], [0, h, 0]);
    q('r', [x1, y0, z1], [0, 0, -d], [0, h, 0]); q('l', [x0, y0, z0], [0, 0, d], [0, h, 0]);
    q('t', [x0, y1, z1], [w, 0, 0], [0, 0, -d]); q('b', [x0, y0, z0], [w, 0, 0], [0, 0, d]);
    return this;
  }
  tube(from, to, r, sides, o = {}) {
    const d = to.map((v, i) => v - from[i]), l = Math.hypot(...d), w = d.map((v) => v / l), s = Math.abs(w[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    const a = [w[1] * s[2] - w[2] * s[1], w[2] * s[0] - w[0] * s[2], w[0] * s[1] - w[1] * s[0]], la = Math.hypot(...a), A = a.map((v) => v / la);
    const B = [w[1] * A[2] - w[2] * A[1], w[2] * A[0] - w[0] * A[2], w[0] * A[1] - w[1] * A[0]], k = this.position.length / 3;
    for (let i = 0; i <= sides; i++) {
      const t = i / sides * 2 * Math.PI, n = A.map((v, c) => v * Math.cos(t) + B[c] * Math.sin(t));
      for (const [e, p] of [[0, from], [1, to]]) {
        this.position.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r); this.normal.push(...n); this.color.push(...(o.color ?? [1, 1, 1]));
        this.uv.push(i / sides * 6.283 * r, e * l, o.layer ?? LAYER.render); this.mode.push(o.mode ?? M.solid, o.tinted === false ? 0 : 1);
      }
      if (i < sides) { const c = k + i * 2; this.index.push(c, c + 2, c + 1, c + 1, c + 2, c + 3); }
    }
    return this;
  }
  cup(c, r0, r1, h, sides, o = {}) { // open vessel, r0 wide at the bottom and r1 at the rim
    const at = (i, r, y) => [c[0] + Math.cos(i / sides * 6.2832) * r, c[1] + y, c[2] - Math.sin(i / sides * 6.2832) * r];
    for (let i = 0; i < sides; i++) this.hex(at(i, r0, 0), at(i + 1, r0, 0), at(i + 1, r1, h), at(i, r1, h), o);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), set = (name, data, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
    set('position', this.position, 3); set('normal', this.normal, 3); set('color', this.color, 3); set('aUv', this.uv, 3); set('aMode', this.mode, 2);
    g.setIndex(this.index);
    return g;
  }
}

const IRON = [.16, .15, .14];
function cage(kind) {
  const near = new Part(), far = new Part(), d = .75, h = 2.15, lower = .92, sheet = { layer: LAYER.corrugated }, paint = { layer: LAYER.render }, bars = { mode: M.bars, layer: LAYER.rust };
  near.box(-.5, -.07, 0, .5, .0, d, { color: [.4, .39, .35], layer: LAYER.concrete, tinted: false }, 'k');               // floor slab
  const base = kind === 'bars' ? bars : kind === 'cage' ? sheet : paint, top = kind === 'glazed' ? { mode: M.glass } : bars;
  for (const [y0, y1, o] of [[0, lower, base], [lower, h, top]]) {
    near.quad([-.5, y0, d], [1, 0, 0], [0, y1 - y0, 0], o); near.quad([.5, y0, d], [0, 0, -d], [0, y1 - y0, 0], o); near.quad([-.5, y0, 0], [0, 0, d], [0, y1 - y0, 0], o);
    if (o !== bars && y0 === 0) near.quad([.5, y0, d - .03], [-1, 0, 0], [0, y1 - y0, 0], { ...o, color: [.7, .7, .7] });
  }
  for (const y of [lower, h]) near.box(-.5, y - .025, d - .02, .5, y + .025, d + .025, { layer: LAYER.rust, color: [.6, .6, .6], tinted: y === lower }, 'kl r');
  for (const x of [-.485, .485]) near.box(x - .014, 0, d - .02, x + .014, h, d + .022, { color: [.8, .8, .8] }, 'ktb');
  if (kind !== 'glazed') { // what people keep behind the bars
    near.box(-.42, .0, .12, -.12, .55, .45, { color: [.32, .2, .12], tinted: false }, 'kb'); near.box(.05, 0, .1, .4, .34, .5, { color: [.18, .25, .34], tinted: false, layer: LAYER.dirty }, 'kb');
    near.box(-.02, .34, .2, .3, .62, .46, { color: [.46, .42, .34], tinted: false, layer: LAYER.dirty }, 'kb');
  }
  near.quad([-.53, h + .02, d + .16], [1.06, 0, 0], [0, .2, -d - .16], { layer: LAYER.corrugated, color: [.3, .28, .25], tinted: false, uv: [[0, 0], [2.4, 0], [2.4, .95], [0, .95]] });   // sloping sheet on top
  near.quad([-.53, h + .2, 0], [1.06, 0, 0], [0, -.2, d + .16], { layer: LAYER.corrugated, color: [.3, .28, .25], tinted: false, uv: [[0, 0], [2.4, 0], [2.4, .95], [0, .95]] });
  const mode = kind === 'glazed' ? M.farGlazed : M.farCage, uv = [[0, 0], [1, 0], [1, h], [0, h]], layer = kind === 'bars' ? LAYER.rust : LAYER.render;
  far.quad([-.5, 0, d], [1, 0, 0], [0, h, 0], { mode, uv, layer }); far.quad([.5, 0, d], [0, 0, -d], [0, h, 0], { mode, uv, layer }); far.quad([-.5, 0, 0], [0, 0, d], [0, h, 0], { mode, uv, layer });
  far.quad([-.5, h, d + .1], [1, 0, 0], [0, .15, -d - .1], { layer: LAYER.corrugated, color: [.28, .26, .23], tinted: false }); far.quad([-.5, 0, 0], [1, 0, 0], [0, 0, d], { color: [.25, .24, .22], tinted: false });
  return [near, far];
}

// A vehicle from the outline of its side. Local x points forward; the origin is on the ground under its middle.
function vehicle({ top, floor = .3, wide, cabin, wheels, radius = .31, glass = [], band, lights, box }) {
  const n = new Part(), f = new Part(), body = { mode: M.enamel }, dark = { color: [.03, .03, .03], tinted: false, layer: LAYER.dirty }, pane = { mode: M.window, tinted: false };
  const shell = (p, line, w0, w1, y0, o) => { // strips along the outline, sides included
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]], W = (y) => w0 + (w1 - w0) * Math.max(0, (y - y0) / (Math.max(...line.map((q) => q[1])) - y0));
      const wa = W(a[1]), wb = W(b[1]), A = [a[0], a[1], wa], B = [b[0], b[1], wb], A2 = [a[0], a[1], -wa], B2 = [b[0], b[1], -wb];
      p.hex(A, B, B2, A2, o); if (b[0] - a[0] > .01) { p.hex([a[0], y0, w0], [b[0], y0, w0], B, A, o); p.hex([b[0], y0, -w0], [a[0], y0, -w0], A2, B2, o); }
    } };
  for (const p of [n, f]) {
    shell(p, top, wide, wide * .985, floor, body);
    if (cabin) { shell(p, cabin.slice(0, 4), wide * .95, wide * .78, cabin[0][1], pane); const [, r0, r1] = cabin; p.box(r0[0] - .04, r0[1] - .03, -wide * .8, r1[0] + .04, r1[1] + .025, wide * .8, cabin[4] ?? body, 'b'); }
    for (const [x0, x1, y0, y1] of glass) for (const z of [wide + .012, -wide - .012]) p.quad(z > 0 ? [x0, y0, z] : [x1, y0, z], [z > 0 ? x1 - x0 : x0 - x1, 0, 0], [0, y1 - y0, 0], pane);
    if (band) for (const z of [wide + .009, -wide - .009]) { const [x0, x1, y0, y1, color] = band; p.quad(z > 0 ? [x0, y0, z] : [x1, y0, z], [z > 0 ? x1 - x0 : x0 - x1, 0, 0], [0, y1 - y0, 0], { mode: M.enamel, color, tinted: false }); }
    if (box) p.box(...box, { layer: LAYER.corrugated, color: [.28, .3, .26], tinted: false });
    for (const x of wheels) for (const z of [-1, 1]) { const out = z * (wide + .015), s = p === n ? 12 : 6; p.tube([x, radius, out - z * .24], [x, radius, out], radius, s, dark); p.disc([x, radius, out], radius, z, s, dark); if (p === n) { p.disc([x, radius, out + z * .006], radius * .58, z, 10, { color: [.3, .3, .3], tinted: false }); p.disc([x, radius * 1.06, out - z * .012], radius * 1.22, z, 12, { color: [.015, .015, .015], tinted: false }); } }
  }
  const [x0, x1, y, w] = lights;
  for (const s of [-1, 1]) { n.box(x1 - .01, y, s * w - .14, x1 + .02, y + .15, s * w + .14, { mode: M.head, tinted: false }, 'kb'); n.box(x0 - .02, y, s * w - .14, x0 + .01, y + .13, s * w + .14, { mode: M.tail, tinted: false }, 'fb'); }
  n.box(x1 - .02, y - .22, -wide * .96, x1 + .09, y - .06, wide * .96, { color: [.2, .2, .2], tinted: false }, 'l'); n.box(x0 - .09, y - .22, -wide * .96, x0 + .02, y - .06, wide * .96, { color: [.2, .2, .2], tinted: false }, 'r');
  n.box(x1 + .0, y + .01, -w + .2, x1 + .015, y + .13, w - .2, dark, 'l'); n.box(x1 + .09, y - .2, -.24, x1 + .1, y - .1, .24, { color: [.6, .6, .55], tinted: false }, 'l'); n.box(x0 - .1, y - .2, -.24, x0 - .09, y - .1, .24, { color: [.55, .45, .08], tinted: false }, 'r');
  return [n, f];
}
function fleet(P) {
  const sedan = { top: [[-2.15, .34], [-2.14, .8], [-2.08, .9], [-1.2, .95], [.72, .95], [1.95, .84], [2.12, .74], [2.15, .34]], wide: .82, wheels: [-1.32, 1.36], lights: [-2.15, 2.15, .58, .58], glass: [] };
  P.car = vehicle({ ...sedan, cabin: [[-1.45, .95], [-.95, 1.37], [.12, 1.37], [.78, .95]] });
  P.taxi = vehicle({ ...sedan, cabin: [[-1.45, .95], [-.95, 1.37], [.12, 1.37], [.78, .95], { mode: M.enamel, color: [.42, .42, .4], tinted: false }] });
  P.taxi[0].box(-.5, 1.39, -.26, -.36, 1.53, .26, { mode: M.head, tinted: false }, 'b');
  P.van = vehicle({ top: [[-2.3, .36], [-2.28, 1.8], [-2.2, 1.93], [1.2, 1.95], [1.4, 1.9], [2.12, 1.1], [2.28, 1.0], [2.3, .36]], wide: .85, wheels: [-1.45, 1.5], lights: [-2.3, 2.3, .68, .6], glass: [[.45, 1.3, 1.1, 1.7], [-.8, .3, 1.1, 1.7], [-2.05, -.95, 1.1, 1.7]] });
  P.minibus = vehicle({ top: [[-3, .4], [-2.98, 2.35], [-2.85, 2.48], [2.45, 2.5], [2.68, 2.4], [2.96, 1.2], [3, .4]], wide: .98, radius: .36, wheels: [-1.75, 1.95], lights: [-3, 3, .72, .7], glass: [[1.55, 2.55, 1.2, 2.1], [.45, 1.4, 1.2, 2.1], [-.65, .3, 1.2, 2.1], [-1.75, -.8, 1.2, 2.1], [-2.8, -1.9, 1.2, 2.1]], band: [-2.96, 2.94, .86, 1.02, [.3, .025, .02]] });
  const rows = []; for (let i = 0; i < 8; i++) for (const y of [1.35, 3.05]) rows.push([-5 + i * 1.22, -5 + i * 1.22 + 1.06, y, y + .78]);
  P.bus = vehicle({ top: [[-5.3, .42], [-5.28, 4.2], [-5.1, 4.38], [5, 4.4], [5.22, 4.2], [5.3, .42]], wide: 1.22, radius: .48, wheels: [-2.9, 3.3], lights: [-5.3, 5.3, .8, .9], glass: rows, band: [-5.26, 5.26, 2.36, 2.72, [.45, .42, .34]] });
  P.truck = vehicle({ top: [[1.5, .55], [1.52, 2.1], [1.62, 2.16], [2.7, 2.16], [3.1, 1.3], [3.18, 1.2], [3.2, .55]], floor: .5, wide: 1, radius: .42, wheels: [-2, 2.35], lights: [-3.2, 3.2, .72, .74], glass: [[1.85, 2.7, 1.3, 1.95]], box: [-3.2, .8, -1.06, 1.4, 2.7, 1.06] });
  // windscreens
  const pane = { mode: M.window, tinted: false };
  P.van[0].hex([1.46, 1.84, .76], [2.08, 1.15, .78], [2.08, 1.15, -.78], [1.46, 1.84, -.76], pane, .015); P.minibus[0].hex([2.74, 2.2, .88], [2.955, 1.28, .9], [2.955, 1.28, -.9], [2.74, 2.2, -.88], pane, .015);
  P.bus[0].hex([5.25, 2.2, 1.12], [5.29, 1.3, 1.12], [5.29, 1.3, -1.12], [5.25, 2.2, -1.12], pane, .02); P.bus[0].hex([5.2, 3.95, 1.12], [5.24, 3.1, 1.12], [5.24, 3.1, -1.12], [5.2, 3.95, -1.12], pane, .03); P.truck[0].hex([2.76, 2.06, .88], [3.08, 1.36, .88], [3.08, 1.36, -.88], [2.76, 2.06, -.88], pane, .015);
}

function parts() {
  const P = {};
  P.cage = cage('cage'); P.glazed = cage('glazed'); P.bars = cage('bars');
  { const n = new Part(), f = new Part(), dark = { color: [.2, .2, .2], tinted: false };
    n.box(-.34, 0, .02, .34, .44, .46, { layer: LAYER.render }, 'fk'); n.quad([-.34, 0, .46], [.68, 0, 0], [0, .44, 0], { mode: M.grille });
    n.box(-.36, -.05, 0, -.32, 0, .48, dark, 'k').box(.32, -.05, 0, .36, 0, .48, dark, 'k'); n.tube([.28, .02, .42], [.28, -.5, .06], .012, 3, dark);
    f.box(-.34, 0, 0, .34, .44, .46, { layer: LAYER.render }, 'kb'); P.ac = [n, f]; }
  { const n = new Part(), o = { layer: LAYER.concrete }; n.box(-.5, -.04, 0, .5, .03, 1, o, 'k'); P.hood = [n, n]; }
  { const n = new Part(), o = { layer: LAYER.corrugated, uv: [[0, 0], [2, 0], [2, 1], [0, 1]] };
    n.quad([-.5, -.22, 1], [1, 0, 0], [0, .22, -1], o); n.quad([-.5, -.01, 0], [1, 0, 0], [0, -.22, 1], { ...o, color: [.5, .5, .5] });
    const f = new Part(); f.quad([-.5, -.22, 1], [1, 0, 0], [0, .22, -1], o); f.quad([-.5, -.01, 0], [1, 0, 0], [0, -.22, 1], { ...o, color: [.5, .5, .5] });
    for (const x of [-.46, .46]) n.tube([x, -.55, 0], [x, -.2, .92], .012, 3, { color: IRON, tinted: false }); P.awning = [n, f]; }
  { const n = new Part(), f = new Part(); n.tube([0, 0, 0], [0, 1, 0], .052, 8, { layer: LAYER.render }); f.tube([0, 0, 0], [0, 1, 0], .052, 3); P.pipe = [n, f]; }
  { const n = new Part(), f = new Part(); n.tube([-.5, 0, 0], [.5, 0, 0], .04, 7, { layer: LAYER.render }); f.tube([-.5, 0, 0], [.5, 0, 0], .04, 3); P.run = [n, f]; }
  { const n = new Part(), f = new Part(); // a bundle of sagging cables
    for (const [y, z, r, s] of [[0, 0, .016, .35], [.05, .03, .011, .5], [-.03, .05, .013, .42], [.02, -.04, .009, .65], [.08, 0, .007, .28]])
      for (let i = 0; i < 6; i++) { const at = (t) => [t - .5, y - s * (1 - (2 * t - 1) ** 2), z * (1 + .8 * Math.sin(t * 7 + y * 40))]; n.tube(at(i / 6), at((i + 1) / 6), r, 3); if (z === 0 && y === 0) f.tube(at(i / 6), at((i + 1) / 6), .022, 3); }
    P.cable = [n, f]; }
  { const n = new Part(), f = new Part(); // wires and hoses slung across an alley over the years, nobody knows whose
    for (let k = 0; k < 15; k++) {
      const h = (q) => { const v = Math.sin(k * 12.9898 + q * 78.233) * 43758.5453; return v - Math.floor(v); }, y0 = h(1) * .7, y1 = h(2) * .7, z0 = (h(3) - .5) * .9, z1 = (h(4) - .5) * .9, s = .12 + h(5) * h(5) * .75, r = k % 5 ? .007 + h(6) * .007 : .022;
      const at = (t) => [t - .5, y0 + (y1 - y0) * t - s * (1 - (2 * t - 1) ** 2), z0 + (z1 - z0) * t + .12 * Math.sin(t * 9 + k)], color = k % 5 ? [1, 1, 1] : [[4, 4.2, 4.4], [3, 5, 8], [6, 5.6, 5]][k / 5];
      for (let i = 0; i < 6; i++) n.tube(at(i / 6), at((i + 1) / 6), r, 3, { color });
      if (k % 4 === 0) for (let i = 0; i < 3; i++) f.tube(at(i / 3), at((i + 1) / 3), .018, 3, { color });
    }
    P.tangle = [n, f]; }
  { const n = new Part(), f = new Part(), rows = [[0, 0], [.35, -.05], [.7, -.2], [1, -.46]]; // a loose sheet of iron over a door, bent by its own weight
    for (let i = 0; i < 3; i++) { const [z0, y0] = rows[i], [z1, y1] = rows[i + 1], o = { layer: LAYER.corrugated, uv: [[0, z0], [2, z0], [2, z1], [0, z1]] }; for (const p of [n, f]) p.quad([.5, y0, z0], [-1, 0, 0], [0, y1 - y0, z1 - z0], o).quad([-.5, y0 - .01, z0], [1, 0, 0], [0, y1 - y0, z1 - z0], { ...o, color: [.5, .5, .5] }); }
    P.tin = [n, f]; }
  { const n = new Part(), f = new Part(), cane = { layer: LAYER.dirty, color: [1.5, 1.45, 1.4] }, old = { layer: LAYER.dirty, color: [1.1, 1, .9] }; // cane baskets from the workshops, stacked
    n.cup([0, 0, 0], .2, .27, .3, 10, cane).cup([.02, .13, .01], .2, .28, .32, 10, old).cup([-.02, .27, .02], .19, .27, .3, 10, cane).cup([.5, 0, .1], .21, .29, .34, 10, old);
    f.cup([0, 0, 0], .22, .28, .58, 5, cane).cup([.5, 0, .1], .21, .29, .34, 5, old); P.basket = [n, f]; }
  { const n = new Part(), bag = [[.4, .4, .38], [.2, .15, .12], [.3, .31, .32], [.3, .26, .2], [.46, .45, .42]]; // paper, rags and plastic bags trodden into the corners
    for (let k = 0; k < 9; k++) { const a = k * 2.4, d = .12 + .07 * k, x = Math.cos(a) * d, z = Math.sin(a) * d * .6, w = .05 + k % 4 * .03, o = { layer: LAYER.dirty, color: bag[k % 5], tinted: false }; n.hex([x - w, .05, z + w], [x + w, .052, z + w * .7], [x + w * .7, .054, z - w], [x - w * .8, .05, z - w * .8], o); if (k % 3 === 0) for (const [p, q] of [[[-w, w], [w, w]], [[w, w], [w, -w]], [[w, -w], [-w, -w]], [[-w, -w], [-w, w]]]) { const s = .55, lift = .05 + k * .008; n.hex([x + p[0] * 1.3, .02, z + p[1] * 1.3], [x + q[0] * 1.3, .02, z + q[1] * 1.3], [x + q[0] * s + .02, lift + .03, z + q[1] * s], [x + p[0] * s + .02, lift, z + p[1] * s], o); } if (k % 3 === 0) n.hex([x - w * .55 + .02, .09, z + w * .55], [x + w * .55 + .02, .1, z + w * .55], [x + w * .55 + .02, .1, z - w * .55], [x - w * .55 + .02, .09, z - w * .55], o); }
    P.litter = [n, n]; }
  for (const [name, list] of [['washing', [['shirt', .34], ['trousers', .78], ['towel', 1.2], ['shirt', 1.66]]], ['sheets', [['towel', .3], ['sheet', .86], ['vest', 1.4], ['trousers', 1.74]]]]) { // washing on a pole
    const n = new Part(), f = new Part(), tone = [[1, 1, 1], [.66, .68, .78], [1.1, 1, .85], [.5, .46, .44]];
    n.tube([0, 0, 0], [0, .12, 2], .016, 4, { color: [.42, .34, .2], tinted: false });
    list.forEach(([kind, z], i) => {
      const o = { mode: M.cloth, color: tone[i], tinted: i !== 3 }, top = .05 * z, bit = (a, b, y0, y1, d = 0) => [n, f].forEach((p) => p.quad([d, top - y1, z + b], [0, 0, a - b], [0, y1 - y0, 0], o)); // from a to b along the pole, y0 to y1 below it
      if (kind === 'shirt') { bit(-.17, .17, 0, .62); bit(-.3, -.17, .02, .24); bit(.17, .3, .02, .24); }
      else if (kind === 'vest') { bit(-.15, .15, .1, .52); bit(-.13, -.07, 0, .1); bit(.07, .13, 0, .1); }
      else if (kind === 'trousers') { bit(-.17, .17, 0, .22); bit(-.17, -.02, .22, .88); bit(.02, .17, .22, .84); }
      else if (kind === 'towel') bit(-.15, .15, 0, .5, .01); else bit(-.36, .36, 0, .92);
    });
    P[name] = [n, f];
  }
  { const n = new Part(), f = new Part(), o = { color: [1, 1, 1] }; n.tube([0, 0, 0], [0, 3, 0], .022, 4, o).tube([-.8, 2.9, 0], [.8, 2.9, 0], .014, 3, o); f.tube([0, 0, 0], [0, 3, 0], .022, 3, o).tube([-.8, 2.9, 0], [.8, 2.9, 0], .016, 3, o);
    for (let i = 0; i < 7; i++) { const x = -.75 + i * .25, l = .55 - i * .045; n.tube([x, 2.9, -l], [x, 2.9, l], .008, 3, o); if (i % 2 === 0) f.tube([x, 2.9, -l], [x, 2.9, l], .012, 3, o); } P.aerial = [n, f]; }
  { const n = new Part(), f = new Part(), o = { layer: LAYER.dirty }; for (const [p, s] of [[n, 14], [f, 7]]) { p.tube([0, .25, 0], [0, 1.35, 0], .52, s, o).tube([0, 1.35, 0], [0, 1.46, 0], .4, s, o); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, b = a + Math.PI / 3; p.quad([0, 1.46, 0], [Math.cos(b) * .5, -.1, Math.sin(b) * .5], [Math.cos(a) * .5 - Math.cos(b) * .5, 0, Math.sin(a) * .5 - Math.sin(b) * .5], o); } p.box(-.45, 0, -.45, .45, .25, .45, { color: [.4, .38, .34], tinted: false, layer: LAYER.concrete }, 'b'); } P.tank = [n, f]; }
  { const n = new Part(), o = { layer: LAYER.dirty }; n.box(-.5, 0, -.35, .1, .5, .3, o, 'b').box(.12, 0, -.3, .5, .8, .1, { layer: LAYER.corrugated, color: [.9, .8, .7] }, 'b').box(-.3, .5, -.3, .0, .72, .2, { color: [.4, .36, .3], tinted: false }, 'b').quad([-.6, .02, .75], [1.3, 0, 0], [0, .5, -.4], { layer: LAYER.corrugated, color: [.5, .45, .4], tinted: false }); P.junk = [n, n]; }
  { const n = new Part(), o = { color: [.3, .3, .28], tinted: false }; n.box(-.63, .03, -.05, .63, .09, .03, o).tube([-.6, 0, .0], [.6, 0, .0], .02, 6, { mode: M.lamp }); P.tube = [n, n]; }
  { const n = new Part(), o = { mode: M.sign, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }, f = { color: IRON, tinted: false };  // hangs across the pavement
    n.quad([-.05, 0, 1], [0, 0, -1], [0, 1, 0], { ...o }); n.quad([.05, 0, 0], [0, 0, 1], [0, 1, 0], { ...o }); n.box(-.05, 0, 0, .05, 1, 1, f, 'lr'); n.tube([0, 1, -.2], [0, 1.04, 1.02], .02, 4, f).tube([0, .02, -.2], [0, -.02, 1.02], .02, 4, f); P.sign = [n, n]; }
  { const n = new Part(); n.quad([-.5, 0, .08], [1, 0, 0], [0, 1, 0], { mode: M.sign, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }).box(-.5, 0, 0, .5, 1, .08, { color: IRON, tinted: false }, 'fk'); P.board = [n, n]; }
  { const n = new Part(), f = new Part(); for (let i = 0; i < 5; i++) { const a = i * 1.26, c = Math.cos(a), s = Math.sin(a); for (const p of i < 2 ? [n, f] : [n]) p.quad([-c * .4, 0, -s * .4], [c * .8, 0, s * .8], [s * .3, .75, -c * .3], { mode: M.leaf, uv: [[0, 0], [1, 0], [1, 1], [0, 1]], tinted: false }); } n.tube([0, -.1, 0], [0, .1, 0], .14, 7, { color: [.4, .2, .12], tinted: false }); P.plant = [n, f]; }
  { const n = new Part(), f = new Part(), iron = { color: [.5, .5, .5], layer: LAYER.rust }, pot = [[.36, .16, .09], [.3, .3, .28], [.4, .2, .12]], d = .38; // flower pots on a steel shelf outside the cage
    for (const z of [.02, d * .5, d]) n.box(-.5, -.02, z - .01, .5, 0, z + .01, iron, 'b'); for (const x of [-.5, 0, .49]) n.box(x, -.02, 0, x + .015, .16, d, iron, 'tb'); n.box(-.5, .14, d - .01, .5, .16, d + .01, iron);
    f.box(-.5, -.02, 0, .5, .16, d, { color: [.22, .2, .18], tinted: false }, 'kt');
    [-.34, -.02, .31].forEach((x, i) => { n.tube([x, 0, .2], [x, .17, .2], .085, 7, { color: pot[i], tinted: false }); for (let k = 0; k < 3; k++) { const a = i * 1.3 + k * 2.1, c = Math.cos(a), s = Math.sin(a), w = .5 + .12 * i, h = .42 + .16 * ((i + k) % 3); const o = { mode: M.leaf, uv: [[0, 0], [1, 0], [1, 1], [0, 1]], tinted: false }; for (const p of k ? [n] : [n, f]) p.quad([x - c * w / 2, .1, .2 - s * w / 2], [c * w, 0, s * w], [s * .12, h, -c * .12], o); } });
    P.rack = [n, f]; }
  { const n = new Part(), f = new Part(), wood = { color: [.22, .17, .11], tinted: false }, y = (x) => 1.95 - .22 * (1 - (x / 2) ** 2), shade = [[1, 1, 1], [.75, .77, .85], [1.1, 1.05, .95], [.62, .6, .62]]; // a line of washing between two poles
    for (const p of [n, f]) for (const x of [-2, 2]) p.tube([x, 0, 0], [x, 2.05, 0], .025, 4, wood);
    for (let i = 0; i < 6; i++) n.tube([-2 + i * 4 / 6, y(-2 + i * 4 / 6), 0], [-2 + (i + 1) * 4 / 6, y(-2 + (i + 1) * 4 / 6), 0], .006, 3, wood);
    for (let i = 0, x = -1.85; x < 1.6; i++) { const w = [.36, .62, .3, .5, .42, .8, .34][i % 7], h = [.62, .9, .5, .74, .66, .95, .55][i * 3 % 7], o = { mode: M.cloth, color: i % 5 === 2 ? shade[0] : [.78, .78, .75].map((v) => v * shade[i % 4][0]), tinted: i % 5 === 2 }; for (const p of [n, f]) p.quad([x, y(x + w / 2) - h, 0], [w, 0, 0], [0, h, 0], o); x += w + .06; }
    P.line = [n, f]; }
  { const n = new Part(), o = { layer: LAYER.dirty }; // planks and bamboo poles left over from building
    [[0, 1.5, .0, 0], [.12, 1.3, .05, .06], [-.16, 1.6, -.03, .03], [.25, 1.1, .3, .1], [-.3, 1.2, -.25, .13], [.05, 1.4, .5, .18]].forEach(([z, l, turn, y], i) => { const c = Math.cos(turn), s = Math.sin(turn), w = .05 + i % 3 * .03; n.hex([-l * c, y + .06, z + l * s + w], [l * c, y + .06, z - l * s + w], [l * c, y + .06, z - l * s - w], [-l * c, y + .06, z + l * s - w], { ...o, color: i % 3 === 1 ? [1.4, 1.35, 1.2] : [.9, .9, .9] }); n.hex([-l * c, y, z + l * s + w], [l * c, y, z - l * s + w], [l * c, y + .06, z - l * s + w], [-l * c, y + .06, z + l * s + w], { ...o, color: [.6, .6, .6] }); n.hex([l * c, y, z - l * s - w], [-l * c, y, z + l * s - w], [-l * c, y + .06, z + l * s - w], [l * c, y + .06, z - l * s - w], { ...o, color: [.6, .6, .6] }); });
    P.planks = [n, n]; }
  { const n = new Part(), f = new Part(), o = { mode: M.gate, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }; for (const p of [n, f]) p.quad([-.5, 0, .05], [1, 0, 0], [0, 1, 0], o); n.box(-.54, 0, 0, -.49, 1.02, .08, { color: [.5, .5, .5] }, 'kb').box(.49, 0, 0, .54, 1.02, .08, { color: [.5, .5, .5] }, 'kb').box(-.54, 1, 0, .54, 1.04, .1, { color: [.5, .5, .5] }, 'k'); P.gate = [n, f]; }
  { const n = new Part(), d = { color: [.05, .05, .05], tinted: false }; n.box(-.16, 0, 0, .16, .42, .16, {}, 'k').box(-.1, .2, .16, .1, .34, .165, d, 'k').box(-.42, .06, 0, -.2, .34, .12, { color: [.8, .8, .78] }, 'k').tube([0, .42, .06], [0, 1.9, .06], .016, 4, d).tube([-.3, .34, .05], [-.3, 1.9, .05], .012, 4, d).tube([.1, 0, .06], [.1, -.7, .06], .014, 4, d); P.meter = [n, n]; }
  { const n = new Part(); n.box(-.16, 0, -.34, .16, .1, .34, { color: [.3, .31, .3], tinted: false }, 'b').quad([-.14, -.02, -.3], [.28, 0, 0], [0, 0, .6], { mode: M.sodium }); n.hex([-.14, 0, .3], [.14, 0, .3], [.14, -.05, .2], [-.14, -.05, .2], { mode: M.sodium }); P.lantern = [n, n]; }
  fleet(P);
  return P;
}
const REACH = { cage: 42, glazed: 42, bars: 42, ac: 40, hood: 30, awning: 45, pipe: 30, run: 22, cable: 26, tangle: 20, tin: 45, basket: 18, litter: 60, washing: 45, sheets: 45, aerial: 35, tank: 50, junk: 60, tube: 80, sign: 99, board: 99, plant: 40, rack: 34, line: 55, planks: 60, gate: 30, meter: 30, lantern: 99, car: 45, taxi: 45, van: 45, minibus: 55, bus: 70, truck: 50 };
const HIDE = { ac: 420, pipe: 260, run: 60, cable: 60, tangle: 50, tin: 120, basket: 60, litter: 26, washing: 300, sheets: 300, aerial: 300, junk: 900, tube: 120, plant: 170, rack: 190, line: 900, planks: 420, gate: 90, meter: 40, hood: 330 }; // farther than this it is not drawn

function createMaterial(signs, leaves, quality) {
  const alphaBars = `
    vec2 w = max(fwidth(vUv), vec2(1e-4)); float alphaBar = 1.0;
    if (vMode < 1.5) { // painted steel bars with two flat rails, thickened with distance so that they fade instead of flickering
      float gap = 0.105, x = abs(fract(vUv.x / gap) - 0.5) * gap, half_ = 0.008;
      float b = clamp((half_ + w.x * 0.5 - (gap * 0.5 - x)) / w.x, 0.0, 1.0) * min(1.0, (2.0 * half_ + w.x) / w.x), r = 1.0 - step(0.02, abs(abs(vUv.y - 0.6) - 0.28));
      b = mix(b, 0.3, clamp(w.x / gap * 1.6 - 0.5, 0.0, 1.0)); alphaBar = max(b, r);
    }`;
  return lit({
    side: THREE.DoubleSide, coverage: true, uniforms: { uSigns: { value: signs }, uLeaves: { value: leaves } },
    defines: { ATTRIBUTES: 'in vec3 color; in vec3 aUv; in vec2 aMode;' }, functions: 'uniform sampler2D uSigns, uLeaves;',
    varyings: 'vary vec3 vColor; vary vec2 vUv; flat vary int vLayer; flat vary float vMode, vPick;',
    vertex: `vec3 size = vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz)); float tinted = aMode.y; vMode = aMode.x; vLayer = int(aUv.z + 0.5); vUv = aUv.xy;
      #ifdef USE_INSTANCING_COLOR
        vColor = color * mix(vec3(1.0), instanceColor, tinted); vPick = instanceColor.r; if (abs(vMode - 5.0) < 0.5) vColor = vec3(1.0);
        float id = fract(dot(m[3].xyz, vec3(0.37, 0.73, 0.19)));
      #endif
      if (vMode < 2.5 || abs(vMode - 6.0) < 0.5 || (vMode > 7.5 && vMode < 9.5) || abs(vMode - 14.0) < 0.5) vUv.x *= abs(normal.x) > 0.7 ? size.z : size.x;
      if (abs(vMode - 3.0) < 0.5) { float f = (1.0 - (aUv.y > 0.1 ? 1.0 : 0.0)); pos.x += f * (0.07 * sin(uTime * 1.7 + m[3].x + pos.z * 3.0) + 0.04 * sin(uTime * 3.1 + m[3].z)); nrm.y += 0.0; }
      if (vMode > 7.5 && vMode < 9.5) vPick = id;`,
    surface: `
      vec3 a, r; float q; photo(vLayer, vUv, a, r, q); int mode = int(vMode + 0.5);
      s.albedo = (vLayer == ${LAYER.rust} ? a * 1.4 : a * 2.5) * vColor; s.rough = clamp(q, 0.3, 1.0);
      if (mode != 3 && mode != 7) s.normal = normalize(frame(face, vPos, vUv) * r);
      float stain = noise(vec2(vUv.x * 3.0 + vPick * 40.0, vUv.y * 0.7 + vPos.y * 0.5)) * noise(vPos.xz * 1.3 + vPos.y * 0.4);
      vec3 dirt = vec3(0.30, 0.27, 0.22), rust = vec3(0.30, 0.15, 0.07);
      float worn = smoothstep(0.08, 0.5, stain); s.albedo *= 1.0 - 0.35 * noise(vPos.xz * 2.1 + vPos.y * 1.7);
      if (mode == 0) s.albedo = mix(s.albedo, s.albedo * dirt, worn * 0.85);
      else if (mode == 1) { ${alphaBars} alpha = alphaBar; s.albedo = mix(vColor, rust, smoothstep(0.2, 0.45, stain)) * 0.75; s.rough = 0.6; s.normal = face; }
      else if (mode == 2) { float l = fract(vUv.y / 0.035), far = clamp(fwidth(vUv.y) / 0.035 - 0.3, 0.0, 1.0); bool fan = length(vUv - vec2(0.24, 0.22)) < 0.17; s.albedo = vColor * mix(fan ? 0.18 + 0.5 * step(0.6, l) : 0.5 + 0.5 * step(0.35, l), 0.55, far); s.albedo = mix(s.albedo, rust, smoothstep(0.25, 0.5, stain)); }
      else if (mode == 3) { s.albedo = vColor * (0.85 + 0.15 * sin(vUv.x * 45.0)); s.thin = 0.8; s.rough = 1.0; s.normal = normalize(face + 0.35 * sin(vUv.x * 22.0 + vPos.y * 3.0) * vec3(face.z, 0.0, -face.x)); }
      else if (mode == 4) { s.albedo = vec3(0.0); s.glow = vColor * mix(0.9, 0.16, uNight); }
      else if (mode == 5) {
        float id = floor(vPick * 64.0 + 0.5); vec2 t = vUv; t.x = gl_FrontFacing ? t.x : 1.0 - t.x;
        vec2 at = id < 31.5 ? vec2(mod(id, 8.0) + t.x, 0.0) / 8.0 : vec2(mod(id - 32.0, 4.0) + t.x, 0.0) / 4.0;
        at.y = 1.0 - (id < 31.5 ? (floor(id / 8.0) + 1.0 - t.y) * 512.0 : 2048.0 + (floor((id - 32.0) / 4.0) + 1.0 - t.y) * 128.0) / 2816.0;
        vec3 c = texture(uSigns, at).rgb; s.albedo = c * 0.85; s.rough = 0.5; s.normal = face;
        float on = step(0.2, fract(id * 0.618 + vPick * 7.0)); s.glow = c * on * uNight * 0.05;
      }
      else if (mode == 6 || mode == 9 || mode == 8) {
        float y = vUv.y + (mode == 6 ? 0.92 : 0.0), px = max(fwidth(vUv.x), fwidth(vUv.y)) + 1e-4; vec2 g = vec2(vUv.x / 0.5, (y - 0.92) / 0.41), e = (0.5 - abs(fract(g) - 0.5)) * vec2(0.5, 0.41);
        float f = 1.0 - clamp((min(e.x, e.y) - 0.018) / px + 0.5, 0.0, 1.0); f = mix(f, 0.16, clamp(px * 5.0 - 0.6, 0.0, 1.0)); float id = vPick, h = hash(floor(g) + floor(id * 91.0)), room = hash(floor(vPos.xz * 0.3) + floor(vPos.y / 2.8));
        if ((y < 0.9 && (mode != 8 || vLayer != ${LAYER.rust})) || y > 2.12) { photo(mode == 8 ? ${LAYER.corrugated} : ${LAYER.render}, vUv, a, r, q); s.albedo = mix(a * 2.5 * vColor, vColor * dirt, worn * 0.85); }
        else if (mode == 8) { // bars seen from afar: what shows between them is the shaded wall, plants, boxes, washing
          vec2 k = vec2(vUv.x + floor(id * 91.0) * 3.0, y); float heap = noise(k * vec2(2.6, 2.2) + 7.0) * 0.7 + noise(k * 6.0) * 0.3, o2 = noise(k * vec2(1.7, 0.9) + 31.0);
          vec3 behind = vec3(0.10, 0.095, 0.08) * (1.35 - 0.45 * y), thing = o2 < 0.35 ? vec3(0.07, 0.12, 0.05) : o2 < 0.55 ? vec3(0.22, 0.17, 0.11) : o2 < 0.7 ? vec3(0.15, 0.19, 0.23) : vec3(0.32, 0.30, 0.26);
          behind = mix(behind, thing, smoothstep(0.02, 0.1, heap - 0.18 - 0.22 * y));
          if (y > 1.15 && y < 1.9) behind = mix(behind, o2 < 0.5 ? vec3(0.42, 0.41, 0.38) : vec3(0.2, 0.2, 0.28), step(0.62, noise(vec2(k.x * 2.2, floor(id * 13.0)))) * 0.8);
          behind = mix(behind, vec3(0.12, 0.115, 0.098) * (1.3 - 0.4 * (y - 1.0)), clamp(px * 22.0 - 0.45, 0.0, 0.88));
          float rail = abs(fract(y / 0.43 - 0.14) - 0.5) * 0.43, r1 = clamp((0.2 - rail + 0.0) / -px + 0.5, 0.0, 1.0), post = clamp((0.022 - e.x) / px + 0.5, 0.0, 1.0);
          s.albedo = mix(behind, mix(vColor, rust, smoothstep(0.3, 0.6, stain) * 0.5), max(0.24, max(r1, post) * min(1.0, 0.05 / px))); s.rough = 0.9; s.normal = face; s.sun = mix(0.12, 1.0, max(r1, post) * min(1.0, 0.05 / px) * 0.8 + 0.2 * smoothstep(1.4, 0.0, y)); s.ao = 0.75; } // it is shady in there
        else { float sash = hash(floor(g / 2.0) + floor(id * 91.0) + 0.5); bool film = sash < 0.07 || h < 0.02; s.albedo = mix(film ? vec3(0.17, 0.175, 0.155) * (0.4 + h) : vec3(0.02), vColor * 0.8, f); s.rough = mix(film ? 0.6 : 0.1, 0.6, f); s.normal = normalize(face + (vec3(hash(floor(g) + 3.0), hash(floor(g) + 5.0), h) - 0.5) * 0.04);
          if (room < mix(0.1, 0.4, uNight)) s.glow = (1.0 - f) * mix(vec3(0.8, 1.0, 0.9), vec3(1.0, 0.7, 0.4), step(0.6, fract(room * 37.0))) * 0.010 * (0.6 + 0.6 * h); }
      }
      else if (mode == 7) { vec4 l = texture(uLeaves, vUv); alpha = clamp((l.a - 0.4) / max(fwidth(l.a), 1e-3) + 0.5, 0.0, 1.0); s.albedo = l.rgb * 0.9; s.thin = 0.7; s.rough = 0.55; }
      else if (mode == 10) { s.albedo = vColor * (0.82 + 0.18 * noise(vPos.xz * 3.0)); s.rough = 0.22 + 0.25 * noise(vPos.xz * 2.0 + vPos.y); s.normal = face; s.albedo = mix(s.albedo, vec3(0.16, 0.14, 0.11), 0.45 * smoothstep(0.95, 0.35, vUv.y)); }
      else if (mode == 11) { s.albedo = vec3(0.012); s.rough = 0.06; s.normal = face; }
      else if (mode == 12) { s.albedo = vec3(0.6); s.rough = 0.15; s.normal = face; s.glow = vec3(1.0, 0.86, 0.6) * uNight * 0.35; }
      else if (mode == 13) { s.albedo = vec3(0.28, 0.02, 0.015); s.rough = 0.2; s.normal = face; s.glow = vec3(1.0, 0.05, 0.02) * uNight * 0.06; }
      else if (mode == 14) { // folding steel gate: narrow leaves, a pierced pattern at the top, as in the alleys
        float w = max(fwidth(vUv.x), 1e-4), k = vUv.x / 0.105, x = fract(k) - 0.5, far = clamp(w / 0.105 * 2.0 - 0.4, 0.0, 1.0), y = vUv.y;
        s.albedo = vColor * (0.8 + 0.2 * noise(vec2(floor(k), y * 3.0))) * mix(smoothstep(0.5, 0.36, abs(x)) * 0.75 + 0.25, 0.8, far);
        vec2 g = vec2(x * 0.105, fract(y * 13.0) / 13.0 - 0.038); float hole = y > 0.80 && y < 0.95 ? 1.0 - smoothstep(0.018, 0.024, length(g)) : 0.0; s.albedo *= 1.0 - 0.85 * mix(hole, 0.2 * step(0.8, y) * step(y, 0.95), far);
        s.albedo = mix(s.albedo, rust, smoothstep(0.22, 0.5, stain) * 0.8); s.albedo *= 1.0 - 0.5 * smoothstep(0.2, 0.0, y); s.rough = 0.5; s.normal = normalize(face + vec3(face.z, 0.0, -face.x) * x * 0.9 * (1.0 - far)); }
      else if (mode == 15) { s.albedo = vec3(0.3); s.rough = 0.3; s.glow = vColor * uNight * 0.12; }
      if (mode != 1 && mode != 7) alpha = 1.0;
      if (alpha < 0.04) discard;`,
    depthSurface: `if (vMode > 0.5 && vMode < 1.5) { if (abs(fract(vUv.x / 0.21) - 0.5) < 0.32) discard; }`,
  }, quality);
}

// Thousands of parts, sorted by 12 m squares. Each frame the visible squares are copied into two draw calls per part.
export class Scatter extends THREE.Group {
  constructor(items, textures, quality) {
    super();
    const material = createMaterial(textures.signs, textures.ficus, quality), shapes = parts(), o = new THREE.Object3D();
    this.sets = []; this.cells = new Map(); this.reach = quality.reach;
    for (const [name, list] of Object.entries(items)) {
      const cellOf = (t) => Math.floor(t.x / 12) * 1000 + Math.floor(t.z / 12), sorted = list.map((t) => [cellOf(t), t]).sort((a, b) => a[0] - b[0]);
      const matrix = new Float32Array(list.length * 16), color = new Float32Array(list.length * 3), blocks = new Map(), n = list.length;
      sorted.forEach(([cell, t], i) => {
        o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.rot ?? 0, t.lean ?? 0, 'YXZ'); o.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
        if (name === 'sign') o.scale.set(1, t.sy, t.sx); if (name === 'plant') o.scale.setScalar(t.sx);
        o.updateMatrix(); o.matrix.toArray(matrix, i * 16); color.set(t.tile !== undefined ? [(t.tile) / 64, 0, 0] : t.color ?? [1, 1, 1], i * 3);
        const b = blocks.get(cell) ?? blocks.set(cell, { from: i, to: i, lo: 1e9, hi: -1e9 }).get(cell); b.to = i + 1; b.lo = Math.min(b.lo, t.y); b.hi = Math.max(b.hi, t.y + (t.sy ?? 1));
        const c = this.cells.get(cell) ?? this.cells.set(cell, { x: (Math.floor(t.x / 12) + .5) * 12, z: (Math.floor(t.z / 12) + .5) * 12, lo: 1e9, hi: -1e9 }).get(cell); c.lo = Math.min(c.lo, t.y - 1); c.hi = Math.max(c.hi, t.y + 3);
      });
      const meshes = shapes[name].map((part) => {
        const mesh = new THREE.InstancedMesh(part.geometry(), material, n);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false; this.add(mesh); return mesh;
      });
      this.sets.push({ name, matrix, color, blocks, meshes, near: (REACH[name] ?? 40) * quality.reach, hide: (HIDE[name] ?? 1e9) * quality.reach });
    }
  }
  fill(choose) { // choose(cell, set) -> 0 near, 1 far, -1 not at all
    for (const s of this.sets) {
      const count = [0, 0];
      for (const [cell, b] of s.blocks) {
        const k = choose(this.cells.get(cell), s); if (k < 0) continue;
        const m = s.meshes[k], at = count[k];
        m.instanceMatrix.array.set(s.matrix.subarray(b.from * 16, b.to * 16), at * 16); m.instanceColor.array.set(s.color.subarray(b.from * 3, b.to * 3), at * 3);
        count[k] += b.to - b.from;
      }
      s.meshes.forEach((m, k) => {
        m.count = count[k]; m.visible = count[k] > 0; if (!count[k]) return;
        for (const [a, n] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, count[k] * n); a.needsUpdate = true; }
      });
    }
  }
  all() { this.fill((c, s) => (['run', 'cable', 'tangle', 'basket', 'litter', 'tube', 'plant', 'meter', 'gate', 'lantern', 'rack'].includes(s.name) ? -1 : 1)); } // for the shadow map
  update(camera, frustum) {
    const p = camera.position, sphere = new THREE.Sphere();
    for (const c of this.cells.values()) {
      sphere.center.set(c.x, (c.lo + c.hi) / 2, c.z); sphere.radius = Math.hypot(8.5, (c.hi - c.lo) / 2);
      c.seen = frustum.intersectsSphere(sphere); c.d = Math.hypot(Math.max(0, Math.abs(p.x - c.x) - 6), Math.max(0, c.lo - p.y, p.y - c.hi), Math.max(0, Math.abs(p.z - c.z) - 6));
    }
    this.fill((c, s) => (!c.seen || c.d > s.hide ? -1 : c.d < s.near ? 0 : 1));
  }
}
