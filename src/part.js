// Building blocks of the kit: flat and curved faces collected into one geometry.
import * as THREE from '../vendor/three.module.js';
import { LAYER } from './materials.js';

// What a face is made of, beyond its photographic layer.
export const M = { solid: 0, bars: 1, grille: 2, cloth: 3, lamp: 4, sign: 5, glass: 6, leaf: 7, farCage: 8, farGlazed: 9, enamel: 10, window: 11, head: 12, tail: 13, gate: 14, sodium: 15 };

export class Part {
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
  // Curved surface through rows of points, with rounded normals; seen from outside, rows follow each other to the right and points go up.
  sheet(rows, o = {}, lift = 0) {
    const k = this.position.length / 3, m = rows[0].length, sub = (a, b) => a.map((v, i) => v - b[i]);
    rows.forEach((row, i) => row.forEach((p, j) => {
      const u = sub(rows[Math.min(i + 1, rows.length - 1)][j], rows[Math.max(i - 1, 0)][j]), w = sub(row[Math.min(j + 1, m - 1)], row[Math.max(j - 1, 0)]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
      this.position.push(...p.map((v, c) => v + n[c] / l * lift)); this.normal.push(...n.map((v) => v / l)); this.color.push(...(o.color ?? [1, 1, 1])); this.uv.push(p[0] + p[2], p[1], o.layer ?? LAYER.render); this.mode.push(o.mode ?? M.solid, o.tinted === false ? 0 : 1);
      if (i + 1 < rows.length && j + 1 < m) { const q = k + i * m + j; this.index.push(q, q + m, q + m + 1, q, q + m + 1, q + 1); }
    }));
    return this;
  }
  lump(c, r, h, k, o = {}) { // a soft round thing on the ground, such as a full bag: k tells one from another
    const rows = []; for (let i = 0; i <= 7; i++) { const a = i / 7 * 6.2832, w = 1 + .14 * Math.sin(a * 2 + k) + .1 * Math.sin(a * 3 + k * 2.3); rows.push([[.8, 0], [1, .22], [.97, .5], [.66, .82], [.2, 1], [.07, 1.12]].map(([q, y]) => [c[0] + Math.sin(a) * r * q * w, c[1] + y * h, c[2] + Math.cos(a) * r * q * w])); }
    return this.sheet(rows, o);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), set = (name, data, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
    set('position', this.position, 3); set('normal', this.normal, 3); set('color', this.color, 3); set('aUv', this.uv, 3); set('aMode', this.mode, 2);
    g.setIndex(this.index);
    return g;
  }
}
