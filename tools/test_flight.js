// deno run --allow-read tools/test_flight.js
import { Solids, groundY, inside as inside2d, setTerrain } from '../src/collision.js';
import { createLayout } from '../src/layout.js';
import { dress } from '../src/dress.js';
import { Chase, DISTANCE, Flight, VIEWS } from '../src/plane.js';

const data = (name) => new URL('../data/' + name, import.meta.url);
setTerrain(JSON.parse(Deno.readTextFileSync(data('terrain.json'))), Deno.readFileSync(data('terrain.bin')).buffer);
const read = (name) => JSON.parse(Deno.readTextFileSync(data(name)));
const plan = read('plan.json');
const solids = new Solids();
const { items } = dress(plan, createLayout(plan, read('survey.json'), read('osm.json'), solids), solids);
console.log(Object.entries(items).map(([k, v]) => `${k} ${v.length}`).join(', '));
const flight = new Flight(solids), chase = new Chase(solids);
const DT = 1 / 60;
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };

const worst = { frames: 0, close: 0, jumps: 0, swing: 0, sweep: 0, near: 99, far: 0, blind: 0, lost: 0, stuck: 0 };
function fly(start, seconds, pilot) {
  flight.place(start); chase.reset(flight);
  let inside = 0, bounces = 0, minSpeed = 99, swing = 0, jerk = 0, near = 99, far = 0, blind = 0, sweep = 0, lost = 0, still = 0, stuck = 0;
  for (let t = 0; t < seconds; t += DT) {
    const before = flight.hit, { yaw, pitch, x, y, z } = flight, spin = flight.turn, eye = chase.position, view = chase.view;
    const hand = pilot(t); if (!hand) break; // arrived
    flight.step(DT, hand); chase.update(DT, flight);
    const angle = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), p = chase.position, to = [flight.x - p[0], flight.y - p[1], flight.z - p[2]], d = Math.hypot(...to);
    swing = Math.max(swing, Math.abs(flight.yaw - yaw) / DT, Math.abs(flight.pitch - pitch) / DT); jerk = Math.max(jerk, Math.abs(flight.turn - spin) / DT);
    near = Math.min(near, d); worst.frames++; if (d < DISTANCE - 0.01) worst.close++; if (angle(view, chase.view) / DT > 5) worst.jumps++; far = Math.max(far, d); sweep = Math.max(sweep, angle(view, chase.view) / DT);
    if (solids.at(...p)) blind++;
    const [a, b, c] = chase.view, h = Math.hypot(a, c), deep = to[0] * a + to[1] * b + to[2] * c; // 16:9 picture, 62 degrees high
    if (Math.abs(to[2] * a - to[0] * c) / h > deep * 1.0 || Math.abs((to[1] * h * h - b * (to[0] * a + to[2] * c)) / h) > deep * 0.56) lost++;
    still = Math.hypot(flight.x - x, flight.y - y, flight.z - z) < 0.5 * DT ? still + DT : 0; stuck = Math.max(stuck, still);
    if (flight.hit > before) bounces++;
    if (solids.at(flight.x, flight.y, flight.z)) inside++;
    minSpeed = Math.min(minSpeed, flight.speed);
  }
  worst.swing = Math.max(worst.swing, swing); worst.near = Math.min(worst.near, near); worst.far = Math.max(worst.far, far); worst.blind += blind; worst.lost += lost; worst.sweep = Math.max(worst.sweep, sweep); worst.stuck = Math.max(worst.stuck, stuck);
  return { inside, bounces, minSpeed };
}
// Steers towards each point of a street in turn; returns how many it reached.
function follow(line, height, seconds) {
  let k = 0;
  const pts = []; // a point every metre, so that the pilot follows bends instead of cutting them
  line.forEach((p, i) => { const q = line[i + 1]; if (q) for (let t = 0, l = Math.hypot(q[0] - p[0], q[1] - p[1]); t < l; t++) pts.push([p[0] + (q[0] - p[0]) * t / l, p[1] + (q[1] - p[1]) * t / l]); });
  pts.push(line.at(-1));
  const [a, b] = pts;
  const start = { x: a[0], y: groundY(...a) + height, z: a[1], yaw: Math.atan2(b[0] - a[0], -(b[1] - a[1])), pitch: 0 };
  const r = fly(start, seconds, () => {
    while (k < pts.length && Math.hypot(pts[k][0] - flight.x, pts[k][1] - flight.z) < 2) k++;
    if (k === pts.length) return null;
    const p = pts[k];
    const want = Math.atan2(p[0] - flight.x, -(p[1] - flight.z)) - flight.yaw;
    return { turn: Math.max(-1, Math.min(1, Math.atan2(Math.sin(want), Math.cos(want)) * 3)),
      climb: Math.max(-1, Math.min(1, (groundY(flight.x, flight.z) + height - flight.y) * 0.5)), throttle: 0 };
  });
  return { ...r, reached: k, of: pts.length };
}
const idle = () => ({ turn: 0, climb: 0, throttle: 0 });

let r = fly({ x: -10, y: 20, z: 120, yaw: 0, pitch: 0 }, 20, () => ({ turn: 0, climb: 0, throttle: 1 }));
check('full speed into the south face', r.inside === 0 && r.bounces > 0, JSON.stringify(r));

r = fly({ x: 8, y: 32, z: 34, yaw: 0, pitch: 0 }, 20, () => ({ turn: 0.2, climb: -1, throttle: 0 }));
check('dive into the yamen well', r.inside === 0, JSON.stringify(r));

for (const name of Object.keys(plan.streets)) {
  for (const [label, line] of [['north to south', plan.streets[name]], ['south to north', [...plan.streets[name]].reverse()]]) {
    r = follow(line, 2.2, 90);
    check(`${name}, ${label}`, r.inside === 0 && r.reached === r.of, JSON.stringify(r));
  }
}

// Where the upper storeys overhang an alley, nothing but the low sheets of iron may be in the way at 2 m.
let under = 0, shut = 0;
const boxes = plan.lots.map(({ ground, upper }) => ({ ground, upper, x0: Math.min(...ground.map((p) => p[0])) - 0.3, x1: Math.max(...ground.map((p) => p[0])) + 0.3, z0: Math.min(...ground.map((p) => p[1])) - 0.3, z1: Math.max(...ground.map((p) => p[1])) + 0.3 }));
for (const { upper } of boxes) {
  const xs = upper.map((p) => p[0]), zs = upper.map((p) => p[1]);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.5) for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.5) {
    if (!inside2d(upper, x, z) || !inside2d(plan.envelope, x, z)) continue;
    if (boxes.some((l) => x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1 && [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([a, b]) => inside2d(l.ground, x + a, z + b)))) continue;
    under++; if (solids.at(x, groundY(x, z) + 2, z)) { shut++; if (globalThis.WHERE) console.log('chiuso', x.toFixed(1), z.toFixed(1), solids.column(x, z), groundY(x, z).toFixed(1)); }
  }
}
check('no invisible walls in the alleys', shut / under < 0.01, `${shut} of ${under} points`);

for (const [name, v] of Object.entries(VIEWS)) check(`viewpoint ${name} is in the open`, flight.free(v.x, v.y, v.z));

let inside = 0, seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < 60; i++) {
  let turn = 0, climb = 0;
  r = fly({ x: rnd() * 200 - 100, y: 70, z: rnd() * 140 - 70, yaw: rnd() * 6.3, pitch: -0.5 }, 30, (t) => {
    if (rnd() < 0.02) { turn = rnd() * 2 - 1; climb = rnd() * 2 - 1.4; }
    return { turn, climb, throttle: Math.sign(rnd() - 0.5) };
  });
  inside += r.inside;
}
check('30 minutes of random flying, frames inside a solid', inside === 0, inside);

r = fly({ x: 0, y: 75, z: 0, yaw: 1, pitch: 0 }, 200, idle);
check('stays within bounds', Math.hypot(flight.x, flight.z) < 560, Math.hypot(flight.x, flight.z).toFixed(0) + ' m from centre');
// over all the flights above
check('no sudden change of direction', worst.swing < 4.5, `at most ${worst.swing.toFixed(1)} rad/s`);
check('the camera keeps its distance', worst.close / worst.frames < 0.002 && worst.near > DISTANCE * 0.6 && worst.far < DISTANCE + 0.01, `${worst.near.toFixed(2)} to ${worst.far.toFixed(2)} m, closer than usual in ${worst.close} frames of ${worst.frames}`);
check('the camera turns smoothly', worst.jumps / worst.frames < 1e-4, `jumps: ${worst.jumps} in ${worst.frames} frames`);
check('the camera is never inside a solid', worst.blind === 0, worst.blind);
check('the plane stays in the picture', worst.lost === 0, worst.lost);
check('never stuck', worst.stuck < 1.5, `${worst.stuck.toFixed(1)} s`);
if (failed) Deno.exit(1);
