import * as THREE from '../vendor/three.module.js';
import { FLOOR, fromEN, geo, groundY, random } from './collision.js';
import { Prisms, boxAt, instances, merge, rect } from './geometry.js';
import { HAZE, HUTS, paint } from './style.js';

// Road centre lines, © OpenStreetMap contributors (ODbL).
const ROADS = [
  [14, [[22.33459, 114.19114], [22.33398, 114.19099], [22.33340, 114.19074], [22.33323, 114.19058], [22.33296, 114.19026], [22.33276, 114.19001], [22.33261, 114.18973], [22.33256, 114.18960], [22.33247, 114.18923], [22.33239, 114.18892], [22.33235, 114.18847], [22.33241, 114.18798], [22.33249, 114.18716]]], // Tung Tau Tsuen Road
  [10, [[22.33340, 114.19074], [22.33333, 114.19087], [22.33315, 114.19108], [22.33301, 114.19119], [22.33256, 114.19142], [22.33210, 114.19163], [22.33187, 114.19178], [22.33129, 114.19253]]], // Tung Tsing Road
  [11, [[22.33069, 114.18709], [22.33067, 114.18769], [22.33066, 114.18823], [22.33064, 114.18866], [22.33061, 114.18934], [22.33056, 114.19047], [22.33054, 114.19133], [22.33057, 114.19156], [22.33067, 114.19181], [22.33087, 114.19213], [22.33129, 114.19253], [22.33190, 114.19307], [22.33216, 114.19331]]], // Carpenter Road, Lok Sin Road
].map(([w, pts]) => ({ w, pts: pts.map((p) => geo(...p)) }));

// North-south streets of Kowloon City: metres east of the South Gate (OpenStreetMap).
const CITY_STREETS = [-325, -270, -208, -154, -97, -39, 18, 75, 137];
for (const e of CITY_STREETS) ROADS.push({ w: 9, pts: [fromEN(e, -139), fromEN(e, -520)] });
ROADS.push({ w: 10, pts: [fromEN(-380, -331), fromEN(190, -331)] });

const PARK = [[-240, 66], [-83, 163], [15, 218], [133, 204], [98, 110], [96, 84], [-118, 84], [-128, -58], [-225, -80]];
const PLAZA = { x: 12, z: 128, r: 14 };
const PITCH = { x: 62, z: 112, hx: 26, hz: 15 };
const PATHS = [
  [[-128, -50], [-140, 10], [-124, 70], [-70, 96], [0, 104], [60, 92], [94, 92]],
  [[-70, 96], [-60, 130], [-30, 142], [-10, 122], [12, 128], [40, 150], [20, 175], [60, 190], [100, 176]],
  [[-200, 40], [-160, 60], [-140, 10], [-175, -30]],
  [[-110, 125], [-60, 130], [-40, 165], [10, 200]],
];
const INNER = 600, OUTER = 2600;

export function createSurroundings(plan, solids, facade) {
  const group = new THREE.Group();
  const rnd = random(800), pick = (a) => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
  const prisms = new Prisms();
  const block = (cx, cz, hx, hz, rot, floors, color) => {
    const base = groundY(cx, cz), top = base + floors * FLOOR, poly = rect(cx, cz, hx, hz, rot), c = new THREE.Color(color);
    prisms.walls(poly, base - 3, top + 0.6, base, c, 1 + Math.floor(rnd() * 400));
    prisms.cap(poly, top, c);
    solids.box(cx, cz, hx, hz, rot, top);
  };

  // North: the resettlement slabs along Tung Tau Tsuen Road
  for (const [a, b] of [[[-118, -104], [-55, -88]], [[-50, -87], [15, -87]], [[20, -89], [78, -103]]]) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    block((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(dx, dz) / 2, 5.5, Math.atan2(dz, dx), 8, '#d6cbae');
  }
  // East: Tung Tau Estate
  for (const [x, z] of [[190, -120], [178, -22], [240, -66], [172, 48], [242, 22], [222, 100], [305, -20], [300, -115], [300, 80]]) {
    block(x - 9, z - 4, 17, 6.5, 0.25, 16, '#ebe4d8');
    block(x + 9, z + 9, 17, 6.5, 0.25, 15, '#e6ddcf');
  }
  // South: the low street grid of Kowloon City
  for (let s = 0; s + 1 < CITY_STREETS.length; s++)
    for (const e of [CITY_STREETS[s] + 14, CITY_STREETS[s + 1] - 14])
      for (const [from, to] of [[-152, -322], [-340, -515]])
        for (let n = from; n > to;) {
          const w = between(7, 14);
          const [x, z] = fromEN(e, n - w / 2);
          block(x, z, 9, w / 2 - 0.15, Math.PI / 6, Math.floor(between(4, 9)), pick(['#cfc3aa', '#b9b4a6', '#c4a98f', '#a9b8b0', '#d8d2c2']));
          n -= w;
        }
  // West: a few blocks towards Lok Fu
  for (let i = 0; i < 40; i++) {
    const x = between(-460, -290), z = between(-200, 60);
    if (roadDistance(x, z) > 24) block(x, z, between(8, 18), 7, 0.5, Math.floor(between(6, 13)), pick(['#d8d2c2', '#c9c4b4', '#bfc6bd']));
  }
  group.add(prisms.mesh(facade));

  // Beyond the plane's reach: plain blocks fading into the haze
  const distant = [];
  for (let i = 0; i < 1500; i++) {
    const x = between(-1100, 1100), z = between(-900, 930), d = Math.hypot(x, z);
    if (d < 600 || d > 1150 || (z < -100 && x < 250 && x > -420)) continue;
    distant.push({ x, y: groundY(x, z) - 2, z, rot: -Math.PI / 6, sx: between(14, 40), sy: between(16, 46), sz: between(12, 24), color: pick(['#d8d2c2', '#c9c4b4', '#bfc6bd', '#cbb9a3']) });
  }

  group.add(...createGround(plan), createRidge(1900, 1, '#86aab0'), createRidge(1500, 0.5, '#7fa394'));

  // Trees, huts on the hillside, park pavilions
  const matte = paint(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const open = (x, z) => solids.top(x, z) < groundY(x, z) + 0.1 && roadDistance(x, z) > 2;
  const trees = [], tree = (x, z, s) => trees.push({ x, y: groundY(x, z) - 0.2, z, rot: rnd() * 6.3, sx: s * between(0.9, 1.2), sy: s * between(0.85, 1.3), sz: s * between(0.9, 1.2), color: pick(['#6f9a5a', '#5d8a5c', '#86a75e', '#4f7d62', '#93ab62']) });
  for (let i = 0; i < 900 && trees.length < 230; i++) {
    const x = between(-240, 135), z = between(-80, 218);
    const onPath = PATHS.some((p) => lineDistance(p, x, z) < 4);
    const busy = Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 4 || (Math.abs(x - PITCH.x) < PITCH.hx + 4 && Math.abs(z - PITCH.z) < PITCH.hz + 4);
    if (within(PARK, x, z) && !onPath && !busy && open(x, z)) tree(x, z, between(0.7, 1.5));
  }
  for (let i = 0; i < 330; i++) {
    const x = between(-230, 70), z = between(-295, -118);
    if (open(x, z) && !shotcrete(x, z)) tree(x, z, between(0.9, 1.9));
  }
  for (let i = 0; i < 60; i++) {
    const x = between(125, 320), z = between(-150, 130);
    if (open(x, z)) tree(x, z, between(0.8, 1.4));
  }
  const treeShape = merge([
    [new THREE.CylinderGeometry(0.18, 0.28, 2.4, 5).translate(0, 1.2, 0), '#6b5a45'],
    [new THREE.IcosahedronGeometry(2.1, 1).translate(0, 3.8, 0), '#ffffff'],
    [new THREE.IcosahedronGeometry(1.4, 1).translate(1.2, 3.0, 0.5), '#dfe8d8'],
    [new THREE.IcosahedronGeometry(1.2, 1).translate(-1, 3.2, -0.8), '#e8eedd'],
  ]);
  const huts = [];
  for (let i = 0; i < 130; i++) {
    const x = between(-20, 85), z = between(-215, -122);
    if (open(x, z)) huts.push({ x, y: groundY(x, z) - 1.5, z, rot: between(-0.4, 0.4), sx: between(3, 7), sy: between(3.5, 4.8), sz: between(3, 5), color: pick(HUTS) });
  }
  const pavilions = [[-150, 42], [-132, 60], [-165, 5], [-60, 112], [78, 165]].map(([x, z]) => ({ x, y: groundY(x, z), z, rot: 0.5 }));
  const pavilion = merge([...[[-2, -2], [2, -2], [2, 2], [-2, 2]].map(([x, z]) => [boxAt(0.3, 2.6, 0.3, x, 1.3, z), '#8a8577']),
    [new THREE.ConeGeometry(4, 1.8, 4).rotateY(Math.PI / 4).translate(0, 3.4, 0), '#e8e3d6']]);
  group.add(instances(treeShape, matte, trees), instances(unitBox(), matte, huts), instances(unitBox(), matte, distant, false), instances(pavilion, matte, pavilions));
  return group;
}

const unitBox = () => merge([[boxAt(1, 1, 1, 0, 0.5, 0), '#ffffff']]);
const shotcrete = (x, z) => ((x + 95) / 42) ** 2 + ((z + 160) / 28) ** 2 < 1;

function lineDistance(pts, x, z) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}
const roadDistance = (x, z) => Math.min(...ROADS.map((r) => lineDistance(r.pts, x, z) - r.w / 2));

function within(poly, x, z) {
  let inside = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++)
    if (poly[a][1] > z !== poly[b][1] > z && x < poly[a][0] + ((z - poly[a][1]) / (poly[b][1] - poly[a][1])) * (poly[b][0] - poly[a][0])) inside = !inside;
  return inside;
}

// The ground is painted on a canvas and draped over the terrain.
function paintGround(plan, size, pixels) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = pixels;
  const g = canvas.getContext('2d'), rnd = random(5);
  g.scale(pixels / size, pixels / size);
  g.translate(size / 2, size / 2);
  g.lineJoin = g.lineCap = 'round';
  const fill = (poly, color) => { g.fillStyle = color; g.beginPath(); poly.forEach((p) => g.lineTo(...p)); g.closePath(); g.fill(); };
  const stroke = (pts, w, color) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); pts.forEach((p) => g.lineTo(...p)); g.stroke(); };
  const dabs = (n, x0, x1, z0, z1, colors, ok) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (ok && !ok(x, z)) continue;
      g.globalAlpha = 0.12 + rnd() * 0.15;
      g.fillStyle = colors[Math.floor(rnd() * colors.length)];
      g.beginPath(); g.ellipse(x, z, 4 + rnd() * 12, 2 + rnd() * 4, rnd() * 3, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  };
  const S = size / 2;
  g.fillStyle = '#a9a68f'; g.fillRect(-S, -S, size, size);
  g.fillStyle = '#7f9a63'; g.beginPath(); g.ellipse(-80, -260, 260, 145, 0, 0, 7); g.fill();
  dabs(900, -S, S, -S, S, ['#8f9a78', '#b8b296', '#97a383', '#a39b84']);
  dabs(700, -300, 170, -S, -118, ['#6f8f58', '#8fa868', '#5f8558']);
  g.save(); g.translate(-95, -160); g.fillStyle = '#c9c8bd'; g.beginPath(); g.ellipse(0, 0, 42, 28, 0.2, 0, 7); g.fill(); g.restore();
  fill(PARK, '#9cae6c');
  dabs(1100, -240, 135, -80, 220, ['#b7b37a', '#86a05f', '#c8b583', '#7c9a5c'], (x, z) => within(PARK, x, z));
  for (const p of PATHS) { stroke(p, 5, '#d8caa4'); }
  g.fillStyle = '#d3c6a5'; g.beginPath(); g.arc(PLAZA.x, PLAZA.z, PLAZA.r, 0, 7); g.fill();
  g.fillStyle = '#b9b2a0'; g.beginPath(); g.arc(PLAZA.x, PLAZA.z, PLAZA.r * 0.65, 0, 7); g.fill();
  g.fillStyle = '#6f9482'; g.fillRect(PITCH.x - PITCH.hx, PITCH.z - PITCH.hz, PITCH.hx * 2, PITCH.hz * 2);
  g.strokeStyle = '#e8e6d6'; g.lineWidth = 0.4; g.strokeRect(PITCH.x - PITCH.hx + 2, PITCH.z - PITCH.hz + 2, PITCH.hx * 2 - 4, PITCH.hz * 2 - 4);
  g.beginPath(); g.moveTo(PITCH.x, PITCH.z - PITCH.hz + 2); g.lineTo(PITCH.x, PITCH.z + PITCH.hz - 2); g.stroke();
  for (const r of [24, 17, 10]) { g.strokeStyle = r === 17 ? '#8fa868' : '#cfc3a2'; g.lineWidth = 5; g.beginPath(); g.arc(146, -62, r, 0, 7); g.stroke(); }
  for (const r of ROADS) stroke(r.pts, r.w + 5, '#b9b3a3');
  for (const r of ROADS) stroke(r.pts, r.w, '#74777a');
  stroke([...plan.envelope, plan.envelope[0]], 7, '#a59f90');
  fill(plan.envelope, '#57544d');
  fill(plan.compound, '#b0a68c');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function createGround(plan) {
  const terrain = (size, cells, pixels, height) => {
    const geometry = new THREE.PlaneGeometry(size, size, cells, cells).rotateX(-Math.PI / 2);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, paint(new THREE.MeshLambertMaterial({ map: paintGround(plan, size, pixels) })));
    mesh.receiveShadow = true;
    return mesh;
  };
  const inner = terrain(INNER, 150, 2048, groundY);
  const outer = terrain(OUTER, 130, 1024, (x, z) => {
    if (Math.abs(x) < INNER / 2 - 25 && Math.abs(z) < INNER / 2 - 25) return -10; // hidden under the inner ground
    return z > 950 ? -8 : groundY(x, z) - 0.4;
  });
  // Kowloon Bay and the Kai Tak runway
  const flat = (w, d, color) => new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), paint(new THREE.MeshLambertMaterial({ color })));
  const sea = flat(7000, 7000, '#6fa3a6');
  sea.position.y = -3;
  const a = geo(22.3245, 114.1935), b = geo(22.3045, 114.214);
  const strip = new THREE.Group();
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const land = flat(230, length, '#a3a88c'), runway = flat(60, length, '#7b7e80');
  runway.position.y = 0.4;
  strip.add(land, runway);
  strip.position.set((a[0] + b[0]) / 2, -1.5, (a[1] + b[1]) / 2);
  strip.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
  return [inner, outer, sea, strip];
}

// Hazy silhouette of the Lion Rock range, to the north.
function createRidge(radius, scale, color) {
  const top = new THREE.Color(color), low = new THREE.Color(HAZE), position = [], colors = [], index = [];
  const N = 120;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * 2 - 1, angle = Math.PI / 6 + t * 1.5; // true north is 30 degrees right of plan up
    const peak = Math.exp(-(((t + 0.12) / 0.07) ** 2)) * 130;
    const h = scale * ((1 - t * t) * 260 + peak + 45 * Math.sin(t * 9 + radius) + 18 * Math.sin(t * 31 + radius) + 7 * Math.sin(t * 83));
    const x = Math.sin(angle) * radius, z = -Math.cos(angle) * radius;
    position.push(x, -10, z, x, Math.max(0, h), z);
    colors.push(low.r, low.g, low.b, top.r, top.g, top.b);
    if (i < N) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
}
