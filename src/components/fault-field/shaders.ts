/**
 * Fault Field GLSL. All motion is computed in the vertex shader from per-particle attributes and a handful of
 * uniforms; the CPU only advances springs and tweens. three.js ShaderMaterial (WebGL2) injects the matrices,
 * `position`, `normal` and `cameraPosition`, and translates `attribute`/`varying`/`gl_FragColor`.
 *
 * Attributes (see geometry.ts): position (rest), aTarget (reconstructed), normal, aFault (signed distance,
 * normal xz, t along fault), aCrack (distance, normal xz, strength), aCell (fragment centre, random),
 * aMisc (face, seed, tangent axis, visible at rest).
 */

export const MAX_FINDINGS = 8;
export const MAX_PULSES = 3;

export const VERTEX = /* glsl */ `
precision highp float;

uniform float uTime;
uniform vec3 uPointer;
uniform float uPointerStrength;
uniform float uLensRadius;
uniform float uWave;
uniform float uOpen;
uniform float uBreak;
uniform float uReform;
uniform float uScan;
uniform float uBeam;
uniform float uBeamOn;
uniform float uFilled;
uniform float uHead;
uniform float uHeadOn;
uniform float uInspect;
uniform float uSplit;
uniform float uHot;
uniform vec4 uPulse[${MAX_PULSES}];
uniform vec4 uFind[${MAX_FINDINGS}];
uniform float uPointScale;
uniform float uSize;
uniform float uAspect;
uniform float uDensity;
uniform vec4 uInk;
uniform vec3 uSteel;
uniform vec3 uBeamColor;
uniform vec3 uFracture;
uniform vec3 uHotColor;
uniform vec3 uSpectral[5];
uniform vec3 uSev[4];
uniform float uDark;
uniform vec3 uLight;
uniform vec2 uFog;

attribute vec3 aTarget;
attribute vec4 aFault;
attribute vec4 aCrack;
attribute vec4 aCell;
attribute vec4 aMisc;

varying vec4 vColor;
varying vec2 vDir;
varying float vThin;

vec3 spectral(float h) {
  h = fract(h) * 4.0;
  if (h < 1.0) return mix(uSpectral[0], uSpectral[1], h);
  if (h < 2.0) return mix(uSpectral[1], uSpectral[2], h - 1.0);
  if (h < 3.0) return mix(uSpectral[2], uSpectral[3], h - 2.0);
  return mix(uSpectral[3], uSpectral[4], h - 3.0);
}

vec3 sevColor(float s) {
  if (s < 0.5) return uSev[0];
  if (s < 1.5) return uSev[1];
  if (s < 2.5) return uSev[2];
  return uSev[3];
}

vec3 rotateAxis(vec3 v, vec3 axis, float a) {
  float c = cos(a), s = sin(a);
  return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}

void main() {
  float face = aMisc.x;
  float seed = aMisc.y;
  float side = aFault.x >= 0.0 ? 1.0 : -1.0;

  // Order: the reconstructed layout pulls the plates into line and flattens the relief.
  float order = max(uReform, uScan * 0.82);
  vec3 p = mix(position, aTarget, order);
  vec3 n = normalize(mix(normal, vec3(0.0, 1.0, 0.0), order * step(face, 1.5) * 0.8));

  // Fragments: each cell lifts along its own direction and turns a little (break-apart).
  if (uBreak > 0.0001) {
    float b = uBreak * (0.55 + 0.9 * aCell.w);
    vec3 c = mix(aCell.xyz, vec3(aCell.x, aCell.y * (1.0 - order), aCell.z), order);
    float ang = aCell.w * 6.2831;
    vec3 axis = normalize(vec3(cos(ang), 0.2, sin(ang)));
    p = c + rotateAxis(p - c, axis, b * 0.17) + normalize(vec3(c.x * 0.5, 1.0, c.z * 0.5 + 0.25)) * b * 0.24;
    n = rotateAxis(n, axis, b * 0.17);
  }

  // Top of the block moves, the base stays put.
  float lift = clamp((p.y + 0.5) / 0.62, 0.0, 1.0);

  // Pulses: ring waves from an origin (focus, submit, taps).
  float ring = 0.0;
  for (int i = 0; i < ${MAX_PULSES}; i++) {
    vec4 pu = uPulse[i];
    float age = uTime - pu.z;
    if (pu.w > 0.0 && age >= 0.0 && age < 3.5) {
      float d = distance(position.xz, pu.xy);
      float front = age * 1.15;
      ring += exp(-(d - front) * (d - front) / 0.01) * exp(-age * 1.35) * pu.w;
    }
  }

  // Pointer lens (spring-smoothed on the CPU).
  vec2 dp = p.xz - uPointer.xz;
  float dist = length(dp);
  float lens = (1.0 - smoothstep(0.0, uLensRadius, dist)) * uPointerStrength;
  vec2 away = dist > 0.0001 ? dp / dist : vec2(0.0);

  // Diagnostic beam: a plane sweeping across x.
  float beamX = mix(-2.05, 2.05, uBeam);
  float bd = position.x - beamX;
  float beamCore = exp(-bd * bd / 0.0011) * uBeamOn;
  float beamTrail = (bd < 0.0 ? exp(bd / 0.32) : 0.0) * uBeamOn;
  float beamLead = exp(-(bd - 0.045) * (bd - 0.045) / 0.0005) * uBeamOn;

  // The fault: opens with the lens, pulses, the scan trace and the state; splits with scroll.
  float fEdge = 1.0 - smoothstep(0.0, 0.2, abs(aFault.x));
  float filled = (1.0 - smoothstep(uFilled - 0.004, uFilled + 0.004, aFault.w)) * step(0.0005, uFilled);
  float head = exp(-(aFault.w - uHead) * (aFault.w - uHead) / 0.0016) * uHeadOn;
  float open = uOpen + lens * (0.3 + 0.7 * fEdge) + ring * 0.7 + (filled * 0.55 + head * 0.7) * fEdge * uScan;
  p.xz += aFault.yz * side * (open * 0.048 + uSplit * 0.4);
  p.y -= (side > 0.0 ? 1.0 : -0.35) * uSplit * 0.06;

  // Hairline cracks: closed at rest; opened by inspection (lens, pulses, beam).
  float cEdge = (1.0 - smoothstep(0.0, 0.045, aCrack.x)) * aCrack.w;
  float crackOpen = cEdge * clamp(lens * 1.35 + uInspect * 0.32 + ring * 1.5 + beamCore * 1.3 + beamTrail * 0.45 + uOpen * 0.25, 0.0, 1.7);
  p.xz += aCrack.yz * crackOpen * 0.021;
  p.y -= crackOpen * 0.004;

  // Breathing: two travelling waves (9 s and 14 s periods).
  float w = sin(p.x * 2.2 + p.z * 0.6 - uTime * 0.698) * 0.6 + sin((p.x * 0.5 + p.z * 0.86) * 3.1 - uTime * 0.449 + 1.3) * 0.4;
  p.y += (w * uWave + ring * 0.032) * lift;

  // Lens displacement: lifts toward the viewer and spreads (a magnifier with mass).
  p.xz += away * lens * (1.0 - lens) * 0.075;
  p.y += lens * lens * 0.055 * lift;

  // Findings: short hairline fractures in the severity colour, with a ring at birth.
  vec3 findCol = vec3(0.0);
  float findW = 0.0;
  for (int i = 0; i < ${MAX_FINDINGS}; i++) {
    vec4 f = uFind[i];
    if (f.w < 0.0) continue;
    float age = uTime - f.w;
    vec2 d2 = position.xz - f.xy;
    float ang = float(i) * 2.39996 + 0.7;
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 nrm = vec2(-dir.y, dir.x);
    float along = dot(d2, dir);
    float across = dot(d2, nrm) + sin(along * 70.0 + float(i)) * 0.006;
    float len = 0.17 * smoothstep(0.0, 0.6, age);
    float onLine = (1.0 - smoothstep(0.0, 0.016, abs(across))) * (1.0 - smoothstep(len * 0.55, len + 0.001, abs(along)));
    float ringF = exp(-pow(length(d2) - age * 0.7, 2.0) / 0.003) * exp(-age * 2.2);
    float wgt = clamp(onLine + ringF * 0.7, 0.0, 1.0);
    findCol = mix(findCol, sevColor(f.z), wgt);
    findW = max(findW, wgt);
    p.xz += nrm * sign(across) * onLine * 0.012;
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mv;
  gl_Position = clip;

  // Orientation of the dash: the strata direction, projected to the screen.
  vec3 tangent = aMisc.z < 0.5 ? vec3(1.0, 0.0, 0.0) : aMisc.z < 1.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec4 clip2 = projectionMatrix * (modelViewMatrix * vec4(p + tangent * 0.02, 1.0));
  vec2 sd = (clip2.xy / clip2.w - clip.xy / clip.w) * vec2(uAspect, 1.0);
  vDir = length(sd) > 0.000001 ? normalize(sd) : vec2(1.0, 0.0);
  // Dash elongation: surface rows and strata are fine dashes, stipple and the scarp face are dots.
  bool isDot = face > 0.5 && face < 1.5 || (face > 1.5 && face < 4.5 && aMisc.z > 1.5);
  vThin = isDot ? 1.0 : face < 0.5 ? 2.8 : face > 4.5 ? 2.2 : 2.4;

  float depth = -mv.z;
  float sizeMul = isDot ? 0.62 : face < 0.5 ? 1.0 : face > 4.5 ? 1.05 : 0.95;
  gl_PointSize = clamp(uSize * sizeMul * uPointScale / depth * (1.0 + lens * 0.35 + findW * 0.6), 1.0, 14.0);

  // Light: ink density follows the slope (paper) or the reverse (graphite), steel sheen on highlights.
  vec4 world = modelMatrix * vec4(p, 1.0);
  float lambert = max(dot(n, uLight), 0.0);
  float tone = uDark > 0.5 ? mix(0.55, 1.12, lambert) : mix(1.18, 0.58, lambert);
  vec3 viewDir = normalize(cameraPosition - world.xyz);
  float spec = pow(max(dot(n, normalize(uLight + viewDir)), 0.0), 24.0);
  float fog = 1.0 - smoothstep(uFog.x, uFog.y, depth) * 0.62;

  vec3 col = mix(uInk.rgb, uSteel, clamp(spec * 0.85, 0.0, 0.55));
  float alpha = uInk.a * tone * fog;
  if (face > 4.5) alpha *= 1.5;
  else if (face > 3.5) alpha *= (aMisc.z < 1.5 ? 1.9 : 1.6) * (1.0 - order);
  else if (face > 2.5) alpha *= 1.3;
  else if (face > 1.5) alpha *= 1.12;
  else if (face > 0.5) alpha *= 0.95;
  // The upper plate casts a thin shadow on the lower plate along the scarp.
  if (face < 1.5 && aFault.x > 0.0) alpha *= 1.0 + (1.0 - smoothstep(0.0, 0.09, aFault.x)) * 0.9 * (1.0 - order);
  alpha *= mix(aMisc.w, 1.0, order);
  alpha *= 1.0 - uScan * 0.3;

  // Inspected: the lens tints toward the beam.
  col = mix(col, uBeamColor, lens * 0.42);
  alpha *= 1.0 + lens * 0.35;

  // Beam sweep: core in beam colour, a short trail, a spectral leading edge.
  col = mix(col, uBeamColor, clamp(beamCore * 1.1 + beamTrail * 0.2, 0.0, 1.0));
  col = mix(col, spectral(seed * 0.6 + 0.1), clamp(beamLead * 0.55, 0.0, 0.55));
  alpha *= 1.0 + beamCore * 1.5 + beamTrail * 0.25 + beamLead * 0.4;

  // Fracture colours: crack core in fracture ink (hot when traced/found), dispersion at the edges.
  float coreD = min(abs(aFault.x), aCrack.x + (1.0 - aCrack.w) * 9.0);
  float core = 1.0 - smoothstep(0.004, 0.022, coreD);
  float fracW = clamp(fEdge * fEdge * (lens * 1.1 + uOpen * 0.9 + ring + (filled + head) * uScan) + cEdge * crackOpen * 1.5, 0.0, 1.0);
  vec3 disp = spectral(seed * 0.22 + aFault.x * 5.0 + aCrack.x * 11.0 + uTime * 0.05);
  vec3 hot = mix(uFracture, uHotColor, clamp(uHot + filled * uScan, 0.0, 1.0));
  vec3 crackCol = mix(mix(col, disp, 0.62), hot, core);
  col = mix(col, crackCol, fracW);
  alpha *= 1.0 + fracW * 0.85;
  col = mix(col, uBeamColor, clamp(head * fEdge * uScan, 0.0, 1.0));

  col = mix(col, findCol, findW);
  alpha *= 1.0 + findW * 1.4;

  vColor = vec4(col, clamp(alpha * uDensity, 0.0, 1.0));
}
`;

export const FRAGMENT = /* glsl */ `
precision highp float;
varying vec4 vColor;
varying vec2 vDir;
varying float vThin;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  c.y = -c.y;
  vec2 q = vec2(dot(c, vDir), dot(c, vec2(-vDir.y, vDir.x)));
  float d = length(vec2(q.x, q.y * vThin));
  float a = 1.0 - smoothstep(0.3, 0.5, d);
  if (a < 0.01) discard;
  float alpha = vColor.a * a;
  gl_FragColor = vec4(vColor.rgb * alpha, alpha);
}
`;
