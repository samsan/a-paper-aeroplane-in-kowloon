// Ground shape and solid geometry. Pure logic, no three.js, so it can be tested outside a browser.
// World frame: metres, +x = plan right (about ENE), +z = plan down (about SSE), y up.

export const FLOOR = 2.8; // storey height
export const OVERHANG = 2 * FLOOR; // upper floors lean over the alleys from here up

// East/north metres from the South Gate -> world. Fitted together with the camera of the 1989 aerial
// photograph, so that the plan, OpenStreetMap and the terrain model agree to within 3 m.
export const fromEN = (e, n) => [e * 0.88916 + n * 0.45760 + 27.55, e * 0.45760 + n * -0.88916 + 65.83];
export const geo = (lat, lon) => fromEN((lon - 114.19082) * 102972, (lat - 22.33182) * 110740);

// Ground height from the Lands Department terrain model: a 5 m grid around the city, 50 m beyond it.
let near, far;
export function setTerrain(meta, buffer) {
  const all = new Int16Array(buffer), n = meta.near.nx * meta.near.nz;
  near = { ...meta.near, h: all.subarray(0, n) };
  far = { ...meta.far, h: all.subarray(n) };
}
function sample(g, x, z) {
  const u = Math.min(g.nx - 1.001, Math.max(0, (x - g.x) / g.step)), v = Math.min(g.nz - 1.001, Math.max(0, (z - g.z) / g.step));
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * g.nx + i;
  return ((g.h[k] * (1 - a) + g.h[k + 1] * a) * (1 - b) + (g.h[k + g.nx] * (1 - a) + g.h[k + g.nx + 1] * a) * b) / 10;
}
const REACH = 390;
export function groundY(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z));
  if (d >= REACH) return sample(far, x, z);
  const h = sample(near, x, z), t = (d - REACH + 60) / 60;
  return t <= 0 ? h : h * (1 - t) + sample(far, x, z) * t;
}

export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function centroid(poly) {
  let x = 0, z = 0;
  for (const p of poly) { x += p[0]; z += p[1]; }
  return [x / poly.length, z / poly.length];
}

export function inside(poly, x, z) {
  let r = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [xa, za] = poly[a], [xb, zb] = poly[b];
    if (za > z !== zb > z && x < xa + ((z - za) / (zb - za)) * (xb - xa)) r = !r;
  }
  return r;
}

const X0 = -118, Z0 = -80, CELL = 0.25, NX = 952, NZ = 640;

export class Solids {
  constructor() {
    const n = NX * NZ;
    this.full = new Float32Array(n).fill(-1e3); // solid from the ground up to here
    this.ceil = new Float32Array(n).fill(1e3); // overhang: solid from ceil to roof
    this.roof = new Float32Array(n).fill(-1e3);
    this.others = new Map(); // solids outside the city, by 32 m square
    this.maxTop = 0;
  }

  #cells(poly, fn) {
    let lo = Infinity, hi = -Infinity;
    for (const p of poly) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    const j1 = Math.min(NZ - 1, Math.floor((hi - Z0) / CELL));
    for (let j = Math.max(0, Math.floor((lo - Z0) / CELL)); j <= j1; j++) {
      const z = Z0 + (j + 0.5) * CELL, xs = [];
      for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
        const [xa, za] = poly[a], [xb, zb] = poly[b];
        if (za > z !== zb > z) xs.push(xa + ((z - za) / (zb - za)) * (xb - xa));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i1 = Math.min(NX - 1, Math.floor((xs[k + 1] - X0) / CELL - 0.5));
        for (let i = Math.max(0, Math.ceil((xs[k] - X0) / CELL - 0.5)); i <= i1; i++) fn(j * NX + i);
      }
    }
  }

  stand(poly, top) {
    this.#cells(poly, (c) => { this.full[c] = Math.max(this.full[c], top); });
  }

  hang(poly, bottom, top) {
    this.#cells(poly, (c) => {
      this.ceil[c] = Math.min(this.ceil[c], bottom);
      this.roof[c] = Math.max(this.roof[c], top);
    });
  }

  // Anything outside the city grid: a polygon standing on the ground.
  prism(poly, top, bottom = -1e3) {
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
    const o = { poly, top, bottom, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    for (let i = Math.floor(o.x0 / 32); i <= Math.floor(o.x1 / 32); i++)
      for (let j = Math.floor(o.z0 / 32); j <= Math.floor(o.z1 / 32); j++) {
        const k = i * 4096 + j;
        if (!this.others.has(k)) this.others.set(k, []);
        this.others.get(k).push(o);
      }
  }

  #cell(x, z) {
    const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL);
    return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i;
  }

  #other(x, z, y) { // y given: is that point solid? y undefined: the highest top
    let top = -1e3;
    for (const o of this.others.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)) ?? []) {
      if (o.top <= top || x < o.x0 || x > o.x1 || z < o.z0 || z > o.z1 || (y !== undefined && (y > o.top || y < o.bottom))) continue;
      if (inside(o.poly, x, z)) { if (y !== undefined) return true; top = o.top; }
    }
    return y === undefined ? top : false;
  }

  at(x, y, z) {
    if (y < groundY(x, z)) return true;
    const c = this.#cell(x, z);
    if (c >= 0 && (y < this.full[c] || (y > this.ceil[c] && y < this.roof[c]))) return true;
    return this.#other(x, z, y);
  }

  // Highest solid surface at a point.
  top(x, z) {
    const c = this.#cell(x, z);
    const city = c >= 0 ? Math.max(this.full[c], this.roof[c]) : -1e3;
    return Math.max(groundY(x, z), city, this.#other(x, z));
  }

  // Everything above one point: solid up to `full`, and again from `ceil` to `roof`.
  column(x, z) {
    const c = this.#cell(x, z);
    return { full: Math.max(groundY(x, z), c >= 0 ? this.full[c] : -1e3, this.#other(x, z)), ceil: c >= 0 ? this.ceil[c] : 1e3, roof: c >= 0 ? this.roof[c] : -1e3 };
  }

  // Free distance along a direction, up to max.
  ray(x, y, z, dx, dy, dz, max, step) {
    for (let t = step; t < max; t += step) if (this.at(x + dx * t, y + dy * t, z + dz * t)) return t - step;
    return max;
  }
}

// Fills the collision grid with the city itself; returns the base level of each lot.
export function addCity(solids, plan) {
  return plan.lots.map((lot) => {
    const base = groundY(...centroid(lot.ground));
    const top = base + lot.floors * FLOOR;
    solids.stand(lot.ground, top);
    if (top > base + OVERHANG) solids.hang(lot.upper, base + OVERHANG, top);
    return { base, top };
  });
}
