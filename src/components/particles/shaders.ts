/**
 * Particle engine GLSL (GLSL ES 3.00, three.js RawShaderMaterial + GLSL3). Original code.
 *
 * SIM (one pass, 3 render targets, ping-pong): reads position/velocity/attributes, evaluates the current and
 * next formation for each particle (procedural functions or a CPU-built data texture), blends them with a
 * per-particle delayed morph, and integrates springs + divergence-free turbulence + pointer/touch bodies +
 * pulses, ripples, fractures, the scanning beam, focus lean and scroll inertia.
 *   out 0: position.xyz, fade      out 1: velocity.xyz, energy      out 2: tone, heat, glint, inspect
 *
 * RENDER: one point per particle (gl_VertexID -> texel), projected with the layer's view and perspective;
 * velocity-aligned soft dashes, depth fog, theme-aware colour, lantern particles for the shared glow pass.
 *
 * Space: world units, the anchor's height spans y -1..1 (x -aspect..aspect), z toward the viewer.
 * "Local px" = CSS px relative to the anchor centre, y down (the space of pointer, pulses and fractures).
 */
import { NOISE_GLSL, STAGE_UNIFORMS_GLSL } from '@/components/stage/glsl';

const HEADER = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
`;

/** Shared by sim and render: projection, hashes, rotations. */
const COMMON = /* glsl */ `
#define PI 3.14159265
#define TAU 6.28318531
uniform mat3 uView;
uniform float uUnit;
uniform float uCam;
uniform float uAspect;
uniform int uTexW;
uniform float uCount;

vec4 hash4(uint i) {
  return vec4(float(pcgHash(i * 4u)), float(pcgHash(i * 4u + 1u)), float(pcgHash(i * 4u + 2u)), float(pcgHash(i * 4u + 3u))) * (1.0 / 4294967295.0);
}
float h1(float n) { return fract(sin(n * 127.1 + 1.7) * 43758.5453); }
float gauss(float u1, float u2) { return sqrt(-2.0 * log(max(u1, 1e-6))) * cos(TAU * u2); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
/* world -> local px (x right, y down) + perspective scale */
vec3 proj(vec3 p) {
  vec3 v = uView * p;
  float s = uCam / max(uCam - v.z, 0.3);
  return vec3(v.x * s * uUnit, -v.y * s * uUnit, s);
}
`;

/* ------------------------------------------------------------------------------------------------ SIM */

const FORMATIONS_GLSL = /* glsl */ `
uniform sampler2D uGraph;
uniform int uNodeCount;
uniform int uLinkCount;
uniform float uGraphStretch;
uniform float uSep;
uniform vec2 uSiteCenter;

struct F { vec3 p; float tone; float fade; float heat; float glint; };
F mkF(vec3 p, float tone) { F f; f.p = p; f.tone = tone; f.fade = 1.0; f.heat = 0.0; f.glint = 0.0; return f; }

/* 0 WAVES: three sheets of fine threads undulating like aurora curtains, with hanging rays */
F fWaves(vec4 r, vec4 r2, float t) {
  float A = uAspect;
  float k = floor(r.x * 3.0);
  // thread count follows the particle count, so every tier still reads as fine threads, not dust
  float lines = clamp(floor(uCount / 800.0), 8.0, 26.0);
  float line = floor(r.z * lines);
  float v = (line + 0.5) / lines;
  float u = r.y;
  float x = (u * 2.0 - 1.0) * A * 1.2;
  float z = (v - 0.5) * 1.5 + (k - 1.0) * 0.22;
  float xn = x / max(A, 0.8) * 1.6;
  float ph = t * (0.16 + 0.045 * k);
  float base = 0.36 - k * 0.3;
  float y = base + 0.19 * sin(xn * 1.2 + ph + k * 1.9) + 0.085 * sin(xn * 2.4 - z * 1.8 - ph * 1.35 + k) + 0.045 * sin(z * 3.3 + xn * 0.8 + ph * 1.8);
  float ray = step(0.87, r.w);
  y -= ray * pow(fract(r.w * 37.7), 1.6) * 0.3 * (0.55 + 0.45 * sin(xn * 6.0 + ph * 2.2));
  y += (r2.z - 0.5) * 0.008;
  F f = mkF(vec3(x, y, z), clamp(0.3 + (y - base) * 1.1 + k * 0.22 + ray * 0.12, 0.0, 0.97));
  f.glint = pow(max(0.0, sin(xn * 1.3 - t * 0.8 + line * 0.71 + k * 2.0)), 28.0);
  f.fade = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.92, u);
  return f;
}

/* 1 STREAMS: seven ribbons of light braided around a rising spine (lower left to upper right), each a flat band
   that twists as it flows, joined by thin rungs: interconnected streams */
vec3 streamCurve(float k, float u, float t) {
  float W = uAspect * 1.25;
  float x = (u * 2.0 - 1.0) * W;
  float ph = k * TAU / 7.0;
  float rad = 0.3 + 0.12 * sin(u * 3.1 + t * 0.11 + k * 0.5);
  float a = u * 4.4 + ph + t * 0.09;
  float y = (u - 0.5) * 0.8 + rad * sin(a) + 0.04 * sin(u * 9.0 - t * 0.13 + k);
  float z = rad * 1.3 * cos(a);
  return vec3(x, y, z);
}
F fStreams(vec4 r, vec4 r2, float t) {
  float k = floor(r.x * 7.0);
  if (r.w > 0.9) {
    float j = floor(r2.x * 9.0);
    float ub = (j + 0.5) / 9.0 + 0.02 * sin(t * 0.2 + k);
    float k2 = mod(k + 2.0 + floor(r2.y * 3.0), 7.0);
    vec3 a = streamCurve(k, ub, t), b = streamCurve(k2, ub, t);
    float s = r.y;
    F f = mkF(mix(a, b, s) + (r2.zwx - 0.5) * 0.004, 1.2);
    f.glint = pow(max(0.0, sin(s * PI * 2.0 - t * 1.7 + j * 1.3 + k)), 18.0);
    f.fade = 0.7;
    return f;
  }
  float u = fract(r.y + t * (0.018 + 0.006 * fract(k * 0.37)));
  vec3 c = streamCurve(k, u, t);
  float tw = u * 5.0 + k * 0.9 + t * 0.2;
  float across = (r.z * 2.0 - 1.0) * (0.022 + 0.03 * sin(PI * u));
  c += vec3(0.0, cos(tw), sin(tw)) * across + (r2.zwx - 0.5) * 0.004;
  F f = mkF(c, 0.04 + k * 0.125 + u * 0.12);
  f.fade = smoothstep(0.0, 0.06, u) * smoothstep(1.0, 0.94, u);
  f.glint = pow(max(0.0, sin(u * TAU * 2.0 - t * 1.5 + k * 1.7)), 30.0);
  return f;
}

/* 2 FRACTURE: a curved digital membrane (dense scan lines, sparse ribs) split along a jagged fault into lifted,
   tilted plates; warm lit crack lips, hairline gaps in the lower plate and shards lifting off the fault */
F fFracture(vec4 r, vec4 r2, float t) {
  float A = uAspect;
  float W = A * 1.15;
  float u = r.y, v = r.z;
  float Lv = clamp(floor(uCount / 450.0), 14.0, 34.0), Lu = clamp(floor(uCount / 2400.0), 5.0, 12.0);
  bool rib = r.x < 0.24;
  if (rib) u = (floor(u * Lu) + 0.5) / Lu; else v = (floor(v * Lv) + 0.5) / Lv;
  float x = (u * 2.0 - 1.0) * W;
  float d = v * 2.0 - 1.0;
  float fx = 0.08 * A + d * 0.28 + 0.06 * sin(d * 6.3 + 0.4) + 0.022 * sin(d * 17.0);
  if (r.w > 0.905 && r.w <= 0.94) {
    float sId = floor(r2.x * 9.0);
    float sd = h1(sId * 3.7) * 1.6 - 0.8;
    float sx = 0.08 * A + sd * 0.28 + 0.06 * sin(sd * 6.3 + 0.4);
    vec3 c = vec3(sx + 0.05, -0.2 + sd * 0.48 + 0.34 + h1(sId * 5.1) * 0.24 + 0.03 * sin(t * 0.6 + sId), -sd * 0.8 + 0.15);
    float e3 = floor(r2.y * 3.0);
    float sz = 0.03 + h1(sId * 9.3) * 0.04;
    float a0 = sId * 2.1;
    vec2 v0 = vec2(cos(a0 + e3 * TAU / 3.0), sin(a0 + e3 * TAU / 3.0)) * sz;
    vec2 v1 = vec2(cos(a0 + (e3 + 1.0) * TAU / 3.0), sin(a0 + (e3 + 1.0) * TAU / 3.0)) * sz;
    F f = mkF(c + rotY(t * 0.25 + sId) * vec3(mix(v0, v1, r2.z), 0.0), 1.2);
    f.glint = 0.35; f.heat = 0.25;
    return f;
  }
  float edge = 0.0;
  if (r.w > 0.94) { x = fx + (r2.x < 0.5 ? -0.006 : 0.006); edge = 1.0; }
  float xn = x / W;
  float side = x - fx;
  float sg = side >= 0.0 ? 1.0 : -1.0;
  float fd = -0.1 + xn * 0.25 + 0.04 * sin(x * 7.0);
  float lift, dx;
  if (sg > 0.0) { lift = 0.17 + side * 0.1; dx = 0.045; if (d - fd > 0.0) { lift += 0.06; dx += 0.015; } }
  else { lift = -0.03; dx = -0.035; }
  // hairline cracks: thin gaps without displacement in the lower plate
  float hc = d - (-0.45 + xn * 0.35 + 0.03 * sin(x * 11.0));
  if (sg < 0.0 && side < -0.08 && abs(hc) < 0.022 && edge < 0.5) d += sign(hc) * 0.022;
  float h = 0.14 * xn * xn + 0.05 * sin(x * 1.6 + t * 0.22) + 0.04 * sin(d * 2.8 - t * 0.17);
  vec3 p = vec3(x + dx, -0.2 + d * 0.48 + h + lift, -d * 0.8 + lift * 0.3);
  F f = mkF(p, edge > 0.5 ? 1.25 : (rib ? 1.08 : clamp(0.18 + (d * 0.5 + 0.5) * 0.7, 0.0, 0.95)));
  f.glint = edge * (0.5 + 0.5 * pow(max(0.0, sin(d * 6.0 - t * 1.2)), 6.0)) + (1.0 - edge) * pow(max(0.0, sin(x * 2.0 - t * 1.3 + v * 13.0)), 30.0) * 0.45;
  f.heat = edge * 0.45;
  f.fade = smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.95, u) * smoothstep(0.0, 0.06, v) * smoothstep(1.0, 0.94, v);
  return f;
}

/* 3 ORBIT: the null ring nearly face-on, inclined rings at other radii, eccentric debris and a bright core */
F fOrbit(vec4 r, vec4 r2, float t) {
  float S = min(uAspect, 1.0) * 0.95;
  if (r.x < 0.07) {
    vec3 dir = normalize(vec3(gauss(r.y, r.z), gauss(r.w, r2.x), gauss(r2.y, r2.z)) + 1e-4);
    F f = mkF(dir * 0.085 * pow(r2.w, 0.5) * S, 1.1);
    f.glint = 0.55;
    return f;
  }
  if (r.x < 0.17) {
    float a = 0.45 + r.y * 0.7;
    float e = 0.2 + r.z * 0.45;
    float M = r.w * TAU + t * 0.22 / pow(a, 1.5);
    float E = M + e * sin(M);
    E = M + e * sin(E);
    vec3 p = vec3(a * (cos(E) - e), 0.0, a * sqrt(1.0 - e * e) * sin(E));
    p = rotY(r2.x * TAU) * rotX(0.3 + r2.y * 1.2) * p;
    return mkF(p * S, 0.55 + 0.4 * r2.z);
  }
  float i = r2.x < 0.3 ? 0.0 : 1.0 + floor((r2.x - 0.3) / 0.7 * 5.0);
  float R = i < 0.5 ? 0.86 : 0.3 + i * 0.105;
  float incl = i < 0.5 ? PI * 0.5 - 0.16 : 0.35 + i * 0.47;
  float dirn = mod(i, 2.0) * 2.0 - 1.0;
  float node = i < 0.5 ? 0.32 * sin(t * 0.06) : i * 1.13 + t * 0.03 * dirn;
  float th = r.y * TAU + t * (0.3 / (1.0 + i * 0.35)) * dirn;
  float thick = i < 0.5 ? 0.03 : 0.006 * (1.0 + i * 0.2);
  vec3 p = vec3(cos(th) * (R + (r.z - 0.5) * thick), (r.w - 0.5) * thick * 0.6, sin(th) * (R + (r.z - 0.5) * thick));
  p = rotY(node) * rotX(incl) * p;
  F f = mkF(p * S, i < 0.5 ? 1.15 : clamp(0.1 + i * 0.16, 0.0, 0.95));
  f.glint = pow(max(0.0, cos(th - t * 1.1 + i)), 36.0);
  return f;
}

/* 4 LATTICE: a spherified cubic lattice turning slowly (the hidden geometry) */
F fLattice(vec4 r, vec4 r2, float t) {
  float S = min(uAspect, 1.0) * 0.8;
  float N = 4.0;
  float ax = floor(r2.x * 3.0);
  vec3 e = ax < 0.5 ? vec3(1.0, 0.0, 0.0) : (ax < 1.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0));
  vec3 g = mix(floor(r.xyz * (N + 1.0)), floor(r.xyz * N), e);
  bool node = r.w < 0.14;
  vec3 c = node ? g + (r2.yzw - 0.5) * 0.1 : g + e * r2.y;
  vec3 q = c / N * 2.0 - 1.0;
  vec3 q2 = q * q;
  vec3 sph = q * sqrt(max(vec3(0.0), 1.0 - q2.yzx * 0.5 - q2.zxy * 0.5 + q2.yzx * q2.zxy / 3.0));
  vec3 p = rotY(t * 0.07) * rotX(0.45 + 0.12 * sin(t * 0.09)) * (sph * S);
  F f = mkF(p, node ? 0.35 : 1.15);
  f.glint = node ? 0.35 : pow(max(0.0, sin(r2.y * PI * 2.0 - t * 2.2 + dot(g, vec3(1.3, 2.1, 0.7)))), 22.0);
  return f;
}

/* 5 SYMBOL (data): ring + ribbon; light travels along the ribbon and a sweep turns round the ring */
F fSymbol(vec4 r, vec4 r2, float t, vec4 d, float fit) {
  float part = d.w < 1.5 ? 1.0 : 0.0;
  vec3 p = d.xyz;
  p.y += part * 0.012 * sin(d.w * 10.0 - t * 1.4 + r.x);
  p += (r2.xyz - 0.5) * 0.006;
  F f = mkF(p * fit, part > 0.5 ? d.w : 1.15);
  float travel = fract(t * 0.21) * 1.3 - 0.15;
  f.glint = part * exp(-pow((d.w - travel) * 8.0, 2.0)) + (1.0 - part) * pow(max(0.0, cos(atan(p.y, p.x) + t * 0.6)), 24.0) * 0.55;
  return f;
}

/* 6 SITE / 7 LAYERS (data): a website; LAYERS separates its planes in depth around the site's centre */
F fSite(vec4 r, vec4 r2, float t, vec4 d, float fit, float layered) {
  vec3 p = d.xyz * fit;
  float layer = d.w;
  float sep = uSep * layered;
  if (sep > 0.0) {
    vec3 q = p - vec3(uSiteCenter, 0.0);
    q.z += (layer - 1.5) * 0.42 * sep + 0.02 * sin(t * 0.7 + layer * 1.7) * sep;
    q.y += (layer - 1.5) * 0.05 * sep;
    q = rotY(-0.62 * sep) * rotX(0.34 * sep) * q;
    p = q + vec3(uSiteCenter, 0.0);
  }
  F f = mkF(p, layer > 2.5 ? 1.15 : 0.2 + layer * 0.24);
  f.glint = pow(max(0.0, sin(p.y * 7.0 - t * 1.1 + layer)), 40.0) * 0.6;
  return f;
}

/* 8 GRAPH: real pages as nodes (clusters with a marker ring), links as streams flowing parent -> child, and the
   remaining particles as the diagnostic lattice (a gyroscopic shell) that gives them up as nodes appear */
vec3 graphNode(int i) { vec4 n = texelFetch(uGraph, ivec2(i, 0), 0); return vec3(n.x * uGraphStretch, n.y, n.z); }
/* Slots bud like cells: a slot without its own node belongs to slot/2's node, so every node and link always owns
   particles, and a new node takes them from one existing node only (assignment stays stable as the graph grows). */
int budding(int slot, int n) { for (int k = 0; k < 7; k++) { if (slot < n) break; slot /= 2; } return slot; }
F fGraph(vec4 r, vec4 r2, float t) {
  if (r.x < 0.3 && uNodeCount > 0) {
    int slot = budding(int(r.y * 48.0), uNodeCount);
    if (slot < uNodeCount) {
      vec4 n = texelFetch(uGraph, ivec2(slot, 0), 0);
      vec4 st = texelFetch(uGraph, ivec2(slot, 1), 0);
      vec3 c = vec3(n.x * uGraphStretch, n.y, n.z);
      float rad = 0.05 * n.w;
      vec3 off;
      bool ring = r2.x < 0.32;
      if (ring) { float a = r.z * TAU + t * 0.7; off = vec3(cos(a), sin(a), 0.0) * rad * 1.9; }
      else off = normalize(vec3(gauss(r.z, r.w), gauss(r2.y, r2.z), gauss(r2.w, r.z * 0.7 + 0.1)) + 1e-4) * rad * pow(r2.w, 0.33);
      float heat = 0.0;
      float sev = st.y;
      if (sev > 0.0) {
        float ang = float(slot) * 2.399 + 0.6;
        vec3 nrm = normalize(vec3(cos(ang), sin(ang), 0.35));
        float sd = dot(off, nrm) >= 0.0 ? 1.0 : -1.0;
        float open = 1.0 - exp(-st.w * 5.0);
        bool crisp = st.z > 0.75;
        float g = rad * (0.55 + 1.5 * sev) * open * (crisp ? 1.0 : 0.45 + 0.55 * r2.w);
        off += nrm * sd * g + normalize(cross(nrm, vec3(0.0, 0.0, 1.0))) * sd * g * 0.4;
        heat = sev * (crisp ? 1.0 : 0.72);
      }
      F f = mkF(c + off, ring ? 1.15 : 0.45);
      f.heat = heat;
      f.glint = st.x * (0.55 + 0.45 * sin(t * 2.6 + float(slot)));
      return f;
    }
  } else if (r.x >= 0.3 && r.x < 0.7 && uLinkCount > 0) {
    int slot = budding(int(r.y * 64.0), uLinkCount);
    if (slot < uLinkCount) {
      vec4 L = texelFetch(uGraph, ivec2(slot, 2), 0);
      vec3 a = graphNode(int(L.x)), b = graphNode(int(L.y));
      float u = fract(r.z + t * 0.16);
      vec3 ab = b - a;
      float len = length(ab);
      vec3 side = normalize(cross(ab, vec3(0.0, 0.0, 1.0)) + 1e-4);
      vec3 p = mix(a, b, u) + side * sin(PI * u) * len * 0.12 + vec3(gauss(r.w, r2.x), gauss(r2.y, r2.z), 0.0) * 0.005;
      F f = mkF(p, 0.15 + 0.55 * u);
      f.fade = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.9, u) * step(u, L.z);
      f.glint = pow(max(0.0, sin(u * PI * 3.0 - t * 3.0 + float(slot))), 16.0);
      return f;
    }
  }
  vec3 p;
  if (r2.x < 0.5) {
    float k = floor(r.y * 7.0);
    float phi = ((k + 0.5) / 7.0 - 0.5) * PI * 0.9;
    float th = r.z * TAU;
    p = vec3(cos(phi) * cos(th), sin(phi), cos(phi) * sin(th));
  } else {
    float k = floor(r.y * 10.0);
    float th = k / 10.0 * PI;
    float phi = (r.z - 0.5) * PI * 0.92;
    p = vec3(cos(phi) * cos(th), sin(phi), cos(phi) * sin(th));
  }
  p = rotY(t * 0.05) * rotX(0.38) * p * 0.94;
  p.x *= uGraphStretch;
  F f = mkF(p + (r2.yzw - 0.5) * 0.008, 1.2);
  f.fade = 0.45;
  return f;
}

/* 9 TIMELINE: a monitoring river with fourteen daily nodes; one day carries a change */
float riverY(float x, float t) { return -0.02 + 0.05 * sin(x * 1.7 + t * 0.3) + 0.025 * sin(x * 4.1 - t * 0.2); }
F fTimeline(vec4 r, vec4 r2, float t) {
  float W = uAspect * 1.15;
  if (r.x < 0.2) {
    float j = floor(r.y * 14.0);
    float cx = ((j + 0.5) / 14.0 * 2.0 - 1.0) * W * 0.92;
    float cy = riverY(cx, t);
    bool flagged = abs(j - 9.0) < 0.5;
    vec3 p;
    if (r.w < 0.25) p = vec3(cx, cy - 0.07 - r.z * 0.09, 0.0);
    else { float ang = r.z * TAU + t * 0.4; float rad = flagged ? 0.05 : 0.03; p = vec3(cx + cos(ang) * rad, cy + sin(ang) * rad, 0.0); }
    F f = mkF(p, 1.15);
    f.heat = flagged ? 0.85 : 0.0;
    f.glint = flagged ? 0.5 + 0.5 * sin(t * 2.0) : 0.15;
    return f;
  }
  float u = fract(r.y + t * 0.025);
  float x = (u * 2.0 - 1.0) * W;
  float y = riverY(x, t) + gauss(r.z, r.w) * 0.04 * (0.7 + 0.3 * sin(x * 3.0 + t));
  float z = gauss(r2.x, r2.y) * 0.18;
  F f = mkF(vec3(x, y, z), 0.1 + 0.5 * u);
  f.fade = smoothstep(0.0, 0.06, u) * smoothstep(1.0, 0.94, u);
  f.glint = pow(max(0.0, sin(x * 2.0 - t * 1.6)), 30.0);
  return f;
}

/* 10 FRAGMENTS: seven floating evidence cards (outline + content lines) */
F fFragments(vec4 r, vec4 r2, float t) {
  float c = floor(r.x * 7.0);
  vec3 h = vec3(h1(c * 3.1 + 0.4), h1(c * 7.7 + 0.2), h1(c * 1.9 + 0.9));
  vec3 center = vec3((h.x * 2.0 - 1.0) * uAspect * 0.72, (h.y * 2.0 - 1.0) * 0.55, (h.z - 0.5) * 1.0);
  center.y += 0.025 * sin(t * 0.5 + c * 1.7);
  float w = 0.3 + h1(c * 5.3) * 0.25, hh = 0.2 + h1(c * 9.1) * 0.12;
  vec2 q;
  bool outline = r.y < 0.55;
  if (outline) {
    float per = 2.0 * (w + hh);
    float s = r.z * per;
    if (s < w) q = vec2(-w * 0.5 + s, hh * 0.5);
    else if (s < w + hh) q = vec2(w * 0.5, hh * 0.5 - (s - w));
    else if (s < 2.0 * w + hh) q = vec2(w * 0.5 - (s - w - hh), -hh * 0.5);
    else q = vec2(-w * 0.5, -hh * 0.5 + (s - 2.0 * w - hh));
  } else {
    float row = floor(r.z * 4.0);
    float len = row < 0.5 ? 0.5 : 0.92 - row * 0.12;
    q = vec2(-w * 0.5 + 0.03 + r.w * (w - 0.06) * len, hh * 0.5 - 0.05 - row * hh * 0.2);
  }
  vec3 p = rotY((h.x - 0.5) * 0.7 + 0.1 * sin(t * 0.2 + c)) * rotX((h.y - 0.5) * 0.35) * vec3(q, 0.0);
  F f = mkF(center + p, outline ? 1.15 : 0.3 + c * 0.08);
  f.glint = outline ? pow(max(0.0, sin(r.z * TAU - t * 1.2 + c)), 24.0) : 0.0;
  return f;
}

/* 11 TEXT (data): glyph points; a band of light crosses the word */
F fText(vec4 r, vec4 r2, float t, vec4 d, float fit) {
  F f = mkF(d.xyz * fit + (r2.xyz - 0.5) * 0.004, 0.1 + d.w * 0.8);
  f.glint = exp(-pow((d.w - (fract(t * 0.16) * 1.6 - 0.3)) * 7.0, 2.0));
  return f;
}

/* 12 SCATTER: a deep soft cloud */
F fScatter(vec4 r, vec4 r2, float t) {
  vec3 g = vec3(gauss(r.x, r.y), gauss(r.z, r.w), gauss(r2.x, r2.y));
  vec3 p = g * vec3(uAspect * 0.62, 0.5, 0.7) + 0.04 * sin(t * 0.2 + r2.zwx * TAU);
  return mkF(p, r2.z);
}

F evalForm(int id, vec4 r, vec4 r2, float t, ivec2 ij, sampler2D data, vec4 xf) {
  F f;
  if (id == 0) f = fWaves(r, r2, t);
  else if (id == 1) f = fStreams(r, r2, t);
  else if (id == 2) f = fFracture(r, r2, t);
  else if (id == 3) f = fOrbit(r, r2, t);
  else if (id == 4) f = fLattice(r, r2, t);
  else if (id == 8) f = fGraph(r, r2, t);
  else if (id == 9) f = fTimeline(r, r2, t);
  else if (id == 10) f = fFragments(r, r2, t);
  else if (id == 12) f = fScatter(r, r2, t);
  else {
    vec4 d = texelFetch(data, ij, 0);
    if (id == 5) f = fSymbol(r, r2, t, d, xf.w);
    else if (id == 11) f = fText(r, r2, t, d, xf.w);
    else f = fSite(r, r2, t, d, xf.w, id == 7 ? 1.0 : 0.0);
  }
  f.p = f.p * xf.z + vec3(xf.xy, 0.0);
  return f;
}
`;

export const SIM_VERT = /* glsl */ `${HEADER}
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const SIM_FRAG = /* glsl */ `${HEADER}
${STAGE_UNIFORMS_GLSL}
${NOISE_GLSL}
${COMMON}
${FORMATIONS_GLSL}
uniform sampler2D uPos;
uniform sampler2D uVel;
uniform sampler2D uDataFrom;
uniform sampler2D uDataTo;
uniform int uFrom;
uniform int uTo;
uniform float uMorph;
uniform float uSpread;
uniform float uOrder;
uniform vec4 uXfFrom;
uniform vec4 uXfTo;
uniform int uMode;          // 0 step, 1 seed, 2 snap (reduced motion)
uniform float uT;
uniform float uDt;
uniform float uStiff;
uniform float uDamp;
uniform float uTurb;
uniform vec2 uCenterPx;
uniform vec2 uPtr;          // local px
uniform vec2 uPtrVel;       // px/s
uniform float uPtrAmt;
uniform float uPtrDown;
uniform float uPtrRadius;
uniform float uInspect;
uniform vec4 uFrac[6];      // centre local px, radius px, severity (0 = unused)
uniform vec4 uFracB[6];     // angle, age s, soft, 0
uniform vec4 uPulse[6];     // centre local px, age s, strength (<0 warm, 0 unused)
uniform float uBeam;        // local px y, or < -1e5 for none
uniform float uBeamAmt;
uniform vec3 uFocusPx;      // local px, amount
uniform float uScrollV;     // px/s
layout(location = 0) out vec4 oPos;
layout(location = 1) out vec4 oVel;
layout(location = 2) out vec4 oAttr;

vec3 gradWave(vec3 k, float f, float w, vec3 p, float ph) { return k * (f * w * cos(f * dot(k, p) + ph)); }
/* divergence-free turbulence: the cross product of two analytic gradient fields (sums of plane waves),
   domain-warped so it never looks periodic */
vec3 flow(vec3 p, float t) {
  p += 0.3 * sin(p.yzx * 1.6 + vec3(t * 0.19, t * 0.13, t * 0.23));
  vec3 a = gradWave(vec3(1.31, 0.71, -0.53), 1.0, 1.0, p, t * 0.23) + gradWave(vec3(-0.62, 1.17, 0.94), 1.9, 0.5, p, -t * 0.17) + gradWave(vec3(0.83, -0.95, 1.21), 3.3, 0.22, p, t * 0.29);
  vec3 b = gradWave(vec3(-1.12, 0.38, 0.91), 1.1, 1.0, p, -t * 0.21) + gradWave(vec3(0.57, 1.33, -0.71), 2.1, 0.45, p, t * 0.15) + gradWave(vec3(1.05, -0.49, -1.18), 3.7, 0.2, p, -t * 0.27);
  return cross(a, b);
}
vec3 pxToWorld(vec2 dpx, float s) { return transpose(uView) * vec3(dpx.x, -dpx.y, 0.0) / (uUnit * s); }
float ringAt(vec2 q, vec2 o, float age, float speed, float strength) {
  float dl = length(q - o);
  float rad = age * speed;
  float width = 34.0 + age * 42.0;
  return exp(-pow((dl - rad) / width, 2.0)) * exp(-age * 1.25) * strength;
}

void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  int i = ij.y * uTexW + ij.x;
  vec4 r = hash4(uint(i));
  vec4 r2 = hash4(uint(i) + 1013904223u);
  vec4 P = texelFetch(uPos, ij, 0);
  vec4 V = texelFetch(uVel, ij, 0);
  float t = uT;
  float dt = uDt;

  F f = evalForm(uTo, r, r2, t, ij, uDataTo, uXfTo);
  float m = 1.0;
  float transit = 0.0;
  if (uFrom != uTo && uMorph < 1.0) {
    F a = evalForm(uFrom, r, r2, t, ij, uDataFrom, uXfFrom);
    float d = r2.w;
    if (uOrder > 1.5) d = mix(r2.w, clamp(length(f.p.xy) / (max(uAspect, 1.0) * 1.1), 0.0, 1.0), 0.75);
    else if (uOrder > 0.5) d = mix(r2.w, clamp(f.p.x / (max(uAspect, 0.6) * 2.4) + 0.5, 0.0, 1.0), 0.75);
    m = clamp(uMorph * (1.0 + uSpread) - d * uSpread, 0.0, 1.0);
    m = m * m * (3.0 - 2.0 * m);
    transit = sin(PI * m);
    // travel on arcs, not straight lines: one coherent swirl through depth (a gesture, not a blizzard)
    vec3 ab = f.p - a.p;
    float len = length(ab);
    vec3 arc = (normalize(cross(ab, vec3(0.0, 0.0, 1.0)) + vec3(0.0, 0.0, 1e-4)) * 0.32 + vec3(0.0, 0.0, 0.22)) * len * transit;
    f.p = mix(a.p, f.p, m) + arc;
    f.tone = mix(a.tone, f.tone, m);
    f.fade = mix(a.fade, f.fade, m);
    f.heat = mix(a.heat, f.heat, m);
    f.glint = mix(a.glint, f.glint, m);
  }

  if (uMode == 1) {
    oPos = vec4(f.p, f.fade);
    oVel = vec4(0.0);
    oAttr = vec4(f.tone, f.heat, 0.0, 0.0);
    return;
  }

  vec3 q = proj(P.xyz);
  float energy = V.w * exp(-dt * 1.3);
  float warm = 0.0;
  float beamGlint = 0.0;

  // The hidden geometry: near the pointer, targets snap onto the edges of a cubic lattice.
  float dp = length(q.xy - uPtr);
  float insp = uInspect * uPtrAmt * (1.0 - uPtrDown) * exp(-pow(dp / (uPtrRadius * 1.5), 2.0)) * (1.0 - transit);
  if (insp > 0.003) {
    float cell = 0.1;
    vec3 sn = (floor(f.p / cell) + 0.5) * cell;
    float ax = floor(r2.z * 3.0);
    vec3 keep = ax < 0.5 ? vec3(1.0, 0.0, 0.0) : (ax < 1.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0));
    sn = mix(sn, f.p, keep);
    f.p = mix(f.p, sn, insp);
    f.glint = max(f.glint, insp * 0.6);
  }

  // Fractures: particles inside a region split along a line (crisp when confirmed, soft when suspected).
  vec3 target = f.p;
  for (int k = 0; k < 6; k++) {
    vec4 a = uFrac[k];
    if (a.w <= 0.0) continue;
    vec4 b = uFracB[k];
    vec2 dq = q.xy - a.xy;
    float dl = length(dq);
    float mk = 1.0 - smoothstep(a.z * 0.45, a.z * 1.15, dl);
    if (mk <= 0.0) continue;
    vec2 n = vec2(cos(b.x), sin(b.x));
    float along = dot(dq, n);
    float sd = along >= 0.0 ? 1.0 : -1.0;
    float open = 1.0 - exp(-b.y * 5.0);
    float soft = b.z;
    // the split: two plates part along the crack and shear a little; suspected splits are blurred
    float gap = (12.0 + 36.0 * a.w) * open * mk * (soft > 0.5 ? 0.35 + 0.65 * r2.y : 1.0);
    vec2 off = n * sd * gap + vec2(-n.y, n.x) * sd * gap * 0.35;
    target += pxToWorld(off, q.z);
    // warmth spreads from the crack; the lips glow
    float lip = exp(-pow(abs(along) / (gap * 0.5 + 6.0), 2.0));
    f.heat = max(f.heat, mk * a.w * (soft > 0.5 ? 0.6 : 1.0) * (0.55 + 0.45 * lip));
    f.glint = max(f.glint, lip * mk * open * (soft > 0.5 ? 0.35 : 1.0));
  }

  vec3 acc = (target - P.xyz) * uStiff * mix(1.0, 0.38, transit);
  acc += flow(P.xyz * 0.9 + vec3(0.0, 0.0, r2.x * 0.3), t) * uTurb * (1.0 + transit * 1.6 + energy * 0.8 + abs(uScrollV) * 0.0015);

  // Pointer / touch body: parts the field (repulsion + swirl), gathers a ring, drags particles along its wake;
  // pressing turns it into a gravity well. Springs rebuild the formation when it leaves.
  vec2 dpx = q.xy - uPtr;
  float dist = length(dpx) + 1e-3;
  vec2 dir = dpx / dist;
  float R = uPtrRadius;
  float hover = uPtrAmt * (1.0 - uPtrDown);
  float press = uPtrAmt * uPtrDown;
  float inner = exp(-pow(dist / (R * 0.7), 2.0));
  float ringW = exp(-pow((dist - R) / (R * 0.5), 2.0));
  vec2 fpx = dir * inner * 1500.0 * hover;
  fpx += vec2(-dir.y, dir.x) * (inner + ringW * 0.6) * 620.0 * uPtrAmt;
  fpx += dir * clamp((R - dist) / R, -1.0, 1.0) * ringW * 380.0 * hover;
  fpx -= dir * exp(-pow(dist / (R * 2.4), 2.0)) * 1700.0 * press * smoothstep(0.0, R * 0.3, dist);
  vec2 velPx = (proj(P.xyz + V.xyz * 0.02).xy - q.xy) / 0.02;
  fpx += (uPtrVel - velPx) * 2.0 * exp(-pow(dist / (R * 1.1), 2.0)) * uPtrAmt;
  acc += pxToWorld(fpx, q.z);
  acc.z -= inner * 1.3 * hover;
  energy += (inner * 0.6 + press * exp(-pow(dist / (R * 1.6), 2.0))) * dt * 1.5 * uPtrAmt;

  // Pulses (from the director) and the stage's ripples: rings that push outward and light what they cross.
  for (int k = 0; k < 6; k++) {
    vec4 pu = uPulse[k];
    if (pu.w == 0.0) continue;
    float rg = ringAt(q.xy, pu.xy, pu.z, 520.0, abs(pu.w));
    vec2 dd = q.xy - pu.xy;
    acc += pxToWorld(dd / (length(dd) + 1e-3) * rg * 1500.0, q.z);
    energy += rg * dt * 7.0;
    if (pu.w < 0.0) warm = max(warm, rg * exp(-pu.z * 1.6) * 0.7);
  }
  for (int k = 0; k < 4; k++) {
    vec4 rp = uRipples[k];
    if (rp.z < 0.0) continue;
    vec2 o = vec2(rp.x * uViewport.x, (1.0 - rp.y) * uViewport.y) - uCenterPx;
    float rg = ringAt(q.xy, o, rp.z, uViewport.y * 0.62, rp.w * 0.8);
    vec2 dd = q.xy - o;
    acc += pxToWorld(dd / (length(dd) + 1e-3) * rg * 1100.0, q.z);
    energy += rg * dt * 5.0;
  }

  // Scanning beam: manual (scroll scenes) or sweeping while a real scan runs.
  float beamY = uBeam;
  float beamAmt = uBeamAmt;
  if (uScanning > 0.01 && beamAmt < 0.01) { beamY = (fract(t * 0.32) * 2.4 - 1.2) * uUnit; beamAmt = uScanning; }
  if (beamY > -1e5 && beamAmt > 0.0) {
    float bb = exp(-pow((q.y - beamY) / 28.0, 2.0)) * beamAmt;
    energy += bb * dt * 9.0 * (1.0 + f.heat * 2.5);
    beamGlint = bb * 1.25;
  }

  // Focus: the field leans toward a focused input (the scan field).
  if (uFocusPx.z > 0.01) {
    vec2 df = uFocusPx.xy - q.xy;
    float dl = length(df) + 1e-3;
    acc += pxToWorld(df / dl * 240.0 * uFocusPx.z * exp(-dl / (uUnit * 1.6)), q.z);
    energy += uFocusPx.z * exp(-pow(dl / 160.0, 2.0)) * dt * 2.0;
  }

  // Scroll inertia: nearer particles trail more (depth parallax).
  acc.y -= uScrollV / uUnit * 0.32 * clamp(0.4 + (q.z - 0.8) * 1.6, 0.2, 1.6);

  vec3 vel = V.xyz * exp(-uDamp * dt) + acc * dt;
  float sp = length(vel);
  if (sp > 5.0) vel *= 5.0 / sp;
  vec3 pos = P.xyz + vel * dt;
  if (f.fade < 0.02 || uMode == 2) { pos = target; vel = vec3(0.0); }
  if (uMode == 2) energy = 0.0;
  oPos = vec4(pos, f.fade);
  oVel = vec4(vel, min(energy, 2.0));
  oAttr = vec4(f.tone, max(f.heat, warm * 0.85), f.glint + beamGlint * 0.8, insp);
}
`;

/* ------------------------------------------------------------------------------------------------ RENDER */

export const RENDER_VERT = /* glsl */ `${HEADER}
${STAGE_UNIFORMS_GLSL}
${NOISE_GLSL}
${COMMON}
uniform sampler2D uPos;
uniform sampler2D uVel;
uniform sampler2D uAttr;
uniform vec2 uCenterPx;
uniform float uSize;
uniform float uGlowPass;
uniform float uGlowScale;
uniform float uHalo;
uniform float uLight;
uniform float uBright;
uniform vec3 uWarmA;
uniform vec3 uWarmB;
uniform vec4 uAvoid[4];     // viewport px rects (x0, y0, x1, y1); x1 <= x0 = unused
out vec4 vColor;
out vec4 vShape;            // dash direction (px, y down), half length and core radius in sprite units
out float vHalo;

vec3 toSrgb(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  int i = gl_VertexID;
  ivec2 ij = ivec2(i % uTexW, i / uTexW);
  vec4 P = texelFetch(uPos, ij, 0);
  vec4 V = texelFetch(uVel, ij, 0);
  vec4 A = texelFetch(uAttr, ij, 0);
  vec4 r = hash4(uint(i) + 2654435761u);
  vec3 q = proj(P.xyz);
  vec2 vp = uCenterPx + q.xy;
  float s = q.z;

  float lantern = step(0.962, r.z);
  float energy = V.w + A.z * 0.9 + uEnergy * 0.25;
  if (uGlowPass > 0.5 && lantern < 0.5 && energy < 0.55) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vColor = vec4(0.0); vShape = vec4(0.0); vHalo = 0.0; return; }

  // depth: near = larger, softer, dimmer; far = small and fogged toward violet
  float nearSoft = smoothstep(1.18, 1.6, s);
  float fog = smoothstep(0.98, 0.72, s);
  float sizePx = uSize * (0.55 + 0.95 * r.x * r.x) * pow(s, 1.6) * (1.0 + lantern * 0.8) * (1.0 + nearSoft * 1.4);
  float bright = (0.18 + 0.72 * pow(r.y, 2.6)) * (1.0 + lantern * 1.1);

  // colour: palette gradient (emerald -> turquoise -> violet), ice for structure, warm for faults
  float tone = A.x;
  float tg = clamp(tone, 0.0, 1.0);
  vec3 grad = tg < 0.5 ? mix(uAuroraB, uAuroraA, tg * 2.0) : mix(uAuroraA, uAuroraC, (tg - 0.5) * 2.0);
  vec3 ice = mix(uAuroraD, vec3(1.0), 0.3);
  float iceW = max(smoothstep(0.98, 1.12, tone), A.w * 0.9);
  vec3 col = mix(grad, ice, iceW);
  col = mix(col, col.gbr, (r.w - 0.5) * 0.12);
  float heat = A.y;
  vec3 warm = mix(uWarmA, uWarmB, smoothstep(0.35, 0.95, heat));
  col = mix(col, warm, smoothstep(0.05, 0.5, heat));

  float alpha = bright * P.w * uBright;
  alpha *= 1.0 - nearSoft * 0.55;
  alpha *= 1.0 - fog * 0.55;
  alpha *= 1.0 + energy * 0.9;
  if (uLight > 0.5) {
    // Pearl: ink-like spectral motes with normal blending (additive light is invisible on pearl)
    vec3 ink = mix(grad, vec3(0.0, 0.06, 0.075), 0.42);
    col = mix(ink, vec3(0.2, 0.27, 0.31), iceW * 0.85);
    col = mix(col, warm * 0.8, smoothstep(0.05, 0.5, heat));
    col = mix(col, uAuroraC * 0.45, fog * 0.4);
    alpha = clamp(alpha * 1.15, 0.0, 0.94);
    sizePx *= 1.1;
  } else {
    col = mix(col, uAuroraC * 0.8, fog * 0.45);
    col += ice * min(energy, 1.5) * 0.35;
  }

  // the field thins out behind text
  for (int k = 0; k < 4; k++) {
    vec4 b = uAvoid[k];
    if (b.z <= b.x) continue;
    vec2 dd = max(vec2(b.x, b.y) - vp, vp - vec2(b.z, b.w));
    float outside = length(max(dd, 0.0));
    alpha *= mix(0.2, 1.0, smoothstep(0.0, 36.0, outside));
  }

  // velocity-aligned dash (motion is legible in a still frame)
  vec3 vv = uView * V.xyz;
  vec2 sv = vec2(vv.x, -vv.y) * s * uUnit;
  float speed = length(sv);
  float dash = min(speed * 0.03, sizePx * 3.0);
  vec2 dir = speed > 1.0 ? sv / speed : vec2(1.0, 0.0);
  alpha *= sizePx / (sizePx + dash * 0.5);

  sizePx *= 1.0 + min(energy, 1.5) * 0.3;
  float halo = uHalo * lantern * (uLight > 0.5 ? 0.0 : 1.0);
  float glowMul = 1.0;
  if (uGlowPass > 0.5) {
    sizePx *= 1.6;
    glowMul = uGlowScale;
    alpha = bright * (0.6 + energy * 0.8) * P.w * uBright * (1.0 - fog * 0.6);
    halo = 0.0;
  }
  float sprite = (sizePx + dash) * (1.0 + halo * 4.0);
  float px = sprite * uDpr * glowMul;
  if (px < 1.6) { alpha *= (px / 1.6) * (px / 1.6); px = 1.6; }
  gl_PointSize = px;
  vec2 ndc = vec2(vp.x / uViewport.x * 2.0 - 1.0, 1.0 - vp.y / uViewport.y * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  vColor = vec4(toSrgb(col), clamp(alpha, 0.0, 2.5));
  vShape = vec4(dir, 0.5 * dash / sprite, max(0.5 * sizePx / sprite, 0.02));
  vHalo = halo;
}
`;

export const RENDER_FRAG = /* glsl */ `${HEADER}
in vec4 vColor;
in vec4 vShape;
in float vHalo;
out vec4 outColor;
void main() {
  vec2 pc = gl_PointCoord - 0.5;
  float along = clamp(dot(pc, vShape.xy), -vShape.z, vShape.z);
  float d = length(pc - vShape.xy * along);
  float rc = vShape.w;
  float a = exp(-d * d / (rc * rc * 0.45));
  if (vHalo > 0.0) a += exp(-d * d / 0.04) * 0.1 * vHalo;
  a *= vColor.a;
  if (a < 0.003) discard;
  outColor = vec4(vColor.rgb * a, a);
}
`;
