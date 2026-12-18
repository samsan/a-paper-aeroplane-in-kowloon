// The camera: exposure, light shafts and lamp halos in the haze, bloom, film response, grading, grain.
import * as THREE from '../vendor/three.module.js';
import { LIGHT_GLSL, U } from './light.js';

const FULL = 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, uniforms, defines, depthTest: false, depthWrite: false,
  fragmentShader: `precision highp float; in vec2 vUv; out vec4 outColor; ${fragmentShader}` });

export function createCamera(renderer, quality) {
  const HDR = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
  const small = () => new THREE.WebGLRenderTarget(4, 4, { ...HDR, depthBuffer: false });
  const scene3d = new THREE.WebGLRenderTarget(4, 4, { ...HDR, samples: quality.samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const shade = small(), shadeSoft = small(), air = small(), airSoft = small(), levels = [0, 1, 2, 3, 4].map(small), ups = [0, 1, 2, 3].map(small);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene().add(quad), flat = new THREE.Camera();
  quad.frustumCulled = false;
  const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(stage, flat); };

  // Light scattered towards the camera by the haze: sunbeams by day, the glow around lamps by night.
  const inverse = { value: new THREE.Matrix4() };
  const shafts = pass(`${LIGHT_GLSL} uniform sampler2D uDepth; uniform mat4 uInverse; uniform float uExposure;
    void main() {
      vec4 h = uInverse * vec4(vUv * 2.0 - 1.0, texture(uDepth, vUv).r * 2.0 - 1.0, 1.0); vec3 v = h.xyz / h.w - cameraPosition;
      float far = min(length(v), 130.0), j = ign(gl_FragCoord.xy); v = normalize(v);
      vec3 sum = vec3(0.0); float m = max(dot(v, uSun), 0.0), phase = 0.1 + 0.5 * m * m * m * m;
      for (int i = 0; i < STEPS; i++) {
        float a = (float(i) + j) / float(STEPS), t = a * a * far, w = (2.0 * a + 0.03) * far / float(STEPS);
        vec3 p = cameraPosition + v * t, c = baked(p).mean * 1.6;
        if (uSunColor.x > 0.0) { vec3 s = (uShadowMatrix * vec4(p, 1.0)).xyz; if (s.x > 0.0 && s.y > 0.0 && s.x < 1.0 && s.y < 1.0) c += uSunColor * phase * 0.32 * texture(uShadow, s); }
        sum += c * w;
      }
      sum *= uNight > 0.5 ? 0.0018 : 0.0007;
      for (int i = 0; i < uLampCount; i++) { // glow of the near lamps: the integral of 1 / distance^2 along the line of sight
        vec3 l = uLampAt[i].xyz - cameraPosition; float t = dot(l, v); vec3 off = l - v * t, x = uLampAxis[i] - v * dot(uLampAxis[i], v);
        off -= x * clamp(dot(off, x) / max(dot(x, x), 1e-4), -1.0, 1.0); float h1 = sqrt(dot(off, off) + 0.012);
        vec3 g = uLampColor[i] * (atan((far - t) / h1) + atan(t / h1)) / h1 * exp(-h1 * 0.9) * 0.008;
        sum += g / (1.0 + max(g.r, max(g.g, g.b)) * uExposure * 5.0); // a glow in the haze, never a second sun: on the film it stays under 0.2
      }
      outColor = vec4(sum, 1.0);
    }`, { ...U, uDepth: { value: scene3d.depthTexture }, uInverse: inverse, uExposure: { value: 1 } }, { STEPS: quality.airSteps, SHADOW_TAPS: 1 });
  // Darkening in corners and under things, from the depth of the picture.
  const eye = { uDepth: { value: scene3d.depthTexture }, uInverseP: { value: new THREE.Matrix4() }, uFocal: { value: 1 } };
  const corners = pass(`uniform sampler2D uDepth; uniform mat4 uInverseP; uniform float uFocal;
    vec3 at(vec2 uv) { vec4 p = uInverseP * vec4(uv * 2.0 - 1.0, texture(uDepth, uv).r * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    void main() {
      vec3 p = at(vUv); if (p.z < -260.0) { outColor = vec4(1.0, -p.z, 0.0, 1.0); return; }
      vec2 px = 1.0 / vec2(textureSize(uDepth, 0)); vec3 l = p - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - p, d = p - at(vUv - vec2(0.0, px.y)), u = at(vUv + vec2(0.0, px.y)) - p;
      vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
      float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.283, hidden = 0.0, reach = 0.9 + 0.012 * -p.z;
      for (int i = 0; i < 10; i++) {
        float k = (float(i) + 0.5) / 10.0, t = a + float(i) * 2.4; vec2 o = vec2(cos(t), sin(t)) * k * min(reach * uFocal / -p.z, 0.12); o.x *= px.x / px.y;
        vec3 v = at(vUv + o) - p; float q = dot(v, v); hidden += max(0.0, dot(v, n) - 0.02 - 0.0015 * -p.z) / (q + 0.06) * smoothstep(reach * reach * 2.2, 0.0, q);
      }
      outColor = vec4(max(0.0, 1.0 - hidden * 0.2), -p.z, 0.0, 1.0);
    }`, eye);
  const calm = pass(`uniform sampler2D uSrc; uniform vec2 uTexel; void main() { vec4 c = texture(uSrc, vUv); float s = 0.0, w = 0.0;
    for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { vec4 q = texture(uSrc, vUv + vec2(x, y) * uTexel); float k = exp(-abs(q.g - c.g) * 6.0 / (1.0 + c.g * 0.1)); s += q.r * k; w += k; } outColor = vec4(s / w, c.g, 0.0, 1.0); }`, { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
  const src = { value: null }, texel = { value: new THREE.Vector2() }, add = { value: null };
  const soften = pass('uniform sampler2D uSrc; uniform vec2 uTexel; void main() { vec3 c = vec3(0.0); for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) c += texture(uSrc, vUv + vec2(x, y) * uTexel).rgb; outColor = vec4(c / 25.0, 1.0); }', { uSrc: src, uTexel: texel });
  const down = pass(`uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uFirst;
    vec3 get(vec2 o) { vec3 c = min(texture(uSrc, vUv + o * uTexel).rgb, vec3(uFirst)); return c; }
    void main() { vec3 c = get(vec2(0.0)) * 4.0 + get(vec2(-1.0)) + get(vec2(1.0)) + get(vec2(1.0, -1.0)) + get(vec2(-1.0, 1.0)); outColor = vec4(c / 8.0, 1.0); }`, { uSrc: src, uTexel: texel, uFirst: { value: 1e3 } });
  const up = pass(`uniform sampler2D uSrc, uAdd; uniform vec2 uTexel;
    void main() { vec3 c = vec3(0.0); for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; c += texture(uSrc, vUv + vec2(cos(a), sin(a)) * uTexel * 1.4).rgb; }
      outColor = vec4(texture(uAdd, vUv).rgb + c / 8.0, 1.0); }`, { uSrc: src, uAdd: add, uTexel: texel });
  const final = pass(`uniform sampler2D uScene, uAir, uBloom, uCorners; uniform float uExposure, uTime, uNight; uniform vec2 uSize;
    // AgX film response (Troy Sobotka), polynomial fit by Benjamin Wrensch
    vec3 agx(vec3 c) {
      c = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * c;
      c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0); vec3 a = c * c, b = a * a;
      c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + 0.4298 * a + 0.1191 * c - 0.00232;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = pow(max(c, 0.0), vec3(1.5)) * 1.2; c = l + (c - l) * 1.16;                                   // contrast, saturation
      c = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * c;
      return pow(max(c, 0.0), vec3(2.2));
    }
    void main() {
      vec2 d = vUv - 0.5; float r2 = dot(d, d);
      vec3 c = vec3(texture(uScene, vUv + d * r2 * 0.0035).r, texture(uScene, vUv).g, texture(uScene, vUv - d * r2 * 0.0035).b);
      float dark = texture(uCorners, vUv).r, bright = dot(c, vec3(0.333)) * uExposure; c *= mix(dark, 1.0, 0.65 * smoothstep(0.15, 0.9, bright)); // less in direct sun
      c += texture(uAir, vUv).rgb; c += texture(uBloom, vUv).rgb * (uNight > 0.5 ? 0.02 : 0.011);
      c *= uExposure * (1.0 - 0.75 * r2);
      c = agx(c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));                                                       // teal shadows, warm lights
      c *= mix(uNight > 0.5 ? vec3(0.95, 0.99, 1.08) : vec3(0.95, 1.0, 1.04), vec3(1.02, 1.0, 0.965), smoothstep(0.02, 0.5, l));
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      float g = fract(sin(dot(floor(vUv * uSize) + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      outColor = vec4(c + g * 0.028 * (1.0 - 0.6 * l), 1.0);
    }`, { uCorners: { value: null }, uScene: { value: scene3d.texture }, uAir: { value: airSoft.texture }, uBloom: { value: ups[0].texture }, uExposure: { value: 1 }, uTime: U.uTime, uNight: U.uNight, uSize: { value: new THREE.Vector2() } });

  let width = 0, height = 0, scale = 1;
  const resize = (w, h) => {
    width = w; height = h;
    const a = Math.round(w * scale), b = Math.round(h * scale);
    scene3d.setSize(a, b);
    for (const t of [shade, shadeSoft]) t.setSize(a >> 1, b >> 1);
    for (const t of [air, airSoft]) t.setSize(a >> 2, b >> 2);
    levels.forEach((t, i) => t.setSize(a >> (i + 1), b >> (i + 1)));
    ups.forEach((t, i) => t.setSize(a >> (i + 1), b >> (i + 1)));
    final.uniforms.uSize.value.set(w, h);
  };
  const texelOf = (t) => texel.value.set(1 / t.width, 1 / t.height);
  return {
    final, get scale() { return scale; },
    setScale(s) { scale = s; resize(width, height); },
    resize,
    render(scene, camera) {
      renderer.setRenderTarget(scene3d); renderer.clear(); renderer.render(scene, camera);
      inverse.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      shafts.uniforms.cameraPosition = { value: camera.position }; shafts.uniforms.uExposure.value = final.uniforms.uExposure.value;
      draw(shafts, air); src.value = air.texture; texelOf(air); draw(soften, airSoft);
      eye.uInverseP.value.copy(camera.projectionMatrixInverse); eye.uFocal.value = camera.projectionMatrix.elements[5] / 2; draw(corners, shade);
      calm.uniforms.uSrc.value = shade.texture; calm.uniforms.uTexel.value.set(1 / shade.width, 1 / shade.height); draw(calm, shadeSoft); final.uniforms.uCorners.value = shadeSoft.texture;
      down.uniforms.uFirst.value = 3 / final.uniforms.uExposure.value;
      src.value = scene3d.texture; texelOf(scene3d); draw(down, levels[0]); down.uniforms.uFirst.value = 1e4;
      for (let i = 1; i < 5; i++) { src.value = levels[i - 1].texture; texelOf(levels[i - 1]); draw(down, levels[i]); }
      for (let i = 3; i >= 0; i--) { src.value = (i === 3 ? levels[4] : ups[i + 1]).texture; add.value = levels[i].texture; texelOf(levels[i + 1]); draw(up, ups[i]); }
      draw(final, null);
    },
  };
}
