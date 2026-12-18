// deno run --allow-read tools/test_flight.js
import { Solids, addCity, groundY } from '../src/collision.js';
import { Flight, VIEWS } from '../src/plane.js';

const plan = JSON.parse(Deno.readTextFileSync(new URL('../data/plan.json', import.meta.url)));
const solids = new Solids();
addCity(solids, plan);
const flight = new Flight(solids);
const DT = 1 / 60;
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };

function fly(start, seconds, pilot) {
  flight.place(start);
  let inside = 0, bounces = 0, minSpeed = 99;
  for (let t = 0; t < seconds; t += DT) {
    const before = flight.hit;
    flight.step(DT, pilot(t));
    if (flight.hit > before) bounces++;
    if (solids.at(flight.x, flight.y, flight.z)) inside++;
    minSpeed = Math.min(minSpeed, flight.speed);
  }
  return { inside, bounces, minSpeed };
}
// Steers towards each point of a street in turn; returns how many it reached.
function follow(line, height, seconds) {
  let k = 0;
  const pts = line;
  const [a, b] = pts;
  const start = { x: a[0], y: groundY(...a) + height, z: a[1], yaw: Math.atan2(b[0] - a[0], -(b[1] - a[1])), pitch: 0 };
  const r = fly(start, seconds, () => {
    if (k < pts.length && Math.hypot(pts[k][0] - flight.x, pts[k][1] - flight.z) < 2.5) k++;
    const p = pts[Math.min(k, pts.length - 1)];
    const want = Math.atan2(p[0] - flight.x, -(p[1] - flight.z)) - flight.yaw;
    return { turn: Math.max(-1, Math.min(1, Math.atan2(Math.sin(want), Math.cos(want)) * 3)),
      climb: Math.max(-1, Math.min(1, (groundY(flight.x, flight.z) + height - flight.y) * 0.5)), throttle: 0 };
  });
  return { ...r, reached: k, of: pts.length };
}
const idle = () => ({ turn: 0, climb: 0, throttle: 0 });

let r = fly({ x: -10, y: 12, z: 120, yaw: 0, pitch: 0 }, 20, () => ({ turn: 0, climb: 0, throttle: 1 }));
check('full speed into the south face', r.inside === 0 && r.bounces > 0, JSON.stringify(r));

r = fly({ x: 8, y: 25, z: 34, yaw: 0, pitch: 0 }, 20, () => ({ turn: 0.2, climb: -1, throttle: 0 }));
check('dive into the yamen well', r.inside === 0, JSON.stringify(r));

for (const name of Object.keys(plan.streets)) {
  for (const [label, line] of [['north to south', plan.streets[name]], ['south to north', [...plan.streets[name]].reverse()]]) {
    r = follow(line, 2.2, 90);
    check(`${name}, ${label}`, r.inside === 0 && r.reached === r.of, JSON.stringify(r));
  }
}

for (const [name, v] of Object.entries(VIEWS)) check(`viewpoint ${name} is in the open`, flight.free(v.x, v.y, v.z));

let inside = 0, seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < 60; i++) {
  let turn = 0, climb = 0;
  r = fly({ x: rnd() * 200 - 100, y: 60, z: rnd() * 140 - 70, yaw: rnd() * 6.3, pitch: -0.5 }, 30, (t) => {
    if (rnd() < 0.02) { turn = rnd() * 2 - 1; climb = rnd() * 2 - 1.4; }
    return { turn, climb, throttle: Math.sign(rnd() - 0.5) };
  });
  inside += r.inside;
}
check('30 minutes of random flying, frames inside a solid', inside === 0, inside);

r = fly({ x: 0, y: 60, z: 0, yaw: 1, pitch: 0 }, 200, idle);
check('stays within bounds', Math.hypot(flight.x, flight.z) < 560, Math.hypot(flight.x, flight.z).toFixed(0) + ' m from centre');
if (failed) Deno.exit(1);
