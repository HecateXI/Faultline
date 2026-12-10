/**
 * PLACEHOLDER aurora field (order 0). Proves the stage: shared uniforms, reduced-resolution rendering, section
 * palettes, pointer/focus/scroll/ripple/scan/theme inputs and the luminance budget. The Aurora engine replaces
 * it (register yours in ../default-layers.ts under the same id 'aurora').
 *
 * Look: three curtains of light hang across the upper sky; their lower edges are sharp and bright, rays rise
 * from them and fade into violet; a faint horizon glow returns from below. Nocturne adds light to obsidian under
 * a luminance ceiling (body text keeps >= 4.5:1); Pearl tints pearl white with pale spectral light above a
 * luminance floor.
 */
import * as THREE from 'three';
import { AURORA_GLSL, NOISE_GLSL, STAGE_UNIFORMS_GLSL } from '../glsl';
import type { StageContext, StageFrame, StageLayer, TierSettings } from '../types';

const FRAG = /* glsl */ `
${STAGE_UNIFORMS_GLSL}
${NOISE_GLSL}
${AURORA_GLSL}
uniform int uOctaves;
uniform vec3 uDarkBg;
uniform vec3 uDarkDeep;
uniform vec3 uLightBg;
uniform vec3 uLightDeep;
uniform float uDarkCeiling;
uniform float uLightFloor;
varying vec2 vUv;

vec3 toSrgb(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 uv = vUv;
  float aspect = uViewport.x / max(uViewport.y, 1.0);
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = uTime;
  float sc = uScroll / max(uViewport.y, 1.0);
  // The sky turns slowly with scroll (parallax, never a jump)
  p += vec2(sc * 0.035, sc * 0.05);
  vec2 pp = vec2(uPointer.x * aspect, uPointer.y);
  vec2 dp = p - pp;
  float pd2 = dot(dp, dp);
  // Curtains lean toward the cursor
  p.x -= dp.x * 0.10 * uPointerActive * exp(-pd2 * 5.0);

  vec3 field = vec3(0.0);
  float strength = 0.0;
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    float yc = auroraCurtainY(p.x, t, k);
    float dy = p.y - yc;
    float above = max(dy, 0.0);
    // crisp lower edge, light rising and fading fast, a faint long tail
    float edge = smoothstep(-0.010, 0.010, dy);
    float body = exp(-above * (8.5 - k * 2.5)) + 0.16 * exp(-above * 2.0);
    // striations: fine in x, stretched in y, leaning slightly, slowly sliding
    float rx = p.x + above * (0.22 - 0.1 * k);
    float n = fbm(vec3(rx * (26.0 - k * 8.0) + k * 13.0, above * 1.2 - t * 0.02, t * 0.04 + k * 4.0), uOctaves);
    float rays = smoothstep(0.38, 0.86, n);
    // light travels along the curtain: bright segments separated by darkness
    float seg = smoothstep(0.38, 0.80, vnoise(vec3(p.x * 2.1 - t * 0.06 + k * 9.0, k * 3.0, t * 0.02)));
    seg = mix(0.06, 1.0, seg);
    float c = edge * body * (0.12 + 1.25 * rays) * seg * (k == 0.0 ? 1.0 : 0.55);
    float rim = exp(-pow(dy / 0.010, 2.0)) * seg * seg * (k == 0.0 ? 1.0 : 0.45);
    vec3 low = mix(uAuroraB, uAuroraA, 0.55 + 0.45 * k);
    vec3 col = mix(low, uAuroraC, smoothstep(0.02, 0.26, above + 0.06 * k));
    field += col * c + mix(uAuroraA, uAuroraD, 0.4) * rim * 0.9;
    strength += c + rim * 0.9;
  }
  // Light returning from the horizon: a breath, not a blob
  float horizon = exp(-uv.y * 7.0) * (0.035 + 0.02 * sin(p.x * 1.7 + t * 0.03));
  field += mix(uAuroraB, uAuroraA, uv.x) * horizon;
  strength += horizon;
  // Pointer: light gathers toward the cursor
  float gather = uPointerActive * exp(-pd2 * 16.0);
  field += mix(uAuroraA, uAuroraD, 0.5) * gather * 0.30;
  strength += gather * 0.3;
  // Focused input: soft illumination behind it
  if (uFocus > 0.001) {
    vec2 fc = vec2((uFocusRect.x + uFocusRect.z * 0.5) * aspect, uFocusRect.y + uFocusRect.w * 0.5);
    vec2 fh = vec2(uFocusRect.z * aspect, uFocusRect.w) * 0.5 + 0.06;
    vec2 q = abs(vec2(uv.x * aspect, uv.y) - fc) / fh;
    float f = exp(-dot(q, q) * 1.4) * uFocus;
    field += uAuroraA * f * 0.35;
    strength += f * 0.35;
  }
  // Scanning: a band of light descends through the field
  if (uScanning > 0.001) {
    float band = exp(-pow((uv.y - (1.0 - fract(t * 0.14))) * 28.0, 2.0)) * uScanning;
    field += uAuroraD * band * 0.35;
    strength += band * 0.35;
  }
  // Energy ripples (button press, scan start)
  for (int i = 0; i < 4; i++) {
    vec4 r = uRipples[i];
    if (r.z < 0.0) continue;
    vec2 o = vec2(r.x * aspect, r.y);
    float d = length(vec2(uv.x * aspect, uv.y) - o);
    float ring = exp(-pow((d - r.z * 0.62) * 16.0, 2.0)) * exp(-r.z * 1.5) * r.w;
    field += mix(uAuroraD, uAuroraA, 0.4) * ring * 0.45;
    strength += ring * 0.45;
  }
  // Finding: a warm spectral disturbance passes once
  float fpulse = exp(-uFinding.x * 1.6) * uFinding.y * uFinding.z;
  if (fpulse > 0.001) {
    float d = length(vec2(uv.x * aspect, uv.y) - vec2(0.5 * aspect, 0.55));
    float ring = exp(-pow((d - uFinding.x * 0.5) * 9.0, 2.0)) * fpulse;
    field += vec3(1.0, 0.36, 0.24) * ring * 0.25;
    strength += ring * 0.25;
  }
  float energy = 1.0 + uEnergy * 0.6;
  float calm = 1.0 - 0.55 * uCalm;
  field *= energy * calm;
  strength *= energy * calm;

  // Theme wave: a ring of light crosses the interface once
  float waveRing = 0.0;
  if (uWave.z < 1.0) {
    vec2 o = vec2(uWave.x * aspect, uWave.y);
    float d = length(vec2(uv.x * aspect, uv.y) - o);
    float r = uWave.z * (aspect + 1.2);
    waveRing = exp(-pow((d - r) * 7.0, 2.0)) * (1.0 - uWave.z);
  }

  // Nocturne: add light to obsidian, keep below the ceiling (soft knee)
  vec3 darkBase = mix(uDarkDeep, uDarkBg, smoothstep(-0.1, 0.9, uv.y));
  darkBase += uAuroraC * 0.004 * smoothstep(0.4, 1.0, uv.y);
  darkBase *= 1.0 - 0.35 * smoothstep(0.45, 1.25, length((uv - 0.5) * vec2(aspect, 1.0)));
  vec3 dark = darkBase + field * 0.085 + uAuroraD * waveRing * 0.08;
  float L = luma(dark);
  float knee = uDarkCeiling * 0.55;
  if (L > knee) {
    float over = L - knee;
    float Lc = knee + (uDarkCeiling - knee) * (1.0 - exp(-over / max(uDarkCeiling - knee, 1e-4)));
    dark *= Lc / L;
  }

  // Pearl: pale spectral tints on pearl white, never darker than the floor
  vec3 lightBase = mix(uLightDeep, uLightBg, smoothstep(-0.2, 0.7, uv.y));
  float amt = clamp(strength * 0.5, 0.0, 0.42);
  vec3 tint = normalize(field + 1e-4) * 1.25;
  tint = mix(vec3(1.0), clamp(tint, 0.0, 1.0), 0.7);
  vec3 light = lightBase * mix(vec3(1.0), tint, amt);
  light += vec3(0.75, 0.95, 1.0) * waveRing * 0.06;
  float Ll = luma(light);
  if (Ll < uLightFloor) light = mix(light, lightBase, clamp((uLightFloor - Ll) / max(luma(lightBase) - Ll, 1e-4), 0.0, 1.0));

  vec3 col = mix(dark, light, uThemeMix);
  gl_FragColor = vec4(toSrgb(col), 1.0);
}
`;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Read a theme's variable values without touching the page theme (a detached probe in that theme). */
function readThemeVars(theme: 'dark' | 'light', names: string[]): string[] {
  const probe = document.createElement('div');
  probe.setAttribute('data-theme', theme);
  probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const out = names.map((n) => cs.getPropertyValue(n).trim());
  probe.remove();
  return out;
}

export function createAuroraPlaceholder(): StageLayer {
  let ctx: StageContext;
  let material: THREE.ShaderMaterial;
  let mesh: THREE.Mesh;
  let rt: THREE.WebGLRenderTarget;
  const colors = { darkBg: new THREE.Color(), darkDeep: new THREE.Color(), lightBg: new THREE.Color(), lightDeep: new THREE.Color() };

  const readColors = () => {
    const [dBg, dDeep, dCeil] = readThemeVars('dark', ['--bg', '--bg-deep', '--aurora-ceiling']);
    const [lBg, lDeep, lFloor] = readThemeVars('light', ['--bg', '--bg-deep', '--aurora-floor']);
    colors.darkBg.setStyle(dBg || '#05080b'); colors.darkDeep.setStyle(dDeep || '#020305');
    colors.lightBg.setStyle(lBg || '#f3f6f6'); colors.lightDeep.setStyle(lDeep || '#e6eef0');
    return { ceiling: parseFloat(dCeil) || 0.06, floor: parseFloat(lFloor) || 0.7 };
  };

  return {
    id: 'aurora',
    order: 0,
    modes: ['full', 'calm'],
    async init(c) {
      ctx = c;
      const { ceiling, floor } = readColors();
      material = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          ...ctx.uniforms,
          uOctaves: { value: ctx.tier.octaves },
          uDarkBg: { value: colors.darkBg }, uDarkDeep: { value: colors.darkDeep },
          uLightBg: { value: colors.lightBg }, uLightDeep: { value: colors.lightDeep },
          uDarkCeiling: { value: ceiling }, uLightFloor: { value: floor },
        },
        depthTest: false, depthWrite: false,
      });
      mesh = ctx.fullscreen(material);
      rt = ctx.renderTarget(ctx.tier.renderScale);
      await ctx.compile(mesh);
    },
    setTier(tier: TierSettings) {
      material.uniforms.uOctaves.value = tier.octaves;
      rt.dispose();
      rt = ctx.renderTarget(tier.renderScale);
    },
    render(frame: StageFrame) {
      if (frame.pass !== 'color') return;
      const r = ctx.renderer;
      r.setRenderTarget(rt);
      ctx.draw(mesh);
      r.setRenderTarget(null);
      ctx.blit(rt.texture, { blending: 'opaque', dither: true });
    },
    dispose() {
      material?.dispose();
      rt?.dispose();
    },
  };
}
