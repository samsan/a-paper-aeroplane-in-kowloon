import * as THREE from '../vendor/three.module.js';
import { Solids } from './collision.js';
import { createCity } from './city.js';
import { Flight, VIEWS, createPlaneMesh, poseMesh } from './plane.js';
import { HAZE, createLights, createSky, paint } from './style.js';
import { createSurroundings } from './surroundings.js';

const plan = await (await fetch('data/plan.json')).json();

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(HAZE, 120, 1600);
const camera = new THREE.PerspectiveCamera(62, 1, 0.12, 5000);

const solids = new Solids();
const facade = paint(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true);
const city = createCity(plan, solids, facade);
const sky = createSky();
const planeMesh = createPlaneMesh();
scene.add(sky, ...createLights(), city, createSurroundings(plan, solids, facade), planeMesh);

// Nothing but the plane moves, so the shadows are drawn once.
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;

// --- input ---
const flight = new Flight(solids);
const names = Object.keys(VIEWS);
const keys = new Set();
const pointer = { down: false, x: 0, y: 0 };
let place = names[0], noseCamera = false;

const go = (name) => { place = name; flight.place(VIEWS[name]); snap = true; };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(e.code);
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyR') go(place);
  if (e.code === 'KeyC') noseCamera = !noseCamera;
  const n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
  if (n) go(names[n[1] - 1]);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); pointer.down = false; });
const aim = (e) => {
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = 1 - (e.clientY / innerHeight) * 2;
};
renderer.domElement.addEventListener('pointerdown', (e) => { pointer.down = true; renderer.domElement.setPointerCapture(e.pointerId); aim(e); });
renderer.domElement.addEventListener('pointermove', aim);
renderer.domElement.addEventListener('pointerup', () => { pointer.down = false; });
renderer.domElement.addEventListener('pointercancel', () => { pointer.down = false; });

const any = (...codes) => (codes.some((c) => keys.has(c)) ? 1 : 0);
function input() {
  let turn = any('KeyD', 'ArrowRight') - any('KeyA', 'ArrowLeft');
  let climb = any('KeyW', 'ArrowUp') - any('KeyS', 'ArrowDown');
  if (pointer.down) {
    turn += pointer.x * 1.6;
    climb += pointer.y * 1.6;
  }
  const limit = (v) => Math.max(-1, Math.min(1, v));
  return { turn: limit(turn), climb: limit(climb), throttle: any('Space') - any('ShiftLeft', 'ShiftRight') };
}

// --- camera ---
const eye = new THREE.Vector3(), look = new THREE.Vector3();
let snap = true;
function follow(dt) {
  const [dx, dy, dz] = flight.dir;
  if (noseCamera) {
    camera.position.set(flight.x + dx * 0.1, flight.y + 0.06, flight.z + dz * 0.1);
    camera.lookAt(flight.x + dx * 5, flight.y + dy * 5, flight.z + dz * 5);
    camera.rotateZ(-flight.roll * 0.35);
    return;
  }
  const back = 1.7 + flight.speed * 0.06, up = 0.85 + flight.speed * 0.012;
  const bx = -dx * back, by = -dy * back + up, bz = -dz * back, length = Math.hypot(bx, by, bz);
  // pull the camera in so it never ends up inside a wall
  const clear = solids.ray(flight.x, flight.y, flight.z, bx / length, by / length, bz / length, length + 0.2, 0.08);
  const k = Math.max(0.1, Math.min(1, (clear - 0.2) / length));
  eye.set(flight.x + bx * k, flight.y + by * k, flight.z + bz * k);
  camera.position.lerp(eye, snap ? 1 : 1 - Math.exp(-dt * 9));
  if (solids.at(camera.position.x, camera.position.y, camera.position.z)) camera.position.copy(eye);
  look.set(flight.x + dx * 4, flight.y + dy * 4, flight.z + dz * 4);
  camera.lookAt(look);
  snap = false;
}

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ?view=<place> starts there; ?view=aerial is a still matching the 1989 aerial photograph.
const view = new URLSearchParams(location.search).get('view');
const still = view === 'aerial';
go(names.includes(view) ? view : names[0]);
if (still) {
  camera.fov = 34;
  camera.updateProjectionMatrix();
  camera.position.set(-215, 190, 215);
  camera.lookAt(8, 8, -4);
}

document.body.classList.add('ready');
const clock = new THREE.Timer();
renderer.setAnimationLoop((now) => {
  clock.update(now);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!still) {
    flight.step(dt, input());
    poseMesh(planeMesh, flight);
    planeMesh.visible = !noseCamera;
    follow(dt);
  }
  sky.position.copy(camera.position);
  renderer.render(scene, camera);
});

window.kwc = { flight, camera, renderer, scene, city, solids };
