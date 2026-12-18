import * as THREE from '../vendor/three.module.js';
import { buildCity } from './city.js';
import { Solids, setTerrain } from './collision.js';
import { dress } from './dress.js';
import { Walls, createFacade } from './facade.js';
import { Plain } from './geometry.js';
import { Scatter } from './kit.js';
import { createLayout } from './layout.js';
import { SUN } from './light-grid.js';
import { U, createSky, drawShadows, loadLight, nearLamps } from './light.js';
import { createPlain, loadMaterials } from './materials.js';
import { Chase, Flight, VIEWS, createPlaneMesh, poseMesh } from './plane.js';
import { createCamera } from './post.js';
import { buildBlocks, buildDistance, buildStreets, createGround, createPonds } from './surroundings.js';
import { Trees } from './trees.js';
import { Veil } from './veil.js';

const params = new URLSearchParams(location.search);
// ?quality=ultra for strong graphics cards. The default is tuned for about 30 frames a second on a 2 GB card.
const quality = params.get('quality') === 'ultra'
  ? { texture: 1024, samples: 4, shadowTaps: 12, airSteps: 24, reach: 2.2, pixelRatio: 2, smallest: 1 }
  : { texture: 1024, samples: 4, shadowTaps: 5, airSteps: 10, reach: 1, pixelRatio: 1, smallest: 0.6 };

const read = async (name) => (await fetch(`data/${name}.json`)).json();
const [plan, survey, osm, terrain, heights] = await Promise.all([read('plan'), read('survey'), read('osm'), read('terrain'), fetch('data/terrain.bin').then((r) => r.arrayBuffer())]);
setTerrain(terrain, heights);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pixelRatio));
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // post.js does the conversion
document.body.append(renderer.domElement);

const picture = async (name) => { const t = await new THREE.TextureLoader().loadAsync(`assets/${name}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const [light, , signs, ficus, jacaranda] = await Promise.all([loadLight(renderer), loadMaterials(renderer, quality.texture), picture('signs'), picture('ficus'), picture('jacaranda')]);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 9000);
scene.matrixWorldAutoUpdate = true;
const lens = createCamera(renderer, quality);
const solids = new Solids(), layout = createLayout(plan, survey, osm, solids), dressing = dress(plan, layout, solids);
const walls = new Walls(), plain = new Plain();
buildCity(plan, layout, dressing, walls, plain);
buildBlocks(layout.blocks, walls, plain);
buildStreets(plan, survey, layout, plain, solids);
buildDistance(walls, plain);
const facade = createFacade(quality), wallMesh = walls.mesh(facade), kit = new Scatter(dressing.items, { signs, ficus }, quality), trees = new Trees(layout.trees, { ficus, jacaranda }, quality);
const planeMesh = createPlaneMesh(quality);
// walls are expensive to shade: lay down their depth first, then shade only what is visible
const hidden = facade.userData.depth.clone(); hidden.uniforms = facade.userData.depth.uniforms; hidden.colorWrite = false;
const first = new THREE.Mesh(wallMesh.geometry, hidden);
first.renderOrder = -2; wallMesh.renderOrder = 10;
scene.add(wallMesh, plain.mesh(createPlain(quality)), kit, trees, createGround(plan, survey, quality), createPonds(survey, quality), createSky());
kit.all(); trees.all();
drawShadows(renderer, scene);
const veil = new Veil(renderer); kit.behind(veil); trees.behind(veil);
scene.add(first, veil, planeMesh);

const chooseLamps = nearLamps(layout.lamps);
let exposure = 0;
const setMood = (name) => { light.set(name); exposure = 0; };
// The eye adapts: exposure follows the light around the camera and ahead of it, slowly.
function adapt(dt) {
  const p = camera.position, d = camera.getWorldDirection(new THREE.Vector3()), clear = solids.ray(p.x, p.y, p.z, d.x, d.y, d.z, 14, 0.5);
  const at = (k) => Math.log(Math.max(1e-5, light.level(p.x + d.x * k * clear, p.y + d.y * k * clear, p.z + d.z * k * clear)));
  let around = Math.exp(at(0) * 0.5 + at(0.4) * 0.3 + at(0.9) * 0.2);
  for (let i = 0; i < U.uLampCount.value; i++) { // lamps in the picture close the iris a little
    const l = U.uLampAt.value[i], x = l.x - p.x, y = l.y - p.y, z = l.z - p.z, r = Math.hypot(x, y, z), facing = (x * d.x + y * d.y + z * d.z) / r;
    if (facing > 0.6 && solids.ray(p.x, p.y, p.z, x / r, y / r, z / r, r - 0.4, 0.3) >= r - 0.4) around += U.uLampColor.value[i].y * 0.35 * (facing - 0.6) / (r * r + 1);
  }
  let bright = 0; // how much of the picture is in full sun, which would burn out when seen from the shade
  if (light.mood === 'day') for (const [a, b] of [[0, 0], [-.5, .1], [.5, .1], [-.2, .28], [.2, .28], [-.45, .46], [.45, .46]]) {
    const v = new THREE.Vector3(a, b, -1).normalize().applyQuaternion(camera.quaternion), r = solids.ray(p.x, p.y, p.z, v.x, v.y, v.z, 60, 0.5) - 0.6;
    if (r < 59 && solids.ray(p.x + v.x * r, p.y + v.y * r, p.z + v.z * r, ...SUN, 80, 0.5) >= 80) bright += 1 / 7;
  }
  let want = light.mood === 'day' ? Math.min(38, 0.5 * around ** -0.88) : Math.min(75, 0.46 * around ** -0.78);
  if (want > 0.9) want *= (0.9 / want) ** Math.min(0.8, bright * 2.4); // 0.9: right for a sunlit wall
  exposure = exposure ? exposure * Math.exp((Math.log(want) - Math.log(exposure)) * (1 - Math.exp(-dt * (want < exposure ? 6 : 1.6)))) : want; // quick to close, slow to open
  lens.final.uniforms.uExposure.value = exposure;
}

// --- input ---
const flight = new Flight(solids), chase = new Chase(solids);
const names = Object.keys(VIEWS);
const keys = new Set();
const pointer = { down: false, x: 0, y: 0 };
let place = names[0], noseCamera = false;

const go = (name) => { place = name; flight.place(VIEWS[name]); chase.reset(flight); exposure = 0; };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(e.code);
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyR') go(place);
  if (e.code === 'KeyC') noseCamera = !noseCamera;
  if (e.code === 'KeyN') setMood(light.mood === 'day' ? 'night' : 'day');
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
function follow(dt) {
  chase.update(dt, flight);
  if (noseCamera) {
    const [dx, dy, dz] = chase.ahead; // eased, so that a touch does not jerk the picture
    camera.position.set(flight.x, flight.y + 0.05, flight.z);
    camera.lookAt(flight.x + dx * 5, flight.y + 0.05 + dy * 5, flight.z + dz * 5);
    camera.rotateZ(-flight.roll * 0.35);
    return;
  }
  const [x, y, z] = chase.position, v = chase.view;
  camera.position.set(x, y, z);
  camera.lookAt(x + v[0], y + v[1], z + v[2]);
}

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  lens.resize(renderer.domElement.width, renderer.domElement.height);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ?view=<place> starts there; ?view=aerial is a still from the camera of the 1989 photograph; ?time=night.
const view = params.get('view');
const still = view === 'aerial';
if (params.get('time') === 'night') setMood('night');
go(names.includes(view) ? view : names[0]);
if (still) {
  const c = survey.camera89, size = () => { camera.fov = 2 * Math.atan(c.size[1] / 2 / c.focal) * 180 / Math.PI; camera.updateProjectionMatrix(); };
  camera.position.set(...c.position); camera.rotation.set(c.pitch, -c.yaw, c.roll, 'YXZ'); size(); addEventListener('resize', size);
}

// Keep about 30 frames a second by changing the resolution of the scene, in steps and not too often.
let slow = 0, fast = 0;
function balance(ms) {
  slow = ms > 36 ? slow + 1 : Math.max(0, slow - 1); fast = ms < 21 ? fast + 1 : 0;
  if (slow > 20 && lens.scale > quality.smallest) { lens.setScale(Math.max(quality.smallest, lens.scale - 0.1)); slow = 0; }
  if (fast > 240 && lens.scale < 1) { lens.setScale(Math.min(1, lens.scale + 0.1)); fast = 0; }
}

document.body.classList.add('ready');
const clock = new THREE.Timer(), frustum = new THREE.Frustum(), joint = new THREE.Matrix4();
renderer.info.autoReset = false;
renderer.setAnimationLoop((now) => {
  clock.update(now);
  const real = clock.getDelta(), dt = Math.min(real, 0.05);
  if (!still && !window.kwc.frozen) {
    flight.step(dt, input());
    poseMesh(planeMesh, flight);
    planeMesh.visible = !noseCamera;
    follow(dt);
  }
  U.uTime.value += dt; U.uPlane.value.set(flight.x, still ? -99 : flight.y, flight.z);
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(joint.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  veil.update(camera, frustum); kit.update(camera); trees.update(camera, frustum);
  adapt(dt); chooseLamps(camera, light.mood);
  renderer.info.reset();
  lens.render(scene, camera);
  if (!window.kwc.frozen) balance(real * 1000);
});

// look(...) puts the camera anywhere, for comparisons with the photographs
const lookFrom = (x, y, z, tx, ty, tz, fov = 62) => { window.kwc.frozen = true; planeMesh.visible = false; camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); exposure = 0; };
window.kwc = { look: lookFrom, flight, chase, lamps: layout.lamps, camera, renderer, scene, solids, light, lens, veil, setMood, quality, frozen: params.has('frozen') };
