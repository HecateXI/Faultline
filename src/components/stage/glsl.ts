/**
 * Shared GLSL (WebGL2 / GLSL ES 3.00 via three's ShaderMaterial with glslVersion: THREE.GLSL3).
 * Original code, no third-party shader sources. Include the chunks you need in your shaders:
 *
 *   fragmentShader: `${STAGE_UNIFORMS_GLSL}\n${NOISE_GLSL}\n${AURORA_GLSL}\n void main() { ... }`
 */

/** Declarations for every shared uniform the stage keeps live (see StageUniforms in ./types). */
export const STAGE_UNIFORMS_GLSL = /* glsl */ `
uniform float uTime;
uniform float uDelta;
uniform vec2 uResolution;
uniform vec2 uViewport;
uniform float uDpr;
uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uPointerActive;
uniform float uScroll;
uniform float uScrollVel;
uniform float uScrollProgress;
uniform float uThemeMix;
uniform vec3 uWave;
uniform vec3 uAuroraA;
uniform vec3 uAuroraB;
uniform vec3 uAuroraC;
uniform vec3 uAuroraD;
uniform vec3 uBg;
uniform vec3 uBgPrev;
uniform float uIntensity;
uniform float uCeiling;
uniform float uFloor;
uniform float uEnergy;
uniform float uScanning;
uniform vec3 uFinding;
uniform vec4 uFocusRect;
uniform float uFocus;
uniform vec4 uRipples[4];
uniform float uCalm;
uniform float uReduced;
uniform float uQuality;
`;

/**
 * Hash and noise. PCG integer hash (Jarzynski & Olano 2020), quintic value noise, fbm with a rotation between
 * octaves (no axis-aligned artefacts), and a cheap 2D curl of the noise field for flow.
 */
export const NOISE_GLSL = /* glsl */ `
uint pcgHash(uint v) {
  uint state = v * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}
float hash31(vec3 p) {
  uvec3 q = uvec3(ivec3(floor(p)) + 32768);
  return float(pcgHash(q.x + pcgHash(q.y + pcgHash(q.z)))) * (1.0 / 4294967295.0);
}
float hash21(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)) + 32768);
  return float(pcgHash(q.x + pcgHash(q.y))) * (1.0 / 4294967295.0);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash31(i);
  float b = hash31(i + vec3(1.0, 0.0, 0.0));
  float c = hash31(i + vec3(0.0, 1.0, 0.0));
  float d = hash31(i + vec3(1.0, 1.0, 0.0));
  float e = hash31(i + vec3(0.0, 0.0, 1.0));
  float f1 = hash31(i + vec3(1.0, 0.0, 1.0));
  float g = hash31(i + vec3(0.0, 1.0, 1.0));
  float h = hash31(i + vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(a, b, u.x), mix(c, d, u.x), u.y), mix(mix(e, f1, u.x), mix(g, h, u.x), u.y), u.z);
}
const mat3 OCTAVE_ROT = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
float fbm(vec3 p, int octaves) {
  float sum = 0.0, amp = 0.5, norm = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= octaves) break;
    sum += amp * vnoise(p);
    norm += amp;
    p = OCTAVE_ROT * p * 2.03;
    amp *= 0.5;
  }
  return sum / max(norm, 1e-4);
}
vec2 curl2(vec3 p) {
  const float e = 0.05;
  float n1 = vnoise(p + vec3(0.0, e, 0.0));
  float n2 = vnoise(p - vec3(0.0, e, 0.0));
  float n3 = vnoise(p + vec3(e, 0.0, 0.0));
  float n4 = vnoise(p - vec3(e, 0.0, 0.0));
  return vec2(n1 - n2, -(n3 - n4)) / (2.0 * e);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

/**
 * The aurora's shared geometry: where the curtains hang. Particle layers can use the same functions so motes
 * and streams sit in the light rather than floating at random.
 *   auroraCurtainY(x, t, k): screen-space height (0 bottom .. 1 top, aspect-corrected x) of curtain k's lower edge.
 */
export const AURORA_GLSL = /* glsl */ `
float auroraCurtainY(float x, float t, float k) {
  float base = 0.72 - 0.13 * k;
  float slow = sin(x * (1.05 + 0.25 * k) + t * 0.045 + k * 2.1) * 0.07;
  float fold = sin(x * (3.1 - 0.6 * k) - t * 0.07 + k * 4.0) * 0.028;
  float ripple = sin(x * 7.3 + t * 0.11 + k * 1.3) * 0.006;
  float drift = (vnoise(vec3(x * 1.3 + k * 7.0, t * 0.03, k)) - 0.5) * 0.17;
  return base + slow + fold + ripple + drift;
}
`;
