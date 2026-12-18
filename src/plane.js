import * as THREE from '../vendor/three.module.js';
import { lit } from './materials.js';

const RADIUS = 0.2; // room kept free around the plane, which is 10 cm from its axis to a wing tip
const CRUISE = 14, FAST = 28, SLOW = 6;
const EDGE = 430, CEILING = 170; // how far the plane may roam

// Places to jump to with the number keys.
export const VIEWS = {
  park: { x: -70, y: 34, z: 165, yaw: 0.35, pitch: -0.05 },
  yamen: { x: 11, y: 31, z: 35, yaw: 0.2, pitch: -0.25 },
  rooftops: { x: -150, y: 56, z: 34, yaw: 1.6, pitch: -0.05 },
  'lo-yan-street': { x: 23.4, y: 11.2, z: 55.2, yaw: 0.2, pitch: 0 },
  'tung-tau-tsuen-road': { x: -101, y: 28.5, z: -67, yaw: 1.72, pitch: 0 },
};

const PROBES = []; // unit directions: 6 axes, 12 edges, 8 corners
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
  const l = Math.hypot(x, y, z);
  if (l) PROBES.push([x / l, y / l, z / l]);
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };

// Forgiving glider: it never stalls and never ends up inside a wall. Walls turn it, gently: it slides along them while
// the steering, the same the player uses, brings it round to a free direction.
// yaw 0 faces -z; positive yaw turns right.
export class Flight {
  constructor(solids) {
    this.solids = solids;
    this.place({ x: 0, y: 30, z: 150, yaw: 0, pitch: 0 });
  }

  place({ x, y, z, yaw, pitch }) {
    Object.assign(this, { x, y, z, yaw, pitch, roll: 0, speed: SLOW, turn: 0, hit: 0, time: 0, guide: 0, grip: 0, way: 0, rise: 0, worn: 0 });
  }

  get dir() {
    const c = Math.cos(this.pitch);
    return [Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c];
  }

  free(x, y, z) {
    if (this.solids.at(x, y, z)) return false;
    return PROBES.every(([a, b, c]) => !this.solids.at(x + a * RADIUS, y + b * RADIUS, z + c * RADIUS));
  }

  // input: turn, climb, throttle, each -1..1
  step(dt, input) {
    const { solids } = this;
    this.time += dt;
    this.hit = Math.max(0, this.hit - dt * 2);
    const ray = (d, max) => solids.ray(this.x, this.y, this.z, d[0], d[1], d[2], max, 0.25);
    const right = [Math.cos(this.yaw), 0, Math.sin(this.yaw)];
    const toRight = ray(right, 5), toLeft = ray(right.map((v) => -v), 5);
    const ahead = ray(this.dir, 25), below = ray([0, -1, 0], 2);
    const side = Math.min(toLeft, toRight);

    // speed: slow down by itself near walls
    let target = input.throttle > 0 ? FAST : input.throttle < 0 ? SLOW : CRUISE;
    if (side < 5) target = Math.min(target, (input.throttle > 0 ? 8 : 5) + (side / 5) * 8);
    target = Math.min(target, Math.max(3.5, ahead * 0.9));
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * (target < this.speed ? 3.5 : 1.2)));
    this.speed = clamp(this.speed - Math.sin(this.pitch) * 4 * dt, 3, FAST + 4);

    // steering; for a moment after touching something, the way out of it counts more than the player's hand
    if (ahead < this.speed * 0.4) this.#avoid(input.turn, toLeft, toRight, this.#normal(ahead), 1 - ahead / (this.speed * 0.4));
    if (Math.hypot(this.x, this.z) > EDGE) Object.assign(this, { way: Math.atan2(-this.x, this.z), guide: 0.55, grip: 1 });
    const held = this.grip * Math.min(1, this.guide * 2.5);
    this.guide = Math.max(0, this.guide - dt); if (!this.guide) this.grip = 0;
    this.worn = clamp(this.worn + (this.grip > 0.5 ? dt : -dt * 0.5), 0, 3);
    const turn = input.turn * (1 - held) + clamp(wrap(this.way - this.yaw) * 2.2, -1, 1) * held;
    this.turn += (turn - this.turn) * (1 - Math.exp(-dt * 6));
    this.yaw += this.turn * (1.3 + 6 / this.speed) * dt;
    if (toLeft < 3 && toRight < 3) this.yaw += clamp(toRight - toLeft, -1, 1) * 0.8 * dt; // settle mid-alley
    let climb = input.climb * 0.85 * (1 - held) + this.rise * held;
    if (below < 0.8) climb = Math.max(climb, 0.15);
    if (this.y > CEILING) climb = Math.min(climb, -0.2);
    this.pitch += clamp((climb - this.pitch) * (1 - Math.exp(-dt * 3.5)), -2 * dt, 2 * dt);
    this.roll += (this.turn * 0.9 - this.roll) * (1 - Math.exp(-dt * 5));
    // movement, in steps short enough that a wall cannot be skipped
    const n = Math.ceil((this.speed * dt) / 0.15);
    for (let i = 0; i < n; i++) {
      const d = this.dir, s = (this.speed * dt) / n;
      const x = this.x + d[0] * s, y = this.y + d[1] * s, z = this.z + d[2] * s;
      if (this.free(x, y, z)) Object.assign(this, { x, y, z });
      else if (!this.#slide(d, s, input.turn, toLeft, toRight)) break;
    }
  }

  // Direction away from whatever is near, here or a little ahead: every solid probe pushes, the closer the more.
  #normal(ahead = 0) {
    const d = this.dir, x = this.x + d[0] * ahead, y = this.y + d[1] * ahead, z = this.z + d[2] * ahead;
    let nx = 0, ny = 0, nz = 0;
    for (const r of [RADIUS + 0.06, 0.45, 0.8]) for (const [a, b, c] of PROBES) if (this.solids.at(x + a * r, y + b * r, z + c * r)) { nx -= a / r; ny -= b / r; nz -= c / r; }
    const l = Math.hypot(nx, ny, nz);
    return l < 1e-6 ? d.map((v) => -v) : [nx / l, ny / l, nz / l];
  }

  // Sets the direction to steer to: along the wall and a little away from it, over it when it is low. Nearly head on,
  // the side that the player holds, or the freer one, and then no change of mind. The more head on, the firmer.
  #avoid(hand, toLeft, toRight, n, urgency = 1) {
    const { solids } = this, d = this.dir, grip = clamp((-d[0] * n[0] - d[1] * n[1] - d[2] * n[2] - 0.2) * 1.7, 0, 1) * urgency, flat = Math.hypot(n[0], n[2]);
    if (grip <= 0) return;
    this.rise = clamp(Math.abs(n[1]) > 0.35 ? n[1] * 0.3 : this.pitch * 0.5, -0.3, 0.3);
    const over = flat > 0.35 ? solids.top(this.x - n[0] / flat * 0.8, this.z - n[2] / flat * 0.8) - this.y : 0;
    const sky = solids.ray(this.x, this.y, this.z, 0, 1, 0, 6, 0.25) >= Math.min(6, over + 0.5);
    if (sky && over > 0 && over < 3 + this.worn * 4) this.rise = 0.85; // low wall, or a pocket it has been turning in for a while
    if (flat > 0.35) {
      const ax = n[2] / flat, az = -n[0] / flat, right = [ax * 0.98 + n[0] / flat * 0.2, az * 0.98 + n[2] / flat * 0.2], left = [-ax * 0.98 + n[0] / flat * 0.2, -az * 0.98 + n[2] / flat * 0.2];
      const now = this.guide > 0 ? this.way : this.yaw, along = Math.sin(now) * ax - Math.cos(now) * az; // a: to the right for somebody facing the wall
      const [x, z] = (Math.abs(along) > 0.25 ? along > 0 : Math.abs(hand) > 0.3 ? hand > 0 : toRight >= toLeft) ? right : left;
      this.way = this.#gap(hand) ?? Math.atan2(x, -z);
    } else this.way = this.yaw;
    this.grip = Math.max(this.grip, grip); this.guide = 0.45;
  }

  // Direction to an opening ahead that the plane has only just missed, as at the narrow corners of the alleys: it
  // lines up with it instead of turning back. Undefined when there is none.
  #gap(hand) {
    const { solids, x, y, z } = this;
    for (const o of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, 0.6, -0.6]) for (const a of [0, 0.2, -0.2, 0.45, -0.45]) {
      if (hand * (o + a) < -0.3) continue; // the player is steering the other way
      const s = Math.sin(this.yaw + a), c = -Math.cos(this.yaw + a), at = (w) => [x - c * w, y, z + s * w];
      if (solids.at(...at(o))) continue;
      if ([-RADIUS, 0, RADIUS].every((w) => solids.ray(...at(o + w), s, 0, c, 2.5, 0.12) >= 2.5)) return this.yaw + a + Math.atan2(o, 0.7);
    }
  }

  // One step blocked by something: go on with the part of it that runs along the surface. False when wedged.
  #slide(d, s, hand, toLeft, toRight) {
    const n = this.#normal(), into = Math.min(0, d[0] * n[0] + d[1] * n[1] + d[2] * n[2]), t = d.map((v, i) => v - into * n[i]);
    this.#avoid(hand, toLeft, toRight, n);
    this.hit = Math.max(this.hit, Math.min(1, -into * this.speed / 8));
    this.speed = Math.max(3, this.speed * (1 + into * 0.12));
    const go = (v, k) => { const p = [this.x + v[0] * k, this.y + v[1] * k, this.z + v[2] * k]; if (!this.free(...p)) return false; [this.x, this.y, this.z] = p; return true; };
    if (go(t.map((v, i) => v + n[i] * 0.15), s) || go([t[0], 0, t[2]], s) || go(n, 0.02)) return true;
    const out = PROBES.toSorted((a, b) => b[0] * n[0] + b[1] * n[1] + b[2] * n[2] - a[0] * n[0] - a[1] * n[1] - a[2] * n[2]);
    for (const k of [0.04, 0.12, 0.3]) for (const v of out) if (go(v, k)) return false;
    return false;
  }
}

// The camera hangs behind the plane at a distance that never changes. It stays on the path just flown, which is
// free by definition: so there is no wall to squeeze it against the plane.
export const DISTANCE = 1.25;
const LIFT = 0.24;
export class Chase {
  constructor(solids) { this.solids = solids; }

  reset(f) {
    const d = f.dir; this.trail = []; // as if it had come straight from behind
    for (let k = 40; k >= 0; k--) this.trail.push([f.x - d[0] * k * 0.05, f.y - d[1] * k * 0.05, f.z - d[2] * k * 0.05]);
    this.back = d.map((v) => -v); this.ahead = d; this.lift = LIFT;
    this.update(0, f);
  }

  #behind(f) { // direction to the last point of the path that is DISTANCE away
    const { trail } = this; let k = trail.length - 1;
    while (k > 0 && Math.hypot(trail[k][0] - f.x, trail[k][1] - f.y, trail[k][2] - f.z) < DISTANCE) k--;
    const [x, y, z] = trail[k];
    if (k > 40) trail.splice(0, k - 20);
    return unit([x - f.x, y - f.y, z - f.z]);
  }

  #spot(f, v, lift) { const u = unit([v[0], v[1] + lift, v[2]]); return [f.x + u[0] * DISTANCE, f.y + u[1] * DISTANCE, f.z + u[2] * DISTANCE, u]; }

  // is the camera's place free, and the plane visible from there?
  #clear(f, p) { return this.solids.ray(f.x, f.y, f.z, ...p[3], DISTANCE + 0.14, 0.07) > DISTANCE + 0.1; }

  update(dt, f) {
    const last = this.trail.at(-1);
    if (Math.hypot(f.x - last[0], f.y - last[1], f.z - last[2]) > 0.05) this.trail.push([f.x, f.y, f.z]);
    const path = this.#behind(f), gap = Math.acos(clamp(this.back[0] * path[0] + this.back[1] * path[1] + this.back[2] * path[2], -1, 1));
    const k = Math.min(1 - Math.exp(-dt * 7), gap > 0.01 ? 2.6 * dt / gap : 1); // never swings round faster than this
    this.back = unit(this.back.map((v, i) => v + (path[i] - v) * k));
    this.ahead = unit(this.ahead.map((v, i) => v + (f.dir[i] - v) * (1 - Math.exp(-dt * 5))));
    // under pipes and awnings it comes down behind the plane; beside a wall it goes back to the path
    const room = this.#clear(f, this.#spot(f, this.back, LIFT)) ? LIFT : 0.04;
    this.lift += (room - this.lift) * (1 - Math.exp(-dt * (room < this.lift ? 10 : 2)));
    let p = this.#spot(f, this.back, this.lift);
    for (const [m, l] of [[0, 0.5], [0, 0], [0.35, 0.5], [0.35, 0], [0.7, 0.5], [0.7, 0], [1, 0.5], [1, 0]]) {
      if (this.#clear(f, p)) break;
      p = this.#spot(f, unit(this.back.map((v, i) => v + (path[i] - v) * m)), this.lift * l);
    }
    if (!this.#clear(f, p)) { // wedged in a nook, which is rare: a little closer, or else from whatever free direction is nearest
      const room = (v) => this.solids.ray(f.x, f.y, f.z, ...v, DISTANCE + 0.14, 0.07) - 0.1, b = this.back, r = room(p[3]);
      if (r > DISTANCE * 0.6) p = [f.x + p[3][0] * r, f.y + p[3][1] * r, f.z + p[3][2] * r, p[3]];
      else {
        const free = PROBES.toSorted((u, v) => v[0] * b[0] + v[1] * b[1] + v[2] * b[2] - u[0] * b[0] - u[1] * b[1] - u[2] * b[2]).map((v) => this.#spot(f, v, 0)).find((q) => this.#clear(f, q));
        if (free) { p = free; this.back = p[3]; } else p = [f.x + p[3][0] * r, f.y + p[3][1] * r, f.z + p[3][2] * r, p[3]];
      }
    }
    for (let i = 0; i < 12 && this.solids.at(p[0], p[1], p[2]); i++) p = [...[f.x, f.y, f.z].map((v, j) => p[j] + (v - p[j]) * .08), p[3]]; // grazing a corner
    this.position = p.slice(0, 3);
    // mostly past the plane, a little into the bend; the picture never turns faster than 4 radians a second
    const bend = 0.3 * Math.max(0, -this.back[0] * this.ahead[0] - this.back[1] * this.ahead[1] - this.back[2] * this.ahead[2]);
    const want = unit(this.back.map((v, i) => -v * (1 - bend) + this.ahead[i] * bend)), old = this.view ?? want;
    const turn = Math.acos(clamp(old[0] * want[0] + old[1] * want[1] + old[2] * want[2], -1, 1)), m = dt && turn > 4 * dt ? 4 * dt / turn : 1;
    this.view = unit(old.map((v, i) => v + (want[i] - v) * m));
    const to = p[3].map((v) => -v), off = Math.acos(clamp(to[0] * this.view[0] + to[1] * this.view[1] + to[2] * this.view[2], -1, 1));
    if (off > 0.45) this.view = unit(this.view.map((v, i) => v + (to[i] - v) * (1 - 0.45 / off))); // and the plane never leaves it
  }
}

// The classic dart folded from a sheet of A4: 29.7 cm long, 20 cm across the wings, a keel of 5 cm. Nose towards -z.
export function createPlaneMesh(quality) {
  const position = [], color = [];
  const tri = (a, b, c, tint) => {
    const t = new THREE.Color(tint);
    position.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) color.push(t.r, t.g, t.b);
  };
  for (const s of [-1, 1]) {
    const nose = [0, 0, -0.17], root = [0.004 * s, 0.004, 0.127], fold = [0.055 * s, 0.014, 0.127], tip = [0.1 * s, 0.03, 0.127], keel = [0, -0.05, 0.127];
    tri(nose, root, fold, s < 0 ? '#fffaf0' : '#f1ead9');
    tri(nose, fold, tip, s < 0 ? '#e6dfcd' : '#fffaf0');
    tri(nose, root, keel, '#c9c0ab');
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  const material = lit({ defines: { ATTRIBUTES: 'in vec3 color;' }, side: THREE.DoubleSide, varyings: 'vary vec3 vColor;', vertex: 'vColor = color;',
    surface: 's.albedo = vColor * 0.8; s.rough = 0.75; s.thin = 0.35;' }, quality); // white paper lets some light through
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.order = 'YXZ';
  return mesh;
}

export function poseMesh(mesh, f) {
  const flutter = 0.03 + f.hit * 0.12;
  mesh.position.set(f.x, f.y + Math.sin(f.time * 2.1) * 0.008, f.z);
  mesh.rotation.set(f.pitch + Math.sin(f.time * 3.1) * flutter * 0.6, -f.yaw, -f.roll + Math.sin(f.time * 4.3) * flutter);
}
