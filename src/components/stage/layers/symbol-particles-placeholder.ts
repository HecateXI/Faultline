/**
 * PLACEHOLDER particle layer (order 150): the Nullora symbol formed from points, anchored to a DOM element.
 * Proves the stage's particle path: tier-driven counts, anchors (paused offscreen), the glow pass, pointer
 * repulsion with spring-smoothed input, ripples, scan events and both themes. The Particle engine replaces it
 * with GPGPU simulation (inertia, turbulence, reconstruction, formations); keep the same idea: streams of
 * light that assemble into the mark.
 *
 * Usage (client component):
 *   const ref = useRef<HTMLDivElement>(null);
 *   useStageLayer(() => import('@/components/stage/layers/symbol-particles-placeholder')
 *     .then((m) => m.createSymbolParticles(ref.current!)), []);
 *   return <div ref={ref} style={{ aspectRatio: '1' }} />;
 */
import * as THREE from 'three';
import { sampleSymbol } from '@/components/brand/symbol-geometry';
import { NOISE_GLSL, STAGE_UNIFORMS_GLSL } from '../glsl';
import type { StageContext, StageFrame, StageLayer, TierSettings } from '../types';

const VERT = /* glsl */ `
${STAGE_UNIFORMS_GLSL}
${NOISE_GLSL}
attribute vec3 aPos;
attribute vec4 aInfo; // part, along, across, seed
uniform vec2 uCenter;
uniform float uRadius;
uniform float uSize;
uniform float uAssemble;
uniform float uGlowPass;
uniform float uLight;
varying vec3 vColor;
varying float vAlpha;

float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }

void main() {
  float part = aInfo.x, along = aInfo.y, across = aInfo.z, seed = aInfo.w;
  float t = uTime;
  vec3 p = aPos;
  // The ribbon breathes like a curtain; light travels along it
  float travel = sin(along * 10.0 - t * 1.4 + seed * 3.0);
  p.y += part * 0.010 * travel;
  // Ambient flow (stateless curl of the noise field)
  vec2 flow = curl2(vec3(p.xy * 1.7, t * 0.07 + seed * 0.1)) * 0.006;
  // Streams: before assembly, particles sit on long arcs around the mark and flow in
  float ang = seed * 6.2831 + t * 0.05;
  vec2 far = vec2(cos(ang), sin(ang)) * (2.2 + h1(seed * 3.1) * 1.6) + vec2(-0.8, 0.0);
  float a = smoothstep(0.0, 1.0, clamp(uAssemble * 1.25 - h1(seed * 7.7) * 0.25, 0.0, 1.0));
  p.xy = mix(far, p.xy + flow, a);
  // Finding: the ring fractures briefly along its stroke
  float fpulse = exp(-uFinding.x * 1.8) * uFinding.y;
  p.xy += (1.0 - part) * normalize(p.xy + 1e-4) * across * 0.05 * fpulse;

  vec2 px = uCenter + vec2(p.x, -p.y) * uRadius;
  // Pointer repulsion (proximity), with a little swirl so it reads as fluid
  vec2 ptr = vec2(uPointer.x, 1.0 - uPointer.y) * uViewport;
  vec2 d = px - ptr;
  float dist = length(d);
  float infl = exp(-pow(dist / (uRadius * 0.42), 2.0)) * uPointerActive;
  vec2 dir = d / max(dist, 1.0);
  px += (dir * 0.32 + vec2(-dir.y, dir.x) * 0.12) * uRadius * infl;
  // Ripples push outward as they pass
  for (int i = 0; i < 4; i++) {
    vec4 r = uRipples[i];
    if (r.z < 0.0) continue;
    vec2 o = vec2(r.x, 1.0 - r.y) * uViewport;
    vec2 rd = px - o;
    float rl = length(rd);
    float ring = exp(-pow((rl - r.z * uViewport.y * 0.62) / (uRadius * 0.18), 2.0)) * exp(-r.z * 1.4) * r.w;
    px += rd / max(rl, 1.0) * ring * uRadius * 0.10;
  }

  vec2 ndc = vec2(px.x / uViewport.x * 2.0 - 1.0, 1.0 - px.y / uViewport.y * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  float depth = 0.65 + p.z * 1.8 + h1(seed * 5.3) * 0.5;
  float bright = h1(seed * 11.0);
  float big = step(0.93, bright);
  gl_PointSize = uSize * uDpr * depth * (1.0 + big * 1.6) * (1.0 + 0.6 * uEnergy);

  vec3 ribbon = along < 0.5 ? mix(uAuroraB, uAuroraA, along * 2.0) : mix(uAuroraA, uAuroraC, (along - 0.5) * 2.0);
  vec3 ring = mix(uAuroraD, vec3(1.0), 0.35);
  vec3 col = mix(ring, ribbon, part);
  col = mix(col, vec3(1.0, 0.42, 0.32), (1.0 - part) * fpulse * 0.8);
  float tw = 0.6 + 0.4 * sin(t * (1.0 + bright * 2.0) + seed * 40.0);
  float alpha = (0.55 + 0.45 * tw) * (0.45 + 0.55 * a) * (1.0 - infl * 0.35) * (1.0 + big * 0.6);
  if (uLight > 0.5) { col = col * 0.42; alpha *= 0.85; }
  // Glow pass: only the bright few bloom
  if (uGlowPass > 0.5) { alpha *= big * 1.6 + 0.12 * part; }
  vColor = col;
  vAlpha = alpha;
}
`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float m = smoothstep(0.5, 0.0, d);
  m *= m;
  if (m < 0.01) discard;
  vec3 col = pow(max(vColor, 0.0), vec3(1.0 / 2.2));
  float a = m * vAlpha;
  // Premultiplied: additive in Nocturne (light adds), normal blending in Pearl (ink-like motes)
  gl_FragColor = vec4(col * a, a);
}
`;

export function createSymbolParticles(anchor: Element): StageLayer {
  let ctx: StageContext;
  let points: THREE.Points;
  let geometry: THREE.BufferGeometry;
  let material: THREE.ShaderMaterial;
  let assemble = 0;
  let started = -1;

  const build = (tier: TierSettings) => {
    geometry?.dispose();
    const count = Math.max(3200, Math.min(14000, Math.round(tier.particles * 0.14)));
    const s = sampleSymbol(count, { seed: 20261210, edgeBias: 0.3 });
    const info = new Float32Array(s.count * 4);
    for (let i = 0; i < s.count; i++) {
      info[i * 4] = s.part[i]; info[i * 4 + 1] = s.along[i]; info[i * 4 + 2] = s.across[i]; info[i * 4 + 3] = (i * 0.61803398875) % 1;
    }
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('aPos', new THREE.BufferAttribute(s.positions.subarray(0, s.count * 3), 3));
    geometry.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
    // Points need a position attribute for three's draw count
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.count * 3), 3));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    if (points) points.geometry = geometry;
    return s.count;
  };

  const layer: StageLayer & { count: number } = {
    id: 'symbol-particles',
    order: 150,
    glow: true,
    anchor,
    count: 0,
    async init(c) {
      ctx = c;
      layer.count = build(ctx.tier);
      material = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG,
        uniforms: {
          ...ctx.uniforms,
          uCenter: { value: new THREE.Vector2() }, uRadius: { value: 100 }, uSize: { value: 2.2 },
          uAssemble: { value: 0 }, uGlowPass: { value: 0 }, uLight: { value: 0 },
        },
        transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
      });
      points = new THREE.Points(geometry, material);
      points.frustumCulled = false;
      await ctx.compile(points);
    },
    setTier(tier) { layer.count = build(tier); },
    update(f: StageFrame) {
      const r = anchor.getBoundingClientRect();
      const u = material.uniforms;
      (u.uCenter.value as THREE.Vector2).set(r.left + r.width / 2, r.top + r.height / 2);
      u.uRadius.value = Math.min(r.width, r.height) * 0.42;
      u.uSize.value = Math.max(2.2, Math.min(3.6, u.uRadius.value / 55)) * (layer.count < 6000 ? 1.15 : 1);
      if (started < 0) started = f.time;
      assemble = f.reducedMotion ? 1 : Math.min(1, (f.time - started) / 2.4);
      u.uAssemble.value = assemble;
      const light = f.theme === 'light';
      u.uLight.value = light ? 1 : 0;
      material.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      if (!f.reducedMotion && assemble < 1) ctx.requestRender();
    },
    render(f: StageFrame) {
      material.uniforms.uGlowPass.value = f.pass === 'glow' ? 1 : 0;
      if (f.pass === 'glow' && f.theme === 'light') return;
      ctx.draw(points);
    },
    dispose() {
      geometry?.dispose();
      material?.dispose();
    },
  };
  return layer;
}
