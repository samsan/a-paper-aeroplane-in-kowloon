import * as THREE from '../vendor/three.module.js';

// Collects walls and roofs into one mesh, with the attributes the facade shader needs.
export class Prisms {
  position = []; normal = []; color = []; fac = [];

  #vertex(x, y, z, n, c, u, v, seed) {
    this.position.push(x, y, z); this.normal.push(...n); this.color.push(c.r, c.g, c.b); this.fac.push(u, v, seed);
  }

  walls(poly, y0, y1, base, color, seed) {
    const p = area(poly) > 0 ? poly : [...poly].reverse();
    let u = 0;
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 1e-4) return;
      const n = [dz / l, 0, -dx / l];
      for (const [q, y, s] of [[b, y0, l], [a, y0, 0], [a, y1, 0], [b, y0, l], [a, y1, 0], [b, y1, l]])
        this.#vertex(q[0], y, q[1], n, color, u + s, y - base, seed);
      u += l;
    });
  }

  cap(poly, y, color, up = true) {
    const pts = poly.map(([x, z]) => new THREE.Vector2(x, z));
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) {
      const [a, b, c] = t.map((i) => poly[i]);
      const faceUp = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0;
      for (const q of faceUp === up ? [a, b, c] : [a, c, b]) this.#vertex(q[0], y, q[1], [0, up ? 1 : -1, 0], color, 0, 0, -1);
    }
  }

  // Free triangle, e.g. for pitched roofs; always faces upwards.
  tri(a, b, c, color) {
    const e = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    if (e.y < 0) { [b, c] = [c, b]; e.negate(); }
    for (const q of [a, b, c]) this.#vertex(q.x, q.y, q.z, [e.x, e.y, e.z], color, 0, 0, -1);
  }

  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('aFac', new THREE.Float32BufferAttribute(this.fac, 3));
    const m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

export function area(poly) {
  return poly.reduce((s, a, i) => { const b = poly[(i + 1) % poly.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
}

export function rect(cx, cz, hx, hz, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]);
}

// Merges simple shapes into one geometry, tinting each part.
export function merge(parts) {
  const position = [], normal = [], color = [];
  for (const [geometry, tint] of parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, c = new THREE.Color(tint), p = g.attributes.position;
    position.push(...p.array); normal.push(...g.attributes.normal.array);
    for (let i = 0; i < p.count; i++) color.push(c.r, c.g, c.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return out;
}

export function boxAt(w, h, d, x, y, z) {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}

// items: { x, y, z, rot, sx, sy, sz, color }
export function instances(geometry, material, items, shadow = true) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  items.forEach((t, i) => {
    o.position.set(t.x, t.y, t.z);
    o.rotation.set(0, t.rot ?? 0, 0);
    o.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    if (t.color) mesh.setColorAt(i, c.set(t.color));
  });
  mesh.castShadow = mesh.receiveShadow = shadow;
  return mesh;
}
