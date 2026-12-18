import * as THREE from '../vendor/three.module.js';

const RADIUS = 0.28; // half the wingspan
const CRUISE = 14, FAST = 28, SLOW = 6;
const EDGE = 480, CEILING = 170; // how far the plane may roam

// Places to jump to with the number keys.
export const VIEWS = {
  park: { x: -10, y: 24, z: 185, yaw: 0, pitch: 0 },
  yamen: { x: 9, y: 20, z: 35, yaw: 0.2, pitch: -0.2 },
  rooftops: { x: -125, y: 47, z: 30, yaw: 1.6, pitch: 0 },
  'lo-yan-street': { x: 18.86, y: 2.4, z: 74, yaw: 0, pitch: 0 },
  'tung-tau-tsuen-road': { x: -105, y: 14, z: -73, yaw: 1.35, pitch: 0 },
};

const PROBES = []; // unit directions: 6 axes, 12 edges, 8 corners
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
  const l = Math.hypot(x, y, z);
  if (l) PROBES.push([x / l, y / l, z / l]);
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Forgiving glider: it never stalls and never ends up inside a wall.
// yaw 0 faces -z; positive yaw turns right.
export class Flight {
  constructor(solids) {
    this.solids = solids;
    this.place({ x: 0, y: 30, z: 150, yaw: 0, pitch: 0 });
  }

  place({ x, y, z, yaw, pitch }) {
    Object.assign(this, { x, y, z, yaw, pitch, roll: 0, speed: SLOW, turn: 0, hit: 0, time: 0 });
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

    // steering
    this.turn += (input.turn - this.turn) * (1 - Math.exp(-dt * 6));
    this.yaw += this.turn * (1.3 + 6 / this.speed) * dt;
    if (toLeft < 3 && toRight < 3) this.yaw += clamp(toRight - toLeft, -1, 1) * 0.8 * dt; // settle mid-alley
    let climb = input.climb * 0.85;
    if (below < 0.8) climb = Math.max(climb, 0.15);
    if (this.y > CEILING) climb = Math.min(climb, -0.2);
    this.pitch += (climb - this.pitch) * (1 - Math.exp(-dt * 3.5));
    this.roll += (this.turn * 0.9 - this.roll) * (1 - Math.exp(-dt * 5));
    if (Math.hypot(this.x, this.z) > EDGE) {
      const home = Math.atan2(-this.x, this.z) - this.yaw;
      this.yaw += clamp(Math.atan2(Math.sin(home), Math.cos(home)), -1, 1) * 2.5 * dt;
    }

    // movement, in steps short enough that a wall cannot be skipped
    const n = Math.ceil((this.speed * dt) / 0.15);
    for (let i = 0; i < n; i++) {
      const d = this.dir, s = (this.speed * dt) / n;
      const x = this.x + d[0] * s, y = this.y + d[1] * s, z = this.z + d[2] * s;
      if (this.free(x, y, z)) Object.assign(this, { x, y, z });
      else { this.#bounce(x, y, z, d); break; }
    }
  }

  #bounce(x, y, z, d) {
    let nx = 0, ny = 0, nz = 0;
    for (const [a, b, c] of PROBES) if (this.solids.at(x + a * 0.5, y + b * 0.5, z + c * 0.5)) { nx -= a; ny -= b; nz -= c; }
    let l = Math.hypot(nx, ny, nz);
    if (l < 1e-6) { [nx, ny, nz] = d.map((v) => -v); l = 1; }
    nx /= l; ny /= l; nz /= l;
    const into = Math.min(0, d[0] * nx + d[1] * ny + d[2] * nz) * 1.35;
    const r = [d[0] - into * nx, d[1] - into * ny, d[2] - into * nz];
    const m = Math.hypot(...r) || 1;
    this.pitch = clamp(Math.asin(clamp(r[1] / m, -1, 1)), -0.8, 0.8);
    if (Math.hypot(r[0], r[2]) > 1e-3) this.yaw = Math.atan2(r[0], -r[2]);
    this.speed = Math.max(3, this.speed * 0.7);
    this.hit = 1;
    const p = [this.x + nx * 0.12, this.y + ny * 0.12, this.z + nz * 0.12];
    if (this.free(...p)) [this.x, this.y, this.z] = p;
  }
}

// A classic folded dart, nose towards -z. Each half is a wing panel, a turned-up tip and a keel.
export function createPlaneMesh() {
  const position = [], color = [];
  const tri = (a, b, c, tint) => {
    const t = new THREE.Color(tint);
    position.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) color.push(t.r, t.g, t.b);
  };
  for (const s of [-1, 1]) {
    const nose = [0, 0, -0.5], root = [0.02 * s, 0.02, 0.3], fold = [0.22 * s, 0.06, 0.34], tip = [0.29 * s, 0.17, 0.36];
    tri(nose, root, fold, s < 0 ? '#fffaf0' : '#f1ead9');
    tri(nose, fold, tip, s < 0 ? '#e6dfcd' : '#fffaf0');
    tri(nose, root, [0, -0.13, 0.24], '#c9c0ab');
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#3a372f', side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.order = 'YXZ';
  return mesh;
}

export function poseMesh(mesh, f) {
  const flutter = 0.03 + f.hit * 0.25;
  mesh.position.set(f.x, f.y + Math.sin(f.time * 2.1) * 0.02, f.z);
  mesh.rotation.set(f.pitch + Math.sin(f.time * 3.1) * flutter * 0.6, -f.yaw, -f.roll + Math.sin(f.time * 4.3) * flutter);
}
