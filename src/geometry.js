import * as THREE from '../vendor/three.module.js';

// Collects plain surfaces into one mesh for the material of createPlain: position, normal, colour, metres + layer.
export class Plain {
  position = []; normal = []; color = []; uv = [];
  tri(a, b, c, color, layer, ua, ub, uc) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const [p, t] of [[a, ua], [b, ub], [c, uc]]) { this.position.push(...p); this.normal.push(n[0] / l, n[1] / l, n[2] / l); this.color.push(...color); this.uv.push(...t, layer); }
  }
  // four corners, anticlockwise seen from the front; uv in metres, measured along the first side
  quad(a, b, c, d, color, layer, turn = false) {
    const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...x) || 1, X = x.map((v) => v / l);
    const at = (p) => { const r = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], s = r[0] * X[0] + r[1] * X[1] + r[2] * X[2], t = Math.sqrt(Math.max(0, r[0] ** 2 + r[1] ** 2 + r[2] ** 2 - s * s)), o = [s + a[0] * .37 + a[2] * .61, t + a[1]]; return turn ? [o[1], o[0]] : o; };
    const [ua, ub, uc, ud] = [a, b, c, d].map(at);
    this.tri(a, b, c, color, layer, ua, ub, uc); this.tri(a, c, d, color, layer, ua, uc, ud);
  }
  // horizontal polygon facing up (or down)
  cap(poly, y, color, layer, up = true) {
    for (const t of THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
      let [a, b, c] = t.map((i) => poly[i]);
      if (((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) !== up) [b, c] = [c, b];
      this.tri([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], color, layer, a, b, c);
    }
  }
  // box on a rectangular (or any convex) footprint; sides from layout.edges
  block(sides, y0, y1, color, layer, capColor = color, capLayer = layer) {
    for (const e of sides) this.quad([e.b[0], y0, e.b[1]], [e.a[0], y0, e.a[1]], [e.a[0], y1, e.a[1]], [e.b[0], y1, e.b[1]], color, layer);
    this.cap(sides.map((e) => e.a), y1, capColor, capLayer);
  }
  mesh(material) {
    const g = new THREE.BufferGeometry(), set = (name, data) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
    set('position', this.position); set('normal', this.normal); set('color', this.color); set('aUv', this.uv);
    return new THREE.Mesh(g, material);
  }
}
