/**
 * Stage contracts. Type-only module: importing it pulls in no runtime code (no three.js), so React components
 * can type their layer factories without loading the engine. The engine and layers import three themselves.
 * Full documentation with examples: src/components/stage/README.md.
 */
import type { WebGLRenderer, IUniform, Texture, WebGLRenderTarget, ShaderMaterial, Mesh } from 'three';
import type { StageBus, StageInput } from './bus';
import type { TierSettings } from './quality';

export type { TierName, TierSettings } from './quality';
export type { StageEventMap, StageEventName } from './bus';

/** full = marketing (everything). calm = app, report, onboarding (dim, slow, no glow, 24 fps cap). off = poster only. */
export type StageMode = 'full' | 'calm' | 'off';

/**
 * Shared uniforms. The engine updates the `.value` of these objects every frame; spread them into your
 * ShaderMaterial (`uniforms: { ...ctx.uniforms, uMine: { value: 1 } }`) and they stay live. GLSL declarations
 * for all of them: `STAGE_UNIFORMS_GLSL` in ./glsl.
 */
export interface StageUniforms {
  [name: string]: IUniform;
  /** Seconds since the stage started (frozen under reduced motion). */
  uTime: IUniform<number>;
  /** Seconds since the previous frame (clamped to 1/15). 0 under reduced motion. */
  uDelta: IUniform<number>;
  /** Drawing-buffer size in device pixels (vec2). */
  uResolution: IUniform<{ x: number; y: number }>;
  /** Viewport size in CSS pixels (vec2). */
  uViewport: IUniform<{ x: number; y: number }>;
  /** Effective device-pixel ratio after the tier cap. */
  uDpr: IUniform<number>;
  /** Spring-smoothed pointer in UV space (0..1, y up) (vec2). */
  uPointer: IUniform<{ x: number; y: number }>;
  /** Smoothed pointer velocity in UV per second (vec2). */
  uPointerVel: IUniform<{ x: number; y: number }>;
  /** 0..1: how present the pointer is (eases in on movement/touch, out after ~2.5 s idle or when it leaves). */
  uPointerActive: IUniform<number>;
  /** Document scroll in CSS px, its velocity (px/s, smoothed) and progress (0..1 of the scrollable height). */
  uScroll: IUniform<number>;
  uScrollVel: IUniform<number>;
  uScrollProgress: IUniform<number>;
  /** 0 = Nocturne (dark), 1 = Pearl (light). Switches in the same frame as the DOM (never cross-fades through grey). */
  uThemeMix: IUniform<number>;
  /** Theme-switch illumination wave: xy = origin (UV), z = progress 0..1 (1 = idle). (vec3) */
  uWave: IUniform<{ x: number; y: number; z: number }>;
  /** Active section palette (linear RGB vec3), cross-faded over 1.2 s when the active data-aurora section changes. */
  uAuroraA: IUniform<{ r: number; g: number; b: number }>;
  uAuroraB: IUniform<{ r: number; g: number; b: number }>;
  uAuroraC: IUniform<{ r: number; g: number; b: number }>;
  uAuroraD: IUniform<{ r: number; g: number; b: number }>;
  /** Page background (current and previous theme) in linear RGB. */
  uBg: IUniform<{ r: number; g: number; b: number }>;
  uBgPrev: IUniform<{ r: number; g: number; b: number }>;
  /** Field intensity multiplier (--aurora-intensity) and luminance ceiling (dark) / floor (light). */
  uIntensity: IUniform<number>;
  uCeiling: IUniform<number>;
  uFloor: IUniform<number>;
  /** Scan energy 0..1: rises on scan:start / scan:page / scan:finding, decays while idle. */
  uEnergy: IUniform<number>;
  /** 1 while a scan is running (between scan:start and scan:done/scan:error). */
  uScanning: IUniform<number>;
  /** Last finding pulse: x = seconds since, y = severity 0..1 (low..critical), z = 1 confirmed / 0.5 suspected. */
  uFinding: IUniform<{ x: number; y: number; z: number }>;
  /** Focused element rect in UV (x, y, w, h; y up) and how focused (0..1, eased). */
  uFocusRect: IUniform<{ x: number; y: number; z: number; w: number }>;
  uFocus: IUniform<number>;
  /** Up to 4 energy ripples: xy = origin UV, z = age s (<0 = unused), w = strength. */
  uRipples: IUniform<Array<{ x: number; y: number; z: number; w: number }>>;
  /** 0 full .. 1 calm (eased). */
  uCalm: IUniform<number>;
  /** 1 under prefers-reduced-motion. */
  uReduced: IUniform<number>;
  /** Tier index: 0 low, 1 medium, 2 high, 3 ultra. */
  uQuality: IUniform<number>;
}

/** Per-frame state handed to layers. Read-only by convention. */
export interface StageFrame {
  time: number;
  delta: number;
  frame: number;
  /** CSS px */
  width: number;
  height: number;
  dpr: number;
  tier: TierSettings;
  mode: StageMode;
  reducedMotion: boolean;
  theme: 'dark' | 'light';
  /** Smoothed pointer in CSS px (x right, y down) plus UV (0..1, y up) and velocity in px/s. */
  pointer: { x: number; y: number; u: number; v: number; vx: number; vy: number; active: number; down: boolean; kind: 'mouse' | 'touch' | 'pen' | 'none' };
  scroll: { y: number; vy: number; progress: number };
  energy: number;
  /** Which pass is being rendered (set by the engine before calling render). */
  pass: 'color' | 'glow';
}

export interface StageSize { width: number; height: number; dpr: number; bufferWidth: number; bufferHeight: number }

/** What a layer receives once, in init(). */
export interface StageContext {
  renderer: WebGLRenderer;
  uniforms: StageUniforms;
  bus: StageBus;
  input: StageInput;
  /** Current tier (also passed to setTier on change). */
  tier: TierSettings;
  size: StageSize;
  reducedMotion: boolean;
  /** Ask for a frame (needed under reduced motion and in paused modes, where the stage renders on demand). */
  requestRender(): void;
  /** A full-screen triangle with your material and its own camera. Render with ctx.draw(mesh). */
  fullscreen(material: ShaderMaterial): Mesh;
  /** Compile an object's programs off the main thread where supported (KHR_parallel_shader_compile). Await it in init. */
  compile(object: import('three').Object3D): Promise<void>;
  /** Draw an object (mesh/points/scene) with the stage's shared orthographic camera (-1..1 clip space). */
  draw(object: import('three').Object3D): void;
  /** A render target that follows the stage size times `scale` (0..1). Disposed with the stage. */
  renderTarget(scale: number, opts?: { depth?: boolean; type?: 'byte' | 'half' }): WebGLRenderTarget;
  /** Draw a texture over the whole screen: blending 'normal' | 'additive' | 'opaque'. Optional dithering. */
  blit(texture: Texture, opts?: { blending?: 'normal' | 'additive' | 'opaque'; opacity?: number; dither?: boolean }): void;
}

/**
 * A layer. Plain object (or class instance). The stage calls, in order: init (once, may be async), then per
 * frame update (if visible) and render (if visible, once per pass), resize on size change, setTier on tier
 * change, dispose (unmount, route change, context loss). Keep allocations out of update/render.
 */
export interface StageLayer {
  readonly id: string;
  /** Compositing order, low first. Bands: 0-99 atmosphere (aurora), 100-199 scenes (particles), 200-299 overlays. */
  readonly order: number;
  /** Also rendered into the shared glow buffer (reduced resolution, blurred, added on top). */
  readonly glow?: boolean;
  /** Visibility gate: the layer is skipped while this element is offscreen (IntersectionObserver, 25 % margin). */
  anchor?: Element | null;
  /** Modes the layer runs in. Default ['full']. The aurora runs in ['full', 'calm']. */
  readonly modes?: StageMode[];
  init(ctx: StageContext): void | Promise<void>;
  update?(frame: StageFrame): void;
  /** Draw with ctx.draw / renderer.render. In the 'glow' pass draw only what should bloom. */
  render(frame: StageFrame): void;
  resize?(size: StageSize): void;
  setTier?(tier: TierSettings): void;
  dispose(): void;
}

/** Factory accepted by useStageLayer / registerStageLayer: may be async so layer code can be split out. */
export type StageLayerFactory = () => StageLayer | Promise<StageLayer>;
