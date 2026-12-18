// Trees grown from rules, with photographic bark and leaves: a spreading fig with aerial roots, a flame tree, a shrub.
import * as THREE from '../vendor/three.module.js';
import { random } from './collision.js';
import { LAYER, lit } from './materials.js';

const KINDS = {
  ficus: { height: 9, trunk: .42, fork: 2.4, spread: .75, levels: 4, split: 3, card: 1.15, cards: 1250, flat: .72, roots: 14, tint: [.40, .50, .34], leaf: 'ficus' },
  flame: { height: 7.5, trunk: .26, fork: 2.1, spread: 1.0, levels: 4, split: 3, card: 1.2, cards: 900, flat: .42, roots: 0, tint: [.52, .62, .40], leaf: 'jacaranda' },
  shrub: { height: 1.5, trunk: .05, fork: .15, spread: .9, levels: 2, split: 4, card: .34, cards: 260, flat: .8, roots: 0, tint: [.42, .44, .27], leaf: 'ficus' },
};

// Grows one tree: { wood, leaves } geometries. share: fraction of the leaf cards kept, with the rest made larger.
function grow(kind, seed, share) {
  const K = KINDS[kind], rnd = random(seed), wood = { p: [], n: [], u: [], i: [] }, tips = [], V = (x, y, z) => new THREE.Vector3(x, y, z), sides = share > .5 ? 7 : share > .15 ? 4 : 3;
  const limb = (a, b, r0, r1) => {
    const d = V().subVectors(b, a), l = d.length(); d.normalize(); const s = Math.abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0), x = V().crossVectors(d, s).normalize(), y = V().crossVectors(d, x), k = wood.p.length / 3;
    for (let i = 0; i <= sides; i++) { const t = i / sides * 2 * Math.PI, n = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); for (const [c, r, v] of [[a, r0, 0], [b, r1, l]]) { wood.p.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r); wood.n.push(n.x, n.y, n.z); wood.u.push(i / sides * 1.2, v + a.y); } if (i < sides) { const c = k + i * 2; wood.i.push(c, c + 2, c + 1, c + 1, c + 2, c + 3); } }
  };
  const branch = (from, dir, length, radius, level) => {
    let at = from.clone(), r = radius; const d = dir.clone(), parts = 3;
    for (let i = 0; i < parts; i++) {
      const next = at.clone().addScaledVector(d, length / parts), r1 = radius * (1 - .45 * (i + 1) / parts);
      if (r > (share > .5 ? .012 : .05)) limb(at, next, r, r1);
      at = next; r = r1; d.x += (rnd() - .5) * .35; d.z += (rnd() - .5) * .35; d.y += level ? .05 : 0; d.normalize();
      if (level >= K.levels - 2) tips.push([at.clone(), d.clone()]);
    }
    if (level >= K.levels) return;
    for (let k = 0, n = K.split + (rnd() < .4 ? 1 : 0); k < n; k++) {
      const a = (k + rnd() * .7) / n * 2 * Math.PI, out = V(Math.cos(a), K.flat * (.35 + rnd() * .7), Math.sin(a)).normalize();
      branch(at, d.clone().multiplyScalar(.45).addScaledVector(out, K.spread).normalize(), length * (.62 + rnd() * .2), r * .72, level + 1);
    }
  };
  if (kind === 'ficus') for (let k = 0; k < 6; k++) { const a = k * 1.05 + rnd() * .4, f = V(Math.cos(a) * K.trunk * 2.4, -.15, Math.sin(a) * K.trunk * 2.4); limb(f, V(Math.cos(a) * K.trunk * .5, 1.1, Math.sin(a) * K.trunk * .5), K.trunk * .3, K.trunk * .55); }
  branch(V(0, -.2, 0), V((rnd() - .5) * .25, 1, (rnd() - .5) * .25).normalize(), K.fork + .2, K.trunk, 0);
  let top = 0; for (const [t] of tips) top = Math.max(top, t.y);
  const fit = K.height / (top + .6), p = [], n = [], u = [], idx = [], c = V(0, K.height * .62, 0), many = Math.round(K.cards * share), size = K.card * Math.min(2.4, share ** -.42);
  for (let k = 0; k < wood.p.length; k++) wood.p[k] *= fit;
  if (K.roots && share > .5) for (let k = 0; k < K.roots; k++) { const t = tips[Math.floor(rnd() * tips.length)][0].clone().multiplyScalar(fit); if (Math.hypot(t.x, t.z) < 2.8) { const b = V(t.x + rnd() * .3, rnd() < .4 ? 0 : t.y * rnd() * .6, t.z); limb(t, b, .018, .012); } }
  for (let k = 0; k < many; k++) {
    const [t, d] = tips[Math.floor(rnd() * tips.length)], o = t.clone().multiplyScalar(fit).add(V((rnd() - .5) * .9, (rnd() - .5) * .6, (rnd() - .5) * .9)), s = size * (.7 + rnd() * .6);
    const out = o.clone().sub(c).normalize(), y = d.clone().addScaledVector(out, .9).add(V((rnd() - .5) * .9, (rnd() - .5) * .7 - (kind === 'flame' ? .1 : .25), (rnd() - .5) * .9)).normalize(), x = V().crossVectors(y, V(rnd() - .5, rnd() + .3, rnd() - .5)).normalize(), b = p.length / 3;
    // normals point away from the middle of the crown, so that it is lit as one volume
    const frond = kind === 'flame' ? (rnd() < .5 ? [.17, .83, .52, .46] : [1, -.75, 0, .4]) : null, wide = frond ? .56 : 1; // two fronds lie on their side in the picture
    for (const [a, e] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { const q = o.clone().addScaledVector(x, a * s * wide).addScaledVector(y, e * s), m = q.clone().sub(c).normalize(); p.push(q.x, q.y, q.z); n.push(m.x, m.y, m.z); if (frond) u.push(frond[0] + e * frond[1], frond[2] + (a + .5) * frond[3]); else u.push(a + .5, e); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const make = (P, N, T, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g; };
  return { wood: make(wood.p, wood.n, wood.u, wood.i), leaves: make(p, n, u, idx) };
}

const SWAY = 'float bend = pos.y * pos.y * 0.0006; pos.x += bend * sin(uTime * 1.1 + m[3].x * 0.3) * 3.0; pos.z += bend * cos(uTime * 0.9 + m[3].z * 0.3) * 3.0;';

// Three levels of detail, chosen per tree and frame.
export class Trees extends THREE.Group {
  constructor(list, textures, quality) {
    super();
    this.sets = []; this.cells = new Map();
    const cellOf = (t) => { const key = Math.floor(t.x / 20) + ' ' + Math.floor(t.z / 20), c = this.cells.get(key) ?? this.cells.set(key, { box: new THREE.Box3() }).get(key), r = 6.5 * t.s; c.box.union(new THREE.Box3(new THREE.Vector3(t.x - r, t.y - .5, t.z - r), new THREE.Vector3(t.x + r, t.y + 11 * t.s, t.z + r))); return c; };
    const bark = lit({ varyings: 'vary vec2 vUv;', vertex: `${SWAY} vUv = uv;`, surface: `vec3 a, r; float q; photo(${LAYER.bark}, vUv, a, r, q); s.albedo = mix(a, vec3(dot(a, vec3(0.333))), 0.6) * 2.5 * vec3(0.17, 0.155, 0.135); s.normal = normalize(frame(face, vPos, vUv) * r); s.rough = q;` }, quality);
    const leaf = (kind) => lit({
      side: THREE.DoubleSide, coverage: true, uniforms: { uLeaves: { value: textures[KINDS[kind].leaf] } }, functions: 'uniform sampler2D uLeaves;', varyings: 'vary vec2 vUv; vary float vShade; vary vec3 vTint;',
      vertex: `${SWAY} pos += 0.03 * sin(uTime * 2.3 + position.yzx * 5.0 + m[3].x); vUv = uv; vShade = clamp(length(position.xz) / 3.6 * 0.5 + position.y / ${KINDS[kind].height.toFixed(1)} * 0.6, 0.0, 1.0);
        float id = fract(m[3].x * 0.37 + m[3].z * 0.71); vTint = vec3(${KINDS[kind].tint.join(', ')}) * mix(vec3(0.85, 0.95, 0.9), vec3(1.2, 1.08, 0.8), id);`,
      surface: `vec4 l = texture(uLeaves, vUv); alpha = clamp((l.a - 0.35) / max(fwidth(l.a), 1e-3) + 0.5, 0.0, 1.0); if (alpha < 0.05) discard;
        s.albedo = l.rgb * vTint; s.thin = 0.75; s.rough = 0.62; vec3 own = normalize(cross(dFdx(vPos), dFdy(vPos))); own *= sign(dot(own, vNormal) + 1e-4); s.normal = normalize(normalize(vNormal) + own * 0.8); face = normalize(vNormal + vec3(0.0, 0.2, 0.0)); s.ao = mix(0.22, 1.0, vShade * vShade); s.albedo *= 0.75 + 0.5 * noise(vPos.xz * 1.7 + vPos.y);`,
      depthSurface: 'if (texture(uLeaves, vUv).a < 0.4) discard;',
    }, quality);
    for (const kind of Object.keys(KINDS)) {
      const mine = list.filter((t) => t.kind === kind), o = new THREE.Object3D(), leaves = leaf(kind), variants = kind === 'shrub' ? 2 : 3;
      leaves.userData.depth.fragmentShader = leaves.userData.depth.fragmentShader.replace('void main()', 'uniform sampler2D uLeaves; void main()');
      for (let v = 0; v < variants; v++) {
        const trees = mine.filter((_, i) => i % variants === v).map((t) => { o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.rot, 0); o.scale.setScalar(t.s); o.updateMatrix(); return { x: t.x, y: t.y + 4 * t.s, z: t.z, r: 6 * t.s, m: o.matrix.toArray(), cell: cellOf(t) }; });
        const lods = (kind === 'shrub' ? [1, .6, .35] : [1, .42, .16]).map((share) => { const g = grow(kind, 100 + v * 7, share); return [new THREE.InstancedMesh(g.wood, bark, trees.length), new THREE.InstancedMesh(g.leaves, leaves, trees.length)]; });
        for (const m of lods.flat()) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.add(m); }
        this.sets.push({ trees, lods, last: '', near: [26 * quality.reach, 80 * quality.reach] });
      }
    }
  }
  fill(choose) {
    for (const s of this.sets) {
      let now = ''; for (const t of s.trees) { t.k = choose(t, s); now += t.k + 1; }
      if (now === s.last) continue; s.last = now;
      const count = [0, 0, 0];
      for (const t of s.trees.filter((t) => t.k >= 0).sort((a, b) => a.d - b.d)) { const { k } = t; for (const m of s.lods[k]) m.instanceMatrix.array.set(t.m, count[k] * 16); count[k]++; }
      s.lods.forEach((pair, k) => pair.forEach((m) => { m.count = count[k]; m.visible = count[k] > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, count[k] * 16); m.instanceMatrix.needsUpdate = true; }));
    }
  }
  behind(veil) { for (const c of this.cells.values()) c.veil = veil.watch(c.box); }
  all() { this.fill(() => 1); }
  update(camera, frustum) {
    const p = camera.position, sphere = new THREE.Sphere();
    this.fill((t, s) => { sphere.center.set(t.x, t.y, t.z); sphere.radius = t.r; const d = t.d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z); if (t.cell.veil.hidden || !frustum.intersectsSphere(sphere)) return -1; return d < s.near[0] ? 0 : d < s.near[1] ? 1 : 2; });
  }
}
