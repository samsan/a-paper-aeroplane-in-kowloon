// Ground shape and solid geometry. Pure logic, no three.js, so it can be tested outside a browser.
// World frame: metres, +x = plan right (about ENE), +z = plan down (about SSE), y up.

export const FLOOR = 2.8; // storey height
export const OVERHANG = 2 * FLOOR; // upper floors lean over the alleys from here up

// East/north metres from the South Gate -> world. The city's long axis bears about 60 degrees.
export const fromEN = (e, n) => [e * 0.866 + n * 0.5 + 17.7, e * 0.5 - n * 0.866 + 69.7];
export const geo = (lat, lon) => fromEN((lon - 114.19082) * 102972, (lat - 22.33182) * 110740);

export function groundY(x, z) {
  const slope = 6 * Math.min(1, Math.max(0, (75 - z) / 150)); // uphill to the north (amount estimated)
  const hill = 42 * Math.exp(-(((x + 70) / 95) ** 2) - ((z + 215) / 60) ** 2);
  return slope + hill;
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

const X0 = -118, Z0 = -80, CELL = 0.25, NX = 952, NZ = 640;

export class Solids {
  constructor() {
    const n = NX * NZ;
    this.full = new Float32Array(n).fill(-1e3); // solid from the ground up to here
    this.ceil = new Float32Array(n).fill(1e3); // overhang: solid from ceil to roof
    this.roof = new Float32Array(n).fill(-1e3);
    this.boxes = [];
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

  // Building outside the city grid: rotated rectangle standing on the ground.
  box(cx, cz, hx, hz, rot, top) {
    this.boxes.push({ cx, cz, hx, hz, c: Math.cos(rot), s: Math.sin(rot), r: Math.hypot(hx, hz), top });
  }

  #cell(x, z) {
    const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL);
    return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i;
  }

  #boxTop(x, z) {
    let top = -1e3;
    for (const b of this.boxes) {
      const dx = x - b.cx, dz = z - b.cz;
      if (b.top <= top || Math.abs(dx) > b.r || Math.abs(dz) > b.r) continue;
      if (Math.abs(dx * b.c + dz * b.s) < b.hx && Math.abs(-dx * b.s + dz * b.c) < b.hz) top = b.top;
    }
    return top;
  }

  at(x, y, z) {
    if (y < groundY(x, z)) return true;
    const c = this.#cell(x, z);
    if (c >= 0 && (y < this.full[c] || (y > this.ceil[c] && y < this.roof[c]))) return true;
    return y < this.#boxTop(x, z);
  }

  // Highest solid surface at a point.
  top(x, z) {
    const c = this.#cell(x, z);
    const city = c >= 0 ? Math.max(this.full[c], this.roof[c]) : -1e3;
    return Math.max(groundY(x, z), city, this.#boxTop(x, z));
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
