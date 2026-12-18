// Photographic surfaces (assets/, from Poly Haven, CC0) in two texture arrays, and the material that uses them.
import * as THREE from '../vendor/three.module.js';
import { LIGHT_GLSL, U } from './light.js';

export const LAYER = {}; // name -> index
export async function loadMaterials(renderer, size) {
  const list = await (await fetch('assets/layers.json')).json();
  list.forEach((l, i) => { LAYER[l.name] = i; }); LAYER.greybrick = 90; // drawn, see createPlain
  U.uMetres.value = list.map((l) => l.metres);
  const canvas = new OffscreenCanvas(size, size), g = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  const array = async (suffix, srgb) => {
    const data = new Uint8Array(size * size * 4 * list.length);
    const pictures = await Promise.all(list.map(async (l) => createImageBitmap(await (await fetch(`assets/${l.name}.${suffix}.jpg`)).blob(), { colorSpaceConversion: 'none' })));
    pictures.forEach((p, i) => { g.drawImage(p, 0, 0, size, size); data.set(g.getImageData(0, 0, size, size).data, i * size * size * 4); p.close(); });
    const t = new THREE.DataArrayTexture(data, size, size, list.length);
    t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    renderer.initTexture(t);
    t.image.data = null; // it lives on the graphics card now
    return t;
  };
  U.uAlbedo.value = await array('a', true);
  U.uRelief.value = await array('n', false);
}

const SURFACE_GLSL = /* glsl */ `
  uniform sampler2DArray uAlbedo, uRelief; uniform float uMetres[18];
  // t: one of the photographic layers at uv (metres); relief is a normal in the surface's own frame
  void photo(int layer, vec2 uv, out vec3 albedo, out vec3 relief, out float rough) {
    vec3 q = vec3(uv / uMetres[layer], float(layer));
    albedo = texture(uAlbedo, q).rgb; vec3 r = texture(uRelief, q).rgb;
    relief.xy = r.xy * 2.0 - 1.0; relief.z = sqrt(max(0.05, 1.0 - dot(relief.xy, relief.xy))); rough = r.z;
  }
  vec3 tint(int layer, vec2 uv) { return texture(uAlbedo, vec3(uv / uMetres[layer], float(layer))).rgb * 2.5; } // around 1
  mat3 frame(vec3 n, vec3 p, vec2 uv) { // tangent frame from screen derivatives
    vec3 a = dFdx(p), b = dFdy(p); vec2 s = dFdx(uv), t = dFdy(uv);
    vec3 x = cross(b, n) * s.x + cross(n, a) * t.x, y = cross(b, n) * s.y + cross(n, a) * t.y;
    float k = inversesqrt(max(max(dot(x, x), dot(y, y)), 1e-12)); return mat3(x * k, y * k, n);
  }
`;

// A lit material. `vertex` runs after `pos` (local), `nrm` and `world` exist; `surface` fills in the Surface `s`.
export function lit({ vertex = '', varyings = '', functions = '', surface, defines = {}, uniforms = {}, side = THREE.FrontSide, coverage = false, depthSurface = '' }, quality) {
  const head = (io) => varyings.replace(/\bvary\b/g, io);
  const vertexShader = `
    ${head('out')} out vec3 vPos, vNormal;
    attribute_block
    uniform float uTime; invariant gl_Position;
    void main() {
      vec3 pos = position, nrm = normal; mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = modelMatrix * instanceMatrix;
      #endif
      ${vertex}
      vec4 world = m * vec4(pos, 1.0); vPos = world.xyz;
      mat3 k = mat3(m); vNormal = normalize(k * (nrm / vec3(dot(k[0], k[0]), dot(k[1], k[1]), dot(k[2], k[2]))));
      gl_Position = projectionMatrix * viewMatrix * world;
    }`.replace('attribute_block', defines.ATTRIBUTES ?? '');
  const { ATTRIBUTES, ...flags } = defines;
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side, alphaToCoverage: coverage, uniforms: { ...U, ...uniforms },
    defines: { SHADOW_TAPS: quality?.shadowTaps ?? 6, ...flags }, vertexShader,
    fragmentShader: `${LIGHT_GLSL}${SURFACE_GLSL} ${head('in')} in vec3 vPos, vNormal; out vec4 outColor;
      ${functions}
      void main() {
        vec3 face = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0); float alpha = 1.0; vec3 p = vPos;
        Surface s = Surface(vec3(0.4), face, 0.9, 0.0, vec3(0.0), 1.0, 0.0, 1.0);
        ${surface}
        outColor = vec4(shade(s, p, face), alpha);
      }`,
  });
  material.userData.depth = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U, ...uniforms }, defines: flags, vertexShader,
    fragmentShader: `precision highp float; precision highp sampler2DArray; ${head('in')} in vec3 vPos, vNormal; out vec4 outColor; void main() { ${depthSurface} outColor = vec4(1.0); }`,
  });
  return material;
}

// Plain things: every vertex carries its colour, a photographic layer and metres along the surface.
export function createPlain(quality) {
  const options = {
    defines: { ATTRIBUTES: 'in vec3 color; in vec3 aUv;' }, varyings: 'vary vec3 vColor; vary vec2 vUv; flat vary int vLayer;',
    vertex: `vColor = color; vUv = aUv.xy; vLayer = int(aUv.z + 0.5);
      #ifdef USE_INSTANCING_COLOR
        vColor *= instanceColor;
      #endif`,
    surface: `
      vec3 a, r; float q; photo(vLayer == 90 ? ${LAYER.render} : vLayer, vUv, a, r, q);
      if (vLayer == ${LAYER.dirty}) { // stains that do not repeat: the picture again at another angle and scale, and rain marks on top
        vec3 e = texture(uAlbedo, vec3(mat2(0.79, 0.61, -0.61, 0.79) * vUv * 0.43 / uMetres[vLayer] + 0.37, float(vLayer))).rgb;
        a = mix(sqrt(a * e), vec3(0.4), 0.25) * (0.72 + 0.56 * (noise(vUv * 0.9) * 0.6 + noise(vUv * 3.7) * 0.4));
      }
      bool natural = vLayer == ${LAYER.rust} || vLayer >= ${LAYER.grass};
      s.albedo = natural ? a * vColor : a * 2.5 * vColor; s.normal = normalize(frame(face, vPos, vUv) * r); s.rough = clamp(q, 0.25, 1.0);
      if (vLayer == 90) { // grey-blue bricks, 24 by 6 cm, with thin pale joints, as in the photographs of the yamen
        vec2 c = vec2(vUv.x / 0.25 + 0.5 * mod(floor(vUv.y / 0.07), 2.0), vUv.y / 0.07), px = fwidth(vec2(vUv.x / 0.25, vUv.y / 0.07)) + 1e-4, e = (0.5 - abs(fract(c) - 0.5)) * vec2(0.25, 0.07);
        vec2 j = clamp((0.004 - e) / (px * vec2(0.25, 0.07)) + 0.5, 0.0, 1.0) * min(vec2(1.0), 0.008 / (px * vec2(0.25, 0.07)));
        float joint = max(j.x, j.y), h = hash(floor(c)), dirt = noise(vUv * vec2(0.9, 0.35)) * 0.6 + noise(vUv * 3.1) * 0.4;
        s.albedo *= 0.75 + 0.5 * h; s.albedo = mix(s.albedo, vec3(0.42, 0.42, 0.39), joint * 0.75); s.albedo = mix(s.albedo, vec3(0.10, 0.095, 0.08), 0.55 * smoothstep(0.45, 0.8, dirt));
      }`,
  };
  return lit(options, quality);
}
