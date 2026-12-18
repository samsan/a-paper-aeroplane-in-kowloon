// Light shared by every material: baked volume, sun with shadow map, sky, haze.
import * as THREE from '../vendor/three.module.js';
import { GRID, MOODS, SUN, TOP, lampPower } from './light-grid.js';

const v3 = (...a) => new THREE.Vector3(...a), NEAR = 6;
// One set of uniforms, referenced by all materials.
export const U = {
  uVolA: { value: null }, uVolB: { value: null },
  uGridMin: { value: v3(GRID.x, GRID.y, GRID.z) }, uGridSize: { value: v3(GRID.nx, GRID.ny * GRID.dy, GRID.nz) },
  uSun: { value: v3(...SUN) }, uSunColor: { value: v3() }, uSky: { value: null }, uSkyTint: { value: v3() },
  uOpen: { value: v3() }, uGroundGlow: { value: v3() }, // light outside the baked volume: from the sky, from below
  uShadow: { value: null }, uShadowMatrix: { value: new THREE.Matrix4() },
  uPlane: { value: v3() }, // position of the paper plane, for its small shadow
  uHaze: { value: v3() }, uHazeDensity: { value: 0 }, uHazeSun: { value: v3() },
  uNight: { value: 0 }, uTime: { value: 0 },
  // the lamps nearest to the camera, lit directly: the baked volume is too coarse for a tube on a wall
  uLampCount: { value: 0 }, uLampAt: { value: Array.from({ length: NEAR }, () => new THREE.Vector4()) }, uLampAxis: { value: Array.from({ length: NEAR }, () => v3()) }, uLampColor: { value: Array.from({ length: NEAR }, () => v3()) },
  uAlbedo: { value: null }, uRelief: { value: null }, uMetres: { value: [] },
};
const HAZE = { day: { c: [0.36, 0.42, 0.50], d: 0.00021, sun: [1.5, 1.08, 0.66] }, night: { c: [0.0012, 0.0009, 0.0010], d: 0.0007, sun: [0, 0, 0] } };

export const LIGHT_GLSL = /* glsl */ `
  precision highp sampler3D; precision highp sampler2DArray; precision highp sampler2DShadow;
  uniform sampler3D uVolA, uVolB; uniform vec3 uGridMin, uGridSize;
  uniform vec3 uSun, uSunColor, uSkyTint, uOpen, uGroundGlow, uPlane, uHaze, uHazeSun;
  uniform sampler2D uSky; uniform sampler2DShadow uShadow; uniform mat4 uShadowMatrix;
  uniform float uHazeDensity, uNight, uTime;
  const float PI = 3.14159265;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  uniform int uLampCount; uniform vec4 uLampAt[${NEAR}]; uniform vec3 uLampAxis[${NEAR}], uLampColor[${NEAR}]; // at: position, reach; axis: half length of the tube
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

  vec3 skyColor(vec3 d, float lod) {
    float turn = atan(d.z, d.x) - atan(uSun.z, uSun.x);
    vec2 uv = vec2(turn / (2.0 * PI) + 0.5, 0.004 + 0.99 * max(0.0, asin(clamp(d.y, -1.0, 1.0)) / (0.5 * PI)));
    vec3 c = textureLod(uSky, uv, lod).rgb; c *= c; return c * c * 3.0 * uSkyTint;
  }
  // Baked light at a point: mean radiance, main direction, openness to the sky.
  struct Baked { vec3 mean; vec3 dir; float open; };
  Baked baked(vec3 p) {
    vec3 q = (p - uGridMin) / uGridSize, e = min(q, 1.0 - q) * uGridSize;
    float w = clamp(min(min(e.x, e.z), e.y + 2.0) / 4.0, 0.0, 1.0);
    Baked b = Baked(uOpen * 0.5 + uGroundGlow * 0.5, vec3(0.0, 0.5, 0.0), 1.0);
    if (w > 0.0) {
      vec4 a = texture(uVolA, q), d = texture(uVolB, q); a.rgb *= a.rgb; a.rgb *= a.rgb;
      b.mean = mix(b.mean, a.rgb * ${TOP.toFixed(1)}, w); b.dir = mix(b.dir, d.xyz * 2.0 - 1.0, w); b.open = mix(1.0, d.a * d.a, w);
    }
    return b;
  }
  // Irradiance / pi for a normal, from the two values above (Geomerics' reconstruction: never negative).
  vec3 ambient(Baked b, vec3 n) {
    float r = min(0.98, length(b.dir)), q = 0.5 + 0.5 * dot(n, b.dir) / max(r, 1e-4), p = 1.0 + 2.0 * r, a = (1.0 - r) / (1.0 + r);
    return b.mean * (a + (1.0 - a) * (p + 1.0) * pow(max(q, 0.0), p));
  }
  float sunlight(vec3 p, vec3 n) {
    float facing = clamp(dot(n, uSun), 0.0, 1.0); // the more the light grazes a surface, the farther it must be lifted not to shade itself
    vec3 s = (uShadowMatrix * vec4(p + n * (0.06 + 0.28 * sqrt(1.0 - facing * facing)) + uSun * 0.05, 1.0)).xyz;
    if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return 1.0;
    float a = ign(gl_FragCoord.xy) * 6.283, lit = 0.0; vec2 o = vec2(cos(a), sin(a)); const mat2 TURN = mat2(-0.7373655, 0.6754932, -0.6754932, -0.7373655); // by 2.39996
    for (int i = 0; i < SHADOW_TAPS; i++) {
      lit += texture(uShadow, vec3(s.xy + o * sqrt((float(i) + 0.5) / float(SHADOW_TAPS)) * 2.2 / 4096.0, s.z)); o = TURN * o;
    }
    vec3 d = uPlane - p; float along = dot(d, uSun); // the plane's own shadow, a soft dart
    float off = length(d - uSun * along);
    return lit / float(SHADOW_TAPS) * (along > 0.05 ? 1.0 - 0.75 * exp(-off * off / (0.005 + along * 0.003)) * exp(-along * 0.05) : 1.0);
  }
  vec3 haze(vec3 c, vec3 p) {
    vec3 v = p - cameraPosition; float d = length(v); v /= d;
    float h = 70.0, k = abs(v.y) < 1e-3 ? d : h / v.y * (1.0 - exp(-v.y * d / h));
    float t = exp(-uHazeDensity * k * exp(-(cameraPosition.y - 10.0) / h));
    float m = max(0.0, dot(v, uSun));
    return mix(uHaze + uHazeSun * (0.55 * pow(m, 24.0) + 0.16 * pow(m, 4.0)), c, t);
  }
  struct Surface { vec3 albedo; vec3 normal; float rough; float metal; vec3 glow; float ao; float thin; float sun; };
  vec3 shade(Surface s, vec3 p, vec3 face) {
    vec3 v = normalize(cameraPosition - p), n = s.normal; float nv = max(dot(n, v), 0.02);
    Baked b = baked(p + face * 0.6);
    vec3 f0 = mix(vec3(0.04), s.albedo, s.metal), diffuse = s.albedo * (1.0 - s.metal);
    vec3 c = diffuse * ambient(b, n) * s.ao;
    if (s.thin > 0.0) c += diffuse * s.thin * ambient(b, -n) * 0.5;
    float nl = dot(n, uSun), sun = uSunColor.x > 0.0 && s.sun > 0.0 && (nl > 0.0 && dot(face, uSun) > 0.0 || s.thin > 0.0) ? sunlight(p, face) * s.sun : 0.0;
    float a = max(0.003, s.rough * s.rough), a2 = a * a;
    if (sun > 0.0) {
      vec3 h = normalize(uSun + v); float nh = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
      vec3 f = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
      float vis = 0.25 / mix(nv * max(nl, 0.0) * 2.0 + 1e-3, nv + max(nl, 0.0), 0.5 + 0.5 * a);
      c += uSunColor * sun * max(nl, 0.0) * (diffuse / PI * (1.0 - f) + f * a2 / (PI * d * d) * vis);
      if (s.thin > 0.0) c += uSunColor * sun * diffuse / PI * s.thin * (max(-nl, 0.0) * 0.8 + 0.35 * pow(max(dot(-v, uSun), 0.0), 6.0));
    }
    vec3 r = reflect(-v, n);
    for (int i = 0; i < uLampCount; i++) { // tube lamps after Karis: the point of the tube that matters most stands for all of it
      vec3 l = uLampAt[i].xyz - p, x = uLampAxis[i]; float reach = uLampAt[i].w, fall = 1.0 - dot(l, l) / (reach * reach); if (fall <= 0.0) continue;
      float xx = dot(x, x); vec3 e = l - x * clamp(dot(l, x) / max(xx, 1e-4), -1.0, 1.0); float d2 = dot(e, e); vec3 k = e / sqrt(d2), E = uLampColor[i] * fall * fall / (d2 + 0.14);
      E *= clamp(2.4 * b.mean.g / (uLampColor[i].g * 0.25 * fall / max(d2, 1.0)) - 0.25, 0.0, 1.0);  // no light in the volume: something stands in between
      c += diffuse * E * max(dot(n, k), 0.0) * smoothstep(-0.05, 0.1, dot(face, k));
      float rx = dot(r, x), t = clamp((dot(r, l) * rx - dot(l, x)) / max(xx - rx * rx, 1e-4), -1.0, 1.0); vec3 m = l + x * t, h = normalize(normalize(m) + v);
      float nh = max(dot(n, h), 0.0), wide = min(1.0, a + 0.04 / length(m)), d = nh * nh * (a2 - 1.0) + 1.0;
      c += E * max(dot(n, normalize(m)), 0.0) * (f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0)) * min(a2 / (d * d) * a / wide * 0.25 / (nv + 0.1), 140.0) * s.ao;
    }
    // mirror of the sky where it is open, of the surroundings elsewhere
    float up = b.open * smoothstep(-0.15, 0.2, r.y) * 0.9; vec3 env = ambient(b, r); if (up > 0.002) env = mix(env, skyColor(vec3(r.x, abs(r.y), r.z), s.rough * 7.0), up);
    vec3 fr = f0 + (max(vec3(1.0 - s.rough), f0) - f0) * pow(1.0 - nv, 5.0);
    return haze(c + env * fr * s.ao + s.glow, p);
  }
`;

export async function loadLight(renderer) {
  const picture = async (name) => createImageBitmap(await (await fetch(`assets/${name}`)).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const sky = new THREE.Texture(await picture('sky.jpg'));
  sky.flipY = false; sky.wrapS = THREE.RepeatWrapping; sky.generateMipmaps = true;
  sky.minFilter = THREE.LinearMipmapLinearFilter; sky.needsUpdate = true;
  U.uSky.value = sky;

  const n = GRID.nx * GRID.ny * GRID.nz * 4, volumes = {};
  await Promise.all(Object.keys(MOODS).map(async (mood) => {
    const stream = (await fetch(`data/light-${mood}.bin.gz`)).body.pipeThrough(new DecompressionStream('gzip'));
    const all = new Uint8Array(await new Response(stream).arrayBuffer());
    volumes[mood] = [0, 1].map((k) => {
      const t = new THREE.Data3DTexture(all.subarray(k * n, (k + 1) * n), GRID.nx, GRID.ny, GRID.nz);
      t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
      return t;
    });
  }));
  let mood = 'day';
  const set = (name) => {
    mood = name;
    const M = MOODS[name], H = HAZE[name], night = name === 'night';
    [U.uVolA.value, U.uVolB.value] = volumes[name];
    U.uSunColor.value.set(...M.sun); U.uSkyTint.value.set(...M.sky);
    U.uOpen.value.set(...M.sky).multiplyScalar(1 / Math.PI); U.uGroundGlow.value.set(...M.sky).multiplyScalar(night ? 0.12 : 0.16);
    if (!night) U.uGroundGlow.value.add(v3(0.09, 0.075, 0.05));
    U.uHaze.value.set(...H.c); U.uHazeDensity.value = H.d; U.uHazeSun.value.set(...H.sun); U.uNight.value = night ? 1 : 0;
  };
  set(mood);
  // How bright it is around a point, for the exposure of the camera.
  const level = (x, y, z) => {
    const i = Math.round(x - GRID.x - 0.5), j = Math.round((y - GRID.y) / GRID.dy - 0.5), k = Math.round(z - GRID.z - 0.5), M = MOODS[mood];
    if (i < 0 || j < 0 || k < 0 || i >= GRID.nx || j >= GRID.ny || k >= GRID.nz) return M.sky[1] * 0.3 + M.sun[1] * 0.05;
    const a = volumes[mood][0].image.data, b = volumes[mood][1].image.data, p = ((k * GRID.ny + j) * GRID.nx + i) * 4;
    const open = (b[p + 3] / 255) ** 2;
    return (a[p + 1] / 255) ** 4 * TOP + Math.max(0, open - 0.3) * M.sun[1] * 0.06;
  };
  return { set, level, get mood() { return mood; } };
}

// Chooses the lamps for uLamp*: the nearest ones, fading in and out so that none appears suddenly.
export function nearLamps(lamps) {
  const all = lamps.map((l) => ({ ...l, d: 0, reach: l.kind === 'street' ? 19 : l.kind === 'shop' ? 8 : 6.5 }));
  return (camera, mood) => {
    const p = camera.position, ahead = camera.getWorldDirection(v3()).multiplyScalar(4).add(p);
    for (const l of all) l.d = l.kind === 'street' && !MOODS[mood].street ? 1e9 : Math.hypot(l.x - ahead.x, l.y - ahead.y, l.z - ahead.z) / l.reach;
    all.sort((a, b) => a.d - b.d);
    const last = Math.min(3.2, all[NEAR].d); let n = 0;
    for (const l of all) {
      if (n === NEAR || l.d >= last) break;
      const half = l.kind === 'tube' ? .6 : .06, k = lampPower(l, MOODS[mood]) / Math.PI * Math.min(1, (last - l.d) / .35);
      U.uLampAt.value[n].set(l.x + l.nx * .04, l.y, l.z + l.nz * .04, l.reach); U.uLampAxis.value[n].set(-l.nz * half, 0, l.nx * half); U.uLampColor.value[n].set(l.color[0] * k, l.color[1] * k, l.color[2] * k); n++;
    }
    U.uLampCount.value = n;
  };
}

// The sun does not move and neither does the city: its shadow map is drawn once.
export function drawShadows(renderer, scene) {
  const size = 4096, target = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType), generateMipmaps: false });
  target.depthTexture.compareFunction = THREE.LessEqualCompare;
  target.depthTexture.minFilter = target.depthTexture.magFilter = THREE.LinearFilter;
  const cam = new THREE.OrthographicCamera(-205, 205, 165, -165, 10, 900), centre = v3(0, 10, 25);
  cam.position.copy(centre).addScaledVector(U.uSun.value, 420); cam.lookAt(centre); cam.updateMatrixWorld();
  renderer.setRenderTarget(target); renderer.clear();
  U.uShadow.value = null;
  scene.traverse((o) => { if (o.material?.userData.depth) { o.userData.keep = o.material; o.material = o.material.userData.depth; } else if (o.isMesh) { o.userData.hidden = o.visible; o.visible = false; } });
  renderer.render(scene, cam);
  scene.traverse((o) => { if (o.userData.keep) { o.material = o.userData.keep; delete o.userData.keep; } else if (o.isMesh && 'hidden' in o.userData) { o.visible = o.userData.hidden; delete o.userData.hidden; } });
  renderer.setRenderTarget(null);
  U.uShadow.value = target.depthTexture;
  U.uShadowMatrix.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5 - 0.0006, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
}

export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: U, defines: { SHADOW_TAPS: 1 }, glslVersion: THREE.GLSL3,
    vertexShader: 'out vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `${LIGHT_GLSL} in vec3 vDir; out vec4 outColor;
      void main() {
        vec3 d = normalize(vDir), c = skyColor(d, 0.0); float m = dot(d, uSun), low = exp(-max(d.y, 0.0) * 9.0);
        if (uNight > 0.5) { // clouds lit from below by the city
          float cloud = dot(c, vec3(0.4)) / uSkyTint.y;
          c = vec3(0.0003, 0.0003, 0.0005) + vec3(0.0013, 0.0008, 0.0008) * cloud * (0.22 + low) + uHaze * 1.2 * low;
        } else {
          c = mix(c, vec3(dot(c, vec3(0.2, 0.6, 0.2))), 0.18) * 2.0; c += uSunColor * (smoothstep(0.99994, 0.99997, m) * 60.0 + 0.5 * pow(max(m, 0.0), 900.0));
          c = mix(c, uHaze + uHazeSun * (0.55 * pow(max(m, 0.0), 24.0) + 0.16 * pow(max(m, 0.0), 4.0)), min(0.96, low * 1.05));
        }
        outColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
  sky.frustumCulled = false; sky.renderOrder = 50;
  return sky;
}
