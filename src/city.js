import * as THREE from '../vendor/three.module.js';
import { FLOOR, OVERHANG, addCity, centroid, groundY, random } from './collision.js';
import { Prisms, area, boxAt, instances, merge, rect } from './geometry.js';
import { CAGES, HUTS, WALLS, paint } from './style.js';

const PARAPET = 0.5;

export function createCity(plan, solids, facade) {
  const group = new THREE.Group();
  const rnd = random(1987), pick = (a) => a[Math.floor(rnd() * a.length)];
  const levels = addCity(solids, plan);
  const prisms = new Prisms();
  const huts = [], tanks = [], aerials = [], cages = [];

  plan.lots.forEach((lot, i) => {
    const { base, top } = levels[i];
    if (lot.kind.startsWith('yamen') || lot.kind === 'temple') return addHall(prisms, lot.ground, base, top);
    const color = new THREE.Color(pick(WALLS)).multiplyScalar(0.85 + rnd() * 0.2), seed = 1 + Math.floor(rnd() * 400);
    const foot = Math.min(...lot.ground.map((p) => groundY(...p))) - 0.5;
    if (top > base + OVERHANG) {
      prisms.walls(lot.ground, foot, base + OVERHANG, base, color, seed);
      prisms.cap(lot.upper, base + OVERHANG, color, false);
      prisms.walls(lot.upper, base + OVERHANG, top + PARAPET, base, color, seed);
      prisms.cap(lot.upper, top, color);
    } else {
      prisms.walls(lot.ground, foot, top + PARAPET, base, color, seed);
      prisms.cap(lot.ground, top, color);
    }
    if (lot.floors < 5) return;
    for (let k = 0, n = lot.kind === 'school' ? 2 : 1 + Math.floor(rnd() * 2); k < n; k++) {
      const p = spot(lot.upper, 1.7, rnd);
      if (!p) break;
      const e = longestEdge(lot.upper), hut = { hx: 1.1 + rnd() * 0.9, hz: 1 + rnd() * 0.6, h: 2.1 + rnd() * 0.8 };
      huts.push({ x: p[0], y: top, z: p[1], rot: -e, sx: hut.hx * 2, sy: hut.h, sz: hut.hz * 2, color: pick(HUTS) });
      solids.stand(rect(p[0], p[1], hut.hx, hut.hz, e), top + hut.h);
    }
    for (let k = 0; k < 2; k++) if (rnd() < 0.4) {
      const p = spot(lot.upper, 0.9, rnd);
      if (p) tanks.push({ x: p[0], y: top, z: p[1], sx: 0.7 + rnd() * 0.3, sy: 1.1 + rnd() * 0.6, sz: 0.7 + rnd() * 0.3, color: pick(['#8fa9ac', '#a9aaa2', '#7f9a8d']) });
    }
    for (let k = 0, n = 2 + Math.floor(rnd() * 4); k < n; k++) {
      const p = spot(lot.upper, 0.3, rnd);
      if (p) aerials.push({ x: p[0], y: top, z: p[1], rot: rnd() * 0.6, sy: 0.8 + rnd() * 0.5 });
    }
  });

  // Cage balconies wherever an upper wall has open air in front of it.
  plan.lots.forEach((lot, i) => {
    const { base, top } = levels[i];
    if (top <= base + OVERHANG) return;
    const poly = area(lot.upper) > 0 ? lot.upper : [...lot.upper].reverse();
    poly.forEach((a, k) => {
      const b = poly[(k + 1) % poly.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      const n = Math.floor(l / 2.3);
      for (let s = 0; s < n; s++) {
        const t = (s + 0.5) / n, x = a[0] + dx * t, z = a[1] + dz * t, nx = dz / l, nz = -dx / l;
        const color = pick(CAGES);
        for (let f = 2; f < lot.floors; f++) {
          const y = base + f * FLOOR;
          if (rnd() > 0.55 || solids.top(x + nx * 1.5, z + nz * 1.5) > y || solids.top(x + nx * 4, z + nz * 4) > y) continue;
          cages.push({ x: x + nx * 0.35, y: y + 0.15, z: z + nz * 0.35, rot: -Math.atan2(dz, dx), sx: 1.5 + rnd() * 0.5, color: rnd() < 0.6 ? color : pick(CAGES) });
        }
      }
    });
  });

  const solid = paint(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const hut = merge([[boxAt(1, 1, 1, 0, 0.5, 0), '#ffffff'], [boxAt(1.12, 0.08, 1.12, 0, 1, 0), '#b9b3a6']]);
  const cage = merge([[boxAt(1, 0.85, 0.75, 0, 0.42, 0), '#ffffff'], [boxAt(0.94, 1, 0.66, 0, 1.35, 0), '#9a9f98'], [boxAt(1.05, 0.07, 0.85, 0, 1.9, 0), '#d8d4c8']]);
  const tank = merge([[new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0), '#ffffff']]);
  const pole = '#5b5f5e';
  const aerial = merge([[boxAt(0.05, 3.2, 0.05, 0, 1.6, 0), pole], [boxAt(0.04, 0.04, 1.5, 0, 3.1, 0), pole],
    ...[-0.6, -0.2, 0.2, 0.6].map((z) => [boxAt(0.9 - Math.abs(z) * 0.4, 0.04, 0.04, 0, 3.1, z), pole])]);
  group.add(prisms.mesh(facade), instances(hut, solid, huts), instances(tank, solid, tanks), instances(aerial, solid, aerials, false), instances(cage, solid, cages, false));
  group.userData.counts = { buildings: plan.lots.length, cages: cages.length, huts: huts.length, aerials: aerials.length };
  return group;
}

// Single-storey hall with a pitched tiled roof (yamen, temple).
function addHall(prisms, poly, base, top) {
  const wall = new THREE.Color('#a39a86'), tile = new THREE.Color('#8b9a8c');
  prisms.walls(poly, base - 1, top, base, wall, -1);
  if (poly.length !== 4) return prisms.cap(poly, top, tile);
  const at = (p, y) => new THREE.Vector3(p[0], y, p[1]);
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const [a, b, c, d] = len(poly[0], poly[1]) > len(poly[1], poly[2]) ? poly : [poly[1], poly[2], poly[3], poly[0]];
  const r0 = at(centroid([a, d]), top + 1.8), r1 = at(centroid([b, c]), top + 1.8);
  const [A, B, C, D] = [a, b, c, d].map((p) => at(p, top));
  prisms.tri(A, B, r1, tile); prisms.tri(A, r1, r0, tile);
  prisms.tri(D, C, r1, tile); prisms.tri(D, r1, r0, tile);
  prisms.cap(poly, top, wall);
  prisms.tri(A, D, r0, wall); prisms.tri(B, C, r1, wall);
}

function longestEdge(poly) {
  let best = 0, angle = 0;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > best) { best = l; angle = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  });
  return angle;
}

// Random point at least `margin` from the polygon's edges.
function spot(poly, margin, rnd) {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  for (let i = 0; i < 25; i++) {
    const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
    let inside = false, near = Infinity;
    for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
      const [xa, za] = poly[a], [xb, zb] = poly[b], dx = xb - xa, dz = zb - za;
      if (za > z !== zb > z && x < xa + ((z - za) / dz) * dx) inside = !inside;
      const t = Math.min(1, Math.max(0, ((x - xa) * dx + (z - za) * dz) / (dx * dx + dz * dz || 1)));
      near = Math.min(near, Math.hypot(x - xa - t * dx, z - za - t * dz));
    }
    if (inside && near > margin) return [x, z];
  }
  return null;
}
