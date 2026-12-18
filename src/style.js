import * as THREE from '../vendor/three.module.js';

// Soft, matte, painterly: no outlines, brush-like colour variation, warm sun, teal haze.
export const HAZE = '#c6dcd6';
export const SUN = new THREE.Vector3(-0.8, 0.72, 0.42).normalize(); // late afternoon, WSW

export const WALLS = ['#d9cfb6', '#c9c1ad', '#b3b1a5', '#a8bcab', '#ccb3a0', '#c8ae80', '#e0dccd', '#9fb1b1', '#bdb79f'];
export const CAGES = ['#93aca0', '#a5b6a8', '#b5a188', '#c9bfa3', '#9aa7a6', '#bcc4b8', '#b0988a'];
export const HUTS = ['#b0aa9a', '#9d9f97', '#b08d78', '#9aa99f', '#c6bca2', '#8fa3a6'];

const NOISE = /* glsl */ `
  varying vec3 vWPos;
  float kHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float kNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(kHash(i), kHash(i + vec2(1, 0)), f.x), mix(kHash(i + vec2(0, 1)), kHash(i + vec2(1, 1)), f.x), f.y);
  }
  float kBand(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
`;

const BRUSH = /* glsl */ `
  {
    vec2 q = vec2(dot(vWPos, vec3(0.8, 0.25, 0.55)), dot(vWPos, vec3(-0.45, 0.95, 0.6)));
    float strokes = smoothstep(0.25, 0.75, kNoise(q * vec2(1.3, 0.45)));
    float wash = kNoise(q * 0.11 + 7.0);
    diffuseColor.rgb *= 0.9 + 0.13 * strokes;
    diffuseColor.rgb *= mix(vec3(0.94, 0.99, 1.03), vec3(1.06, 1.0, 0.93), wash);
  }
`;

// aFac = (metres along the wall, metres above the lot's base, seed). The seed is a whole number; -1 means a plain wall.
const FACADE = /* glsl */ `
  float kSide = 1.0 - step(0.5, abs(vObjN.y));
  float kLow = smoothstep(0.0, 16.0, vFac.y);
  if (kSide > 0.5 && vFac.z > 0.0) {
    float seed = floor(vFac.z + 0.5);   // rounded, or interpolation error shows up as speckles
    float bayW = mix(2.1, 3.0, fract(seed * 0.731));
    vec2 cell = vec2(vFac.x / bayW, vFac.y / 2.8);
    vec2 id = floor(cell), f = fract(cell), w = clamp(fwidth(cell), 0.004, 0.5);
    float h1 = kHash(id + seed * 1.91), h2 = kHash(id.yx + seed * 1.37 + 5.0);
    vec3 wall = diffuseColor.rgb;
    vec3 tint = h2 < 0.25 ? vec3(0.22, 0.40, 0.33) : h2 < 0.45 ? vec3(0.50, 0.34, 0.17) : h2 < 0.6 ? vec3(0.62, 0.58, 0.48) : wall;
    float panel = kBand(f.x, 0.08, 0.92, w.x) * kBand(f.y, 0.08, 0.34, w.y);
    wall = mix(wall, tint, panel * 0.75);
    vec3 glass = h1 > 0.82 ? vec3(0.45, 0.45, 0.38) : mix(vec3(0.035, 0.06, 0.065), vec3(0.14, 0.2, 0.2), h1);
    float win = kBand(f.x, 0.14, 0.86, w.x) * kBand(f.y, 0.36, 0.82, w.y);
    if (id.y < 1.0) win = kBand(f.x, 0.08, 0.92, w.x) * kBand(f.y, 0.02, 0.8, w.y);
    float bar = kBand(f.x, 0.47, 0.53, w.x) + kBand(f.y, 0.58, 0.62, w.y);
    wall = mix(wall, glass, win * (1.0 - 0.5 * clamp(bar, 0.0, 1.0)));
    wall *= 1.0 - 0.28 * (1.0 - smoothstep(0.05 - w.y, 0.05 + w.y, f.y));       // floor slab line
    wall *= 1.0 - 0.32 * smoothstep(0.45, 0.8, kNoise(vec2(vFac.x * 0.9, vFac.y * 0.12) + seed)); // rain stains
    diffuseColor.rgb = wall * mix(0.6, 1.0, kLow);                                // gloom at the foot of the walls
  } else if (kSide < 0.5) {
    diffuseColor.rgb *= vObjN.y < 0.0 ? vec3(0.35) : mix(vec3(0.62, 0.62, 0.6), vec3(0.86, 0.85, 0.8), kNoise(vWPos.xz * 0.35));
  }
`;

// Adds the painted look to a Lambert material.
export function paint(material, facade = false) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        ${facade ? 'attribute vec3 aFac; varying vec3 vFac; varying vec3 vObjN;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 kPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          kPos = instanceMatrix * kPos;
        #endif
        vWPos = (modelMatrix * kPos).xyz;
        ${facade ? 'vFac = aFac; vObjN = normal;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}${facade ? 'varying vec3 vFac; varying vec3 vObjN;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${facade ? FACADE : ''}${BRUSH}`);
  };
  material.customProgramCacheKey = () => (facade ? 'facade' : 'paint');
  return material;
}

export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN }, haze: { value: new THREE.Color(HAZE) }, top: { value: new THREE.Color('#6ea7b6') } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${NOISE.replace('varying vec3 vWPos;', '')}
      varying vec3 vDir; uniform vec3 sun, haze, top;
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = mix(haze, top, smoothstep(0.02, 0.6, d.y));
        c = mix(c, vec3(1.0, 0.86, 0.62), 0.55 * pow(max(dot(d, sun), 0.0), 6.0));
        vec2 q = d.xz / (abs(d.y) + 0.25) * 2.2;
        float cloud = kNoise(q) * 0.6 + kNoise(q * vec2(2.7, 1.9) + 3.0) * 0.4;
        c = mix(c, vec3(0.97, 0.96, 0.9), 0.5 * smoothstep(0.5, 0.75, cloud) * smoothstep(0.04, 0.3, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}

export function createLights() {
  const sun = new THREE.DirectionalLight('#ffdda2', 4.6);
  sun.position.copy(SUN).multiplyScalar(300);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 150, bottom: -150, near: 20, far: 600 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.25;
  return [sun, new THREE.HemisphereLight('#cfe6e6', '#a08f70', 1.8)];
}
