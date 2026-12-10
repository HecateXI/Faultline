/**
 * Fault Field engine: vanilla three.js + custom GLSL, imperative API. Client only; import it dynamically
 * (`await import('./engine')`) so three.js stays out of the first-load bundle. The React wrapper is
 * fault-field.tsx; the API is documented in README.md.
 *
 * CPU work per frame is a few springs and tweens and one uniform upload; all particle motion is in the
 * vertex shader. The engine never touches the DOM outside its own canvas: the wrapper wires pointer,
 * scroll, theme, resize and visibility events to the methods below.
 */
import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, OneFactor, OneMinusSrcAlphaFactor,
  PerspectiveCamera, Points, Scene, ShaderMaterial, Sphere, Vector2, Vector3, Vector4, WebGLRenderer,
} from 'three';
import type { Severity } from '@/engine/types';
import { clamp, createSpring, EASE, SPRING, type SpringConfig } from '@/lib/motion';
import { readFieldColors, type FieldColors } from './colors';
import { BLOCK, CAMERA, buildParticles, cameraPosition, faultX, generateCracks, LIGHT, type ParticleBuffers } from './geometry';
import { FRAGMENT, MAX_FINDINGS, MAX_PULSES, VERTEX } from './shaders';
import { chooseTier, lowerTier, readDeviceHints, SOFTWARE_RENDERER, TIERS, type TierName } from './tiers';

export type FieldState = 'idle' | 'inspect' | 'scanning' | 'resolving' | 'found';
export type FieldSeverity = Severity;

export interface FieldStats {
  tier: TierName;
  points: number;
  generated: number;
  dpr: number;
  /** Median JS time per frame (update + render submission), ms, over the last window. */
  jsMs: number;
  /** Median frame interval, ms, over the last window. */
  frameMs: number;
  drawCalls: number;
  frames: number;
  renderer: string;
}

export interface FaultFieldOptions {
  /** Element the canvas is appended to (it fills it). */
  container: HTMLElement;
  /** Element whose CSS variables define the palette (default: container). */
  colorSource?: Element;
  /** Force a starting tier (default: chosen from the device). */
  tier?: TierName;
  /** Lower the tier on sustained slow frames (default true). */
  adaptive?: boolean;
  /** Reduced motion: no loops; every change renders a single still frame. */
  reducedMotion?: boolean;
  /** Abort while the geometry is being built. */
  signal?: AbortSignal;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onTierChange?: (tier: TierName) => void;
  /** Frames stay slow even at the lowest tier: the wrapper may fall back to the still. */
  onTooSlow?: () => void;
  onStateChange?: (state: FieldState) => void;
}

/* ------------------------------------------------------------------ easing + tweens */

function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) { const e = sx(t) - x; const d = dx(t); if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break; t -= e / d; }
    return sy(clamp(t));
  };
}
const ease = {
  standard: bezier(...EASE.standard),
  reconstruct: bezier(...EASE.reconstruct),
  fracture: bezier(...EASE.fracture),
  settle: bezier(...EASE.settle),
  linear: (t: number) => t,
};

class Tweened {
  value: number;
  private from = 0; private to = 0; private start = 0; private dur = 0; private fn: (t: number) => number = ease.linear;
  private done: (() => void) | null = null;
  active = false;
  constructor(v: number) { this.value = v; }
  go(to: number, ms: number, fn: (t: number) => number, now: number, onDone?: () => void) {
    this.from = this.value; this.to = to; this.start = now; this.dur = Math.max(ms / 1000, 0.0001); this.fn = fn; this.active = true; this.done = onDone ?? null;
  }
  snap(v: number) { this.value = v; this.active = false; this.done = null; }
  update(now: number) {
    if (!this.active) return;
    const t = clamp((now - this.start) / this.dur);
    this.value = this.from + (this.to - this.from) * this.fn(t);
    if (t >= 1) { this.active = false; const d = this.done; this.done = null; d?.(); }
  }
}

const CAMERA_SPRING: SpringConfig = { stiffness: 26, damping: 10 };
const LENS_RADIUS = 0.46;
const SEVERITY_INDEX: Record<FieldSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/* ------------------------------------------------------------------ engine */

export class FaultFieldEngine {
  /** True if this browser can create a WebGL2 context. */
  static isSupported(): boolean {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2');
      const ok = !!gl;
      (gl?.getExtension('WEBGL_lose_context'))?.loseContext();
      return ok;
    } catch { return false; }
  }

  /** Build geometry (spread over several tasks), create the renderer and draw the first frame. */
  static async create(opts: FaultFieldOptions): Promise<FaultFieldEngine> {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
    const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false, stencil: false, depth: false });
    let rendererName = '';
    try {
      const gl = renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      rendererName = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    } catch { /* ignore */ }
    const hints = readDeviceHints();
    hints.software = SOFTWARE_RENDERER.test(rendererName);
    const auto = chooseTier(hints);
    const tier: TierName = opts.tier ?? (auto === 'static' ? 's' : auto);
    const yieldTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
    let data: ParticleBuffers;
    try {
      data = await buildParticles({ count: TIERS[tier].count, rows: TIERS[tier].rows }, async () => {
        await yieldTask();
        if (opts.signal?.aborted) throw new DOMException('aborted', 'AbortError');
      });
      if (opts.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    } catch (e) {
      renderer.dispose();
      renderer.forceContextLoss();
      throw e;
    }
    const engine = new FaultFieldEngine(opts, canvas, renderer, data, tier, rendererName);
    if (!engine.programOk()) {
      engine.dispose();
      throw new Error('Fault Field shader program failed to compile or link');
    }
    return engine;
  }

  readonly canvas: HTMLCanvasElement;
  private readonly opts: FaultFieldOptions;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private geometry: BufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly points: Points;
  private generatedTier: TierName;
  private rebuilding: Promise<void> | null = null;
  private readonly rendererName: string;
  private currentTier: TierName;
  private drawn: number;
  private colors: FieldColors | null = null;

  private _state: FieldState = 'idle';
  private disposed = false;
  private lost = false;
  private running = false;
  private reduced: boolean;
  private raf = 0;
  private lastNow = 0;
  private clock = 0;

  // Pointer (world xz, spring-smoothed) and lens strength (heavy spring).
  private pointerClient: { x: number; y: number } | null = null;
  private readonly px = createSpring(0, SPRING.gentle);
  private readonly pz = createSpring(0, SPRING.gentle);
  private readonly strength = createSpring(0, SPRING.heavy);
  private readonly inspect = createSpring(0, SPRING.gentle);
  private readonly wave = createSpring(1, SPRING.gentle);
  private readonly open = createSpring(0, SPRING.heavy);
  private readonly hot = createSpring(0, SPRING.gentle);
  private readonly filled = createSpring(0, SPRING.numeric);
  private readonly camYaw = createSpring(0, CAMERA_SPRING);
  private readonly camPitch = createSpring(0, CAMERA_SPRING);
  private readonly camDist = createSpring(0, CAMERA_SPRING);
  private scroll = 0;
  private scrollSmooth = 0;

  private readonly brk = new Tweened(0);
  private readonly reform = new Tweened(0);
  private readonly scan = new Tweened(0);
  private readonly beamOn = new Tweened(0);
  private readonly headOn = new Tweened(0);
  private beamStart = 0;
  private progress: number | null = null;
  private nextBreak = 9;
  private breaking = false;

  private readonly pulses: Vector4[] = Array.from({ length: MAX_PULSES }, () => new Vector4(0, 0, -10, 0));
  private pulseIndex = 0;
  private readonly findings: Vector4[] = Array.from({ length: MAX_FINDINGS }, () => new Vector4(0, 0, 0, -1));
  private findingCount = 0;
  private readonly findingSpots: Array<{ x: number; z: number; used: boolean }>;
  private worstSeverity = 4;

  // Frame statistics and the adaptive probe.
  private readonly intervals: number[] = [];
  private readonly jsTimes: number[] = [];
  private framesSinceStart = 0;
  private frames = 0;
  private slowWindows = 0;
  private lastStats = { jsMs: 0, frameMs: 0 };
  private readonly v3 = new Vector3();
  private readonly v2 = new Vector2();

  private constructor(opts: FaultFieldOptions, canvas: HTMLCanvasElement, renderer: WebGLRenderer, data: ParticleBuffers, tier: TierName, rendererName: string) {
    this.opts = opts;
    this.canvas = canvas;
    this.renderer = renderer;
    this.generatedTier = tier;
    this.currentTier = tier;
    this.rendererName = rendererName;
    this.reduced = !!opts.reducedMotion;
    this.drawn = data.count;

    renderer.setClearColor(0x000000, 0);
    this.camera = new PerspectiveCamera(CAMERA.fov, 1.6, CAMERA.near, CAMERA.far);

    const g = makeGeometry(data);
    this.geometry = g;

    const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: OneFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
      uniforms: {
        uTime: { value: 0 }, uPointer: { value: v3() }, uPointerStrength: { value: 0 }, uLensRadius: { value: LENS_RADIUS },
        uWave: { value: 0 }, uOpen: { value: 0 }, uBreak: { value: 0 }, uReform: { value: 0 }, uScan: { value: 0 },
        uBeam: { value: 0 }, uBeamOn: { value: 0 }, uFilled: { value: 0 }, uHead: { value: 0 }, uHeadOn: { value: 0 },
        uInspect: { value: 0 }, uSplit: { value: 0 }, uHot: { value: 0 },
        uPulse: { value: this.pulses }, uFind: { value: this.findings },
        uPointScale: { value: 400 }, uViewH: { value: 600 }, uLenScale: { value: 1 }, uDots: { value: 1 }, uSize: { value: 0.0125 }, uAspect: { value: 1.6 }, uDensity: { value: 0.5 },
        uInk: { value: new Vector4(0.07, 0.08, 0.09, 0.7) }, uSteel: { value: v3(0.54, 0.57, 0.61) }, uBeamColor: { value: v3(0, 0.6, 0.7) },
        uFracture: { value: v3() }, uHotColor: { value: v3(0.77, 0.16, 0.11) },
        uSpectral: { value: [v3(), v3(), v3(), v3(), v3()] }, uSev: { value: [v3(), v3(), v3(), v3()] },
        uDark: { value: 0 }, uLight: { value: v3(LIGHT[0], LIGHT[1], LIGHT[2]) }, uFog: { value: new Vector2(CAMERA.distance - 1.6, CAMERA.distance + 1.9) },
      },
    });
    this.points = new Points(g, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    // Findings appear on the hidden hairline cracks (they were there all along; the scan finds them).
    this.findingSpots = generateCracks(20261210 % 97).filter((_, i) => i % 2 === 0).map((s) => ({ x: (s.ax + s.bx) / 2, z: (s.az + s.bz) / 2, used: false }));

    canvas.addEventListener('webglcontextlost', this.onLost, false);
    canvas.addEventListener('webglcontextrestored', this.onRestored, false);
    opts.container.appendChild(canvas);
    this.applyTierUniforms();
    this.refreshColors();
    this.resize();
    if (this.reduced) this.snapAll();
    this.renderFrame(1 / 60);
  }

  /* ---------------------------------------------------------------- public API */

  get state(): FieldState { return this._state; }
  get tier(): TierName { return this.currentTier; }
  get isRunning(): boolean { return this.running; }

  /** Start or stop the render loop (the wrapper gates it on visibility and viewport). */
  setRunning(on: boolean) {
    if (this.disposed || this.lost) return;
    if (on === this.running) return;
    this.running = on;
    if (on && !this.reduced) {
      this.lastNow = 0;
      this.framesSinceStart = 0;
      this.intervals.length = 0;
      this.raf = requestAnimationFrame(this.frame);
    } else if (!on && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  /** Reduced motion: stop loops; each change renders one still frame. */
  setReducedMotion(reduced: boolean) {
    if (reduced === this.reduced) return;
    this.reduced = reduced;
    if (reduced) { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; this.snapAll(); this.requestStill(); }
    else if (this.running) { this.running = false; this.setRunning(true); }
  }

  setState(next: FieldState) {
    if (this.disposed || next === this._state) return;
    const now = this.clock;
    const prev = this._state;
    this._state = next;
    switch (next) {
      case 'idle':
        this.scan.go(0, 900, ease.settle, now);
        this.beamOn.go(0, 420, ease.standard, now);
        this.headOn.go(0, 420, ease.standard, now);
        if (this.reform.value > 0) this.reform.go(0, 1600, ease.reconstruct, now);
        this.hot.target = 0; this.open.target = 0;
        this.nextBreak = now + 8;
        break;
      case 'inspect':
        break;
      case 'scanning':
        this.breaking = false;
        this.brk.go(0, 420, ease.reconstruct, now);
        this.reform.go(0, 900, ease.settle, now);
        this.scan.go(1, 900, ease.settle, now);
        this.beamOn.go(1, 600, ease.standard, now);
        this.headOn.go(1, 600, ease.standard, now);
        if (prev !== 'scanning') this.beamStart = now;
        this.hot.target = 0; this.open.target = 0;
        break;
      case 'resolving':
        this.beamOn.go(0, 420, ease.standard, now);
        this.headOn.go(0, 900, ease.standard, now);
        this.scan.go(0, 900, ease.settle, now);
        this.reform.go(1, 1600, ease.reconstruct, now, () => { if (this._state === 'resolving') this.setState('found'); });
        break;
      case 'found':
        this.reform.go(1, 600, ease.reconstruct, now);
        this.scan.go(0, 420, ease.settle, now);
        this.beamOn.go(0, 420, ease.standard, now);
        this.headOn.go(0, 420, ease.standard, now);
        this.hot.target = this.worstSeverity <= 1 ? 1 : 0;
        this.open.target = this.findingCount > 0 ? 0.35 : 0;
        break;
    }
    this.opts.onStateChange?.(next);
    if (this.reduced) { this.snapAll(); this.requestStill(); }
  }

  /** Pointer in client (CSS pixel) coordinates. Touch callers pass the touch point while it is down. */
  setPointer(clientX: number, clientY: number) {
    const wasActive = this.pointerClient !== null;
    this.pointerClient = { x: clientX, y: clientY };
    if (!wasActive && this.strength.value < 0.05) {
      const hit = this.raycast(clientX, clientY);
      if (hit) { this.px.snap(hit.x); this.pz.snap(hit.z); }
    }
  }

  clearPointer() { this.pointerClient = null; }

  /** Hero scroll progress 0 (in place) .. 1 (scrolled away): the camera tilts and the plates split. */
  setScroll(p: number) { this.scroll = clamp(p); if (this.reduced) this.requestStill(); }

  /** A ring wave from a point (client coordinates) or from the fault. Cracks flash as it passes. */
  pulseFracture(at?: { x: number; y: number } | null, strength = 1) {
    if (this.disposed || this.reduced) return;
    let x = faultX(0.62), z = 0.62;
    if (at) {
      const hit = this.raycast(at.x, at.y, true);
      if (hit) { x = hit.x; z = hit.z; }
    }
    const p = this.pulses[this.pulseIndex];
    p.set(x, z, this.clock, clamp(strength, 0, 1.5));
    this.pulseIndex = (this.pulseIndex + 1) % MAX_PULSES;
  }

  /** Enter the scanning state: the surface orders itself, a diagnostic beam sweeps, the fault is traced. */
  beginScan() {
    this.progress = null;
    this.filled.snap(0);
    this.clearFindings();
    this.setState('scanning');
    this.pulseFracture(null, 0.8);
  }

  /** Real progress 0..1 drives the trace along the fault (never smoothed past the value); null = indeterminate. */
  setScanProgress(p: number | null) {
    this.progress = p === null || !Number.isFinite(p) ? null : clamp(p);
    if (this.progress !== null && this.progress >= this.filled.target) this.filled.target = this.progress;
    if (this.reduced) { this.filled.snap(this.filled.target); this.requestStill(); }
  }

  /** A finding: a hairline fracture in the severity colour, placed on a hidden crack near the beam. */
  addFinding(severity: FieldSeverity) {
    if (this.disposed) return;
    const idx = this.findingCount % MAX_FINDINGS;
    const beamX = this.beamX();
    let best = -1, bestD = 1e9;
    this.findingSpots.forEach((s, i) => { if (!s.used) { const d = Math.abs(s.x - beamX); if (d < bestD) { bestD = d; best = i; } } });
    let x: number, z: number;
    if (best >= 0) { const s = this.findingSpots[best]; s.used = true; x = s.x; z = s.z; }
    else { x = (Math.random() - 0.5) * BLOCK.width * 0.8; z = (Math.random() - 0.5) * BLOCK.depth * 0.8; }
    this.findings[idx].set(x, z, SEVERITY_INDEX[severity] ?? 3, this.reduced ? this.clock - 10 : this.clock);
    this.findingCount++;
    this.worstSeverity = Math.min(this.worstSeverity, SEVERITY_INDEX[severity] ?? 3);
    if (this.reduced) this.requestStill();
  }

  clearFindings() {
    this.findings.forEach((f) => f.set(0, 0, 0, -1));
    this.findingSpots.forEach((s) => { s.used = false; });
    this.findingCount = 0;
    this.worstSeverity = 4;
  }

  /** Reconstruct into order (the report replaces the canvas afterwards). Ends in 'found'. */
  resolve() { this.setState('resolving'); }

  /** Back to the resting sculpture. */
  reset() { this.clearFindings(); this.progress = null; this.filled.snap(0); this.setState('idle'); }

  /** Re-read the palette from CSS variables (call on the `fl-theme` event). */
  refreshColors() {
    if (this.disposed) return;
    const c = readFieldColors(this.opts.colorSource ?? this.opts.container);
    this.colors = c;
    const u = this.material.uniforms;
    (u.uInk.value as Vector4).set(c.ink[0], c.ink[1], c.ink[2], c.ink[3]);
    (u.uSteel.value as Vector3).set(...c.steel);
    (u.uBeamColor.value as Vector3).set(...c.beam);
    (u.uFracture.value as Vector3).set(...c.fracture);
    (u.uHotColor.value as Vector3).set(...c.hot);
    (u.uSpectral.value as Vector3[]).forEach((v, i) => v.set(...c.spectral[i]));
    (u.uSev.value as Vector3[]).forEach((v, i) => v.set(...c.severity[i]));
    u.uDark.value = c.dark ? 1 : 0;
    this.applyTierUniforms();
    this.requestStill();
  }

  /** Match the canvas to its container (call from a ResizeObserver). */
  resize() {
    if (this.disposed) return;
    const w = Math.max(1, this.opts.container.clientWidth), h = Math.max(1, this.opts.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TIERS[this.currentTier].dpr));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.material.uniforms.uAspect.value = w / h;
    this.updatePointScale();
    this.requestStill();
  }

  stats(): FieldStats {
    return {
      tier: this.currentTier, points: this.drawn, generated: this.geometry.getAttribute('position').count,
      dpr: this.renderer.getPixelRatio(), jsMs: this.lastStats.jsMs, frameMs: this.lastStats.frameMs,
      drawCalls: this.renderer.info.render.calls, frames: this.frames, renderer: this.rendererName,
    };
  }

  /** Release everything: loop, listeners, GPU buffers, program, context. The canvas is removed. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.canvas.removeEventListener('webglcontextlost', this.onLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored, false);
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }

  /* ---------------------------------------------------------------- internals */

  /** After the first render: did three compile and link our program? (Diagnostics exist only on failure.) */
  private programOk(): boolean {
    try {
      const props = this.renderer.properties.get(this.material) as { currentProgram?: { diagnostics?: { runnable: boolean } } };
      const program = props.currentProgram;
      if (!program) return false;
      return !program.diagnostics || program.diagnostics.runnable;
    } catch { return false; }
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.opts.onContextLost?.();
  };

  private onRestored = () => {
    if (this.disposed) return;
    this.lost = false;
    this.resize();
    this.renderFrame(1 / 60);
    if (this.running && !this.reduced) { this.running = false; this.setRunning(true); }
    this.opts.onContextRestored?.();
  };

  private stillPending = false;
  /** Render one frame soon (for changes while paused or under reduced motion). */
  private requestStill() {
    if (this.disposed || this.lost || this.stillPending || (this.running && !this.reduced)) return;
    this.stillPending = true;
    requestAnimationFrame(() => { this.stillPending = false; if (!this.disposed && !this.lost) this.renderFrame(0); });
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (!this.running || this.disposed || this.lost || this.reduced) return;
    const interval = this.lastNow ? now - this.lastNow : 16.7;
    this.lastNow = now;
    const t0 = performance.now();
    this.renderFrame(Math.min(interval / 1000, 1 / 15));
    const js = performance.now() - t0;
    this.record(interval, js);
    if (this.running) this.raf = requestAnimationFrame(this.frame);
  };

  private record(interval: number, js: number) {
    this.frames++;
    this.framesSinceStart++;
    if (this.framesSinceStart <= 24) return; // warm-up: shader compile, first uploads
    this.intervals.push(interval);
    this.jsTimes.push(js);
    if (this.intervals.length < 60) return;
    const median = (a: number[]) => a.slice().sort((x, y) => x - y)[a.length >> 1];
    const frameMs = median(this.intervals), jsMs = median(this.jsTimes);
    this.lastStats = { frameMs, jsMs };
    this.intervals.length = 0;
    this.jsTimes.length = 0;
    if (this.opts.adaptive === false || document.visibilityState !== 'visible') return;
    if (frameMs > 22) {
      const lower = lowerTier(this.currentTier);
      if (lower) {
        // Relieve the GPU at once (draw a subset), then rebuild the particles for the lower tier so its
        // lines are engraved properly (a random subset would break them into dashes).
        this.currentTier = lower; this.applyTierUniforms(); this.resize(); this.opts.onTierChange?.(lower);
        this.framesSinceStart = 0; this.slowWindows = 0;
        this.rebuild();
      }
      else if (frameMs > 40 && ++this.slowWindows >= 2) this.opts.onTooSlow?.();
    } else this.slowWindows = 0;
  }

  /** Rebuild the particle buffers for the current tier (over several tasks) and swap them in. */
  private rebuild() {
    if (this.rebuilding || this.disposed || this.generatedTier === this.currentTier) return;
    const tier = this.currentTier;
    const run = async () => {
      const data = await buildParticles({ count: TIERS[tier].count, rows: TIERS[tier].rows }, async () => {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        if (this.disposed) throw new DOMException('aborted', 'AbortError');
      });
      if (this.disposed) return;
      const old = this.geometry;
      this.geometry = makeGeometry(data);
      this.points.geometry = this.geometry;
      this.generatedTier = tier;
      old.dispose();
      this.applyTierUniforms();
      this.requestStill();
    };
    this.rebuilding = run().catch(() => undefined).finally(() => {
      this.rebuilding = null;
      // The probe may have stepped down again meanwhile.
      if (!this.disposed && this.generatedTier !== this.currentTier) this.rebuild();
    });
  }

  private applyTierUniforms() {
    const gen = TIERS[this.generatedTier], cur = TIERS[this.currentTier];
    this.drawn = Math.min(gen.count, cur.count);
    this.geometry.setDrawRange(0, this.drawn);
    const u = this.material.uniforms;
    u.uSize.value = 0.0118 * cur.size;
    // Lines keep their tone at every tier (the shader normalises dash overlap, and a lower tier draws
    // longer dashes: uLenScale). Dots (stipple) thin out with the count: compensate part of that.
    u.uLenScale.value = gen.count / this.drawn;
    u.uDensity.value = this.colors?.dark ? 0.95 : 0.9;
    u.uDots.value = 0.62 * Math.pow(64_000 / this.drawn, 0.12);
  }

  private updatePointScale() {
    const h = this.renderer.getDrawingBufferSize(this.v2).y;
    this.material.uniforms.uPointScale.value = h * this.camera.projectionMatrix.elements[5] * 0.5;
    this.material.uniforms.uViewH.value = h;
  }

  private snapAll() {
    this.wave.snap(0);
    this.brk.snap(0);
    this.breaking = false;
    for (const t of [this.reform, this.scan, this.beamOn, this.headOn]) t.update(1e9);
    this.strength.snap(0);
    this.open.snap(this.open.target);
    this.hot.snap(this.hot.target);
    this.filled.snap(this.filled.target);
  }

  private beamX() {
    const period = 2.9;
    const t = ((this.clock - this.beamStart) % period) / period;
    return -2.05 + 4.1 * t;
  }

  /** Intersect the pointer ray with the surface plane y = 0 (world). */
  private raycast(clientX: number, clientY: number, clampToBlock = false): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const origin = this.camera.position;
    const dir = this.v3.set(nx, ny, 0.5).unproject(this.camera).sub(origin).normalize();
    if (dir.y > -1e-4) return null;
    const t = -origin.y / dir.y;
    let x = origin.x + dir.x * t, z = origin.z + dir.z * t;
    if (clampToBlock) { x = clamp(x, -BLOCK.width / 2, BLOCK.width / 2); z = clamp(z, -BLOCK.depth / 2, BLOCK.depth / 2); }
    return { x, z };
  }

  private renderFrame(dt: number) {
    const motion = !this.reduced;
    if (motion) this.clock += dt;
    const now = this.clock;
    const u = this.material.uniforms;

    // Camera: scroll tilts the view down onto the surface; scanning looks more from above.
    this.scrollSmooth += (this.scroll - this.scrollSmooth) * (motion ? Math.min(1, dt * 9) : 1);
    const s = this.scrollSmooth;
    const scanning = this._state === 'scanning';
    this.camYaw.target = s * 7 + (scanning ? -7 : 0);
    this.camPitch.target = s * 13 + (scanning ? 13 : 0);
    this.camDist.target = s * 0.5 + (scanning ? 0.25 : 0);
    const drift = motion ? Math.sin(now * 0.05) * 0.9 : 0;
    if (motion) { this.camYaw.step(dt); this.camPitch.step(dt); this.camDist.step(dt); }
    else { this.camYaw.snap(this.camYaw.target); this.camPitch.snap(this.camPitch.target); this.camDist.snap(this.camDist.target); }
    const pos = cameraPosition(CAMERA.yaw + this.camYaw.value + drift, CAMERA.pitch + this.camPitch.value, CAMERA.distance + this.camDist.value);
    this.camera.position.set(pos[0], pos[1], pos[2]);
    this.camera.lookAt(CAMERA.target[0], CAMERA.target[1], CAMERA.target[2]);
    this.camera.updateMatrixWorld();

    // Pointer lens.
    if (this.pointerClient && motion) {
      const hit = this.raycast(this.pointerClient.x, this.pointerClient.y);
      if (hit) {
        this.px.target = hit.x; this.pz.target = hit.z;
        const ox = Math.max(Math.abs(hit.x) - BLOCK.width / 2, 0), oz = Math.max(Math.abs(hit.z) - BLOCK.depth / 2, 0);
        const outside = Math.hypot(ox, oz);
        this.strength.target = (1 - clamp((outside - 0.05) / 0.6)) * (scanning ? 0.35 : 1);
      } else this.strength.target = 0;
    } else this.strength.target = 0;

    // State-driven targets.
    const idleLike = this._state === 'idle' || this._state === 'inspect';
    this.inspect.target = this._state === 'inspect' ? 1 : 0;
    this.wave.target = motion ? (idleLike ? (this._state === 'inspect' ? 0.55 : 1) * (1 - s * 0.85) : 0.15) : 0;

    // Periodic subtle break-apart and seamless reconstruction (idle only, not while the visitor is inspecting).
    if (motion && this._state === 'idle' && !this.pointerClient && !this.breaking && now >= this.nextBreak && s < 0.2) {
      this.breaking = true;
      this.brk.go(0.26, 760, ease.fracture, now, () => {
        setTimeout(() => {
          if (this.disposed) return;
          this.brk.go(0, 1600, ease.reconstruct, this.clock, () => { this.breaking = false; this.nextBreak = this.clock + 15 + Math.random() * 7; });
        }, 600);
      });
    }
    if (!idleLike && this.breaking) { this.breaking = false; this.brk.go(0, 600, ease.reconstruct, now); }

    if (motion) {
      for (const sp of [this.px, this.pz, this.strength, this.inspect, this.wave, this.open, this.hot, this.filled]) sp.step(dt);
    }
    for (const t of [this.brk, this.reform, this.scan, this.beamOn, this.headOn]) t.update(now);

    // Beam and trace.
    const beamPos = (this.beamX() + 2.05) / 4.1;
    let head = this.filled.value, headOn = this.headOn.value;
    if (this.progress === null) { head = ((now - this.beamStart) % 3.6) / 3.6; headOn *= 0.55; }

    u.uTime.value = now;
    (u.uPointer.value as Vector3).set(this.px.value, 0, this.pz.value);
    u.uPointerStrength.value = Math.max(0, this.strength.value);
    u.uWave.value = 0.016 * this.wave.value;
    u.uOpen.value = this.open.value;
    u.uBreak.value = this.brk.value;
    u.uReform.value = this.reform.value;
    u.uScan.value = this.scan.value;
    u.uBeam.value = beamPos;
    u.uBeamOn.value = this.beamOn.value * (motion ? 1 : 0);
    u.uFilled.value = this.filled.value;
    u.uHead.value = head;
    u.uHeadOn.value = headOn;
    u.uInspect.value = this.inspect.value;
    u.uSplit.value = s * s;
    u.uHot.value = this.hot.value;
    this.updatePointScale();
    this.renderer.render(this.scene, this.camera);
  }
}

function makeGeometry(data: ParticleBuffers): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(data.position, 3));
  g.setAttribute('aTarget', new BufferAttribute(data.target, 3));
  g.setAttribute('normal', new BufferAttribute(data.normal, 3));
  g.setAttribute('aFault', new BufferAttribute(data.fault, 4));
  g.setAttribute('aCrack', new BufferAttribute(data.crack, 4));
  g.setAttribute('aCell', new BufferAttribute(data.cell, 4));
  g.setAttribute('aMisc', new BufferAttribute(data.misc, 4));
  g.setAttribute('aLen', new BufferAttribute(data.len, 1));
  g.boundingSphere = new Sphere(new Vector3(0, 0, 0), 4);
  return g;
}

/** Convenience: create an engine if WebGL2 is available, else null. */
export async function createFaultField(opts: FaultFieldOptions): Promise<FaultFieldEngine | null> {
  if (!FaultFieldEngine.isSupported()) return null;
  return FaultFieldEngine.create(opts);
}
