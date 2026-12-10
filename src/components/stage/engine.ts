/**
 * The Stage engine: one WebGL2 context (three.js WebGLRenderer) for every full-page effect. Loaded lazily by
 * the Stage controller (./controller) after first paint; never import this from server code.
 *
 * Per frame: read input (bus) -> smooth it (springs) -> update shared uniforms -> layers.update -> clear ->
 * layers.render (color pass, by order) -> glow layers.render into the glow buffer -> blur -> add.
 * Also: quality tier + governor, DPR cap, pause on hidden tab / mode off, on-demand rendering under reduced
 * motion, anchors (layers paused offscreen), section palettes, theme wave, context-loss recovery, disposal.
 */
import * as THREE from 'three';
import { clamp } from '@/lib/motion';
import { emitStageEvent, onStageEvent, stageBus, stageInput } from './bus';
import { fullscreenTriangle, GlowPass } from './glow';
import { FrameGovernor, TIERS, chooseTier, lowerTier, readEnvironment, type TierName, type TierSettings } from './quality';
import type { StageContext, StageFrame, StageLayer, StageLayerFactory, StageMode, StageSize, StageUniforms } from './types';

type V2 = THREE.Vector2; type V3 = THREE.Vector3; type V4 = THREE.Vector4;

interface Entry {
  key: number;
  factory: StageLayerFactory;
  layer: StageLayer | null;
  status: 'loading' | 'ready' | 'failed' | 'removed';
  visible: boolean;
  observer?: IntersectionObserver;
  observed?: Element | null;
}

export interface EngineInfo {
  tier: TierName;
  reason: string;
  gpu: string;
  dpr: number;
  bufferWidth: number;
  bufferHeight: number;
  layers: string[];
  /** Smoothed frame interval (ms) and smoothed JS cost of update+render (ms). */
  frameMs: number;
  jsMs: number;
  frames: number;
  mode: StageMode;
  reducedMotion: boolean;
  glow: boolean;
}

export interface EngineOptions {
  container: HTMLElement;
  mode: StageMode;
  /** Disable the governor (testing: ?governor=off). */
  governor: boolean;
  onReady(info: EngineInfo): void;
  /** Static fallback from now on (no WebGL2, tier dropped to static, repeated context loss). */
  onStatic(reason: string): void;
}

const PALETTE_VARS = ['--aurora-a', '--aurora-b', '--aurora-c', '--aurora-d'] as const;

function readColor(style: CSSStyleDeclaration, name: string, fallback: string, out: THREE.Color) {
  const v = style.getPropertyValue(name).trim();
  try { out.setStyle(v || fallback); } catch { out.setStyle(fallback); }
  return out;
}

export class StageEngine {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly uniforms: StageUniforms;
  private readonly entries: Entry[] = [];
  private nextKey = 1;
  private tier: TierSettings;
  private reason: string;
  private readonly gpu: string;
  private mode: StageMode;
  private readonly governor: FrameGovernor | null;
  private glow: GlowPass | null = null;
  private readonly tri = fullscreenTriangle();
  private readonly orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private readonly blitMat: THREE.ShaderMaterial;
  private readonly blitMesh: THREE.Mesh;
  private readonly targets: Array<{ rt: THREE.WebGLRenderTarget; scale: number }> = [];
  private size: StageSize = { width: 1, height: 1, dpr: 1, bufferWidth: 1, bufferHeight: 1 };
  private raf = 0;
  private running = false;
  private disposed = false;
  private lost = false;
  private lossCount = 0;
  private dirty = true;
  private lastNow = 0;
  private startNow = 0;
  private time = 0;
  private frameCount = 0;
  private jsEma = 0;
  private intervalEma = 0;
  private lastVersion = -1;
  private readonly cleanups: Array<() => void> = [];
  private readonly ctx: StageContext;
  // smoothed input state
  private px = 0.5; private py = 0.5; private pvx = 0; private pvy = 0; private pActive = 0;
  private pxPx = 0; private pyPx = 0;
  private scrollVel = 0; private lastScroll = 0;
  private themeMix = 0; private theme: 'dark' | 'light' = 'dark';
  private calm = 0;
  private energy = 0; private scanning = false;
  private focusAmt = 0;
  private waveStart = -1;
  private paletteFrom = [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()];
  private paletteTo = [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()];
  private paletteT = 1; private paletteDur = 1.2;
  private activeSection: Element | null = null;
  private sectionObserver: IntersectionObserver | null = null;
  private sectionMutation: MutationObserver | null = null;
  private rescanTimer = 0;
  private readonly visibleSections = new Set<Element>();
  private readonly onReady: EngineOptions['onReady'];
  private readonly onStatic: EngineOptions['onStatic'];
  private readyFired = false;

  /** Returns null when WebGL2 is unavailable (the caller keeps the poster). */
  static create(opts: EngineOptions): StageEngine | null {
    const canvas = document.createElement('canvas');
    canvas.className = 'stage-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: false });
    if (!gl) { opts.onStatic('no WebGL2'); return null; }
    let gpu = '';
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    } catch { /* masked */ }
    const choice = chooseTier(readEnvironment(gpu, true));
    if (choice.tier === 'static') { opts.onStatic(choice.reason); return null; }
    try {
      return new StageEngine(canvas, gl, gpu, choice.tier, choice.reason, opts);
    } catch (e) {
      opts.onStatic(`renderer failed: ${(e as Error).message}`);
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, gpu: string, tier: TierName, reason: string, opts: EngineOptions) {
    this.canvas = canvas;
    this.gpu = gpu;
    this.tier = TIERS[tier];
    this.reason = reason;
    this.mode = opts.mode;
    this.onReady = opts.onReady;
    this.onStatic = opts.onStatic;
    this.governor = opts.governor ? new FrameGovernor() : null;
    this.renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // layers write display-ready values themselves
    this.uniforms = {
      uTime: { value: 0 }, uDelta: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) }, uViewport: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) }, uPointerVel: { value: new THREE.Vector2() }, uPointerActive: { value: 0 },
      uScroll: { value: 0 }, uScrollVel: { value: 0 }, uScrollProgress: { value: 0 },
      uThemeMix: { value: 0 }, uWave: { value: new THREE.Vector3(0.9, 0.95, 1) },
      uAuroraA: { value: new THREE.Color() }, uAuroraB: { value: new THREE.Color() }, uAuroraC: { value: new THREE.Color() }, uAuroraD: { value: new THREE.Color() },
      uBg: { value: new THREE.Color() }, uBgPrev: { value: new THREE.Color() },
      uIntensity: { value: 1 }, uCeiling: { value: 0.06 }, uFloor: { value: 0 },
      uEnergy: { value: 0 }, uScanning: { value: 0 }, uFinding: { value: new THREE.Vector3(99, 0, 0) },
      uFocusRect: { value: new THREE.Vector4(0, 0, 0, 0) }, uFocus: { value: 0 },
      uRipples: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -1, 0)) },
      uCalm: { value: this.mode === 'calm' ? 1 : 0 }, uReduced: { value: 0 }, uQuality: { value: this.tier.level },
    } as unknown as StageUniforms;
    this.calm = this.mode === 'calm' ? 1 : 0;

    this.blitMat = new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform sampler2D tMap; uniform float uOpacity; uniform float uDither; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ vec4 c = texture2D(tMap, vUv); c.rgb += (h(gl_FragCoord.xy) - 0.5) / 255.0 * uDither * 1.5; gl_FragColor = c * uOpacity; }`,
      uniforms: { tMap: { value: null }, uOpacity: { value: 1 }, uDither: { value: 1 } },
      depthTest: false, depthWrite: false, transparent: true,
    });
    this.blitMesh = new THREE.Mesh(this.tri, this.blitMat);
    this.blitMesh.frustumCulled = false;

    const engine = this;
    this.ctx = {
      renderer: this.renderer,
      uniforms: this.uniforms,
      bus: stageBus,
      input: stageInput,
      get tier() { return engine.tier; },
      get size() { return engine.size; },
      get reducedMotion() { return stageInput.reducedMotion; },
      requestRender: () => this.requestRender(),
      fullscreen: (material) => { const m = new THREE.Mesh(this.tri, material); m.frustumCulled = false; return m; },
      draw: (object) => { this.renderer.render(object, this.orthoCam); },
      compile: async (object) => {
        // Without KHR_parallel_shader_compile three would only warn; programs then compile on first draw.
        if (!this.renderer.extensions.has('KHR_parallel_shader_compile')) return;
        try { await this.renderer.compileAsync(object, this.orthoCam); } catch { /* compiled lazily on first draw */ }
      },
      renderTarget: (scale, o) => {
        const rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: !!o?.depth, stencilBuffer: false, type: o?.type === 'half' ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        const entry = { rt, scale };
        this.targets.push(entry);
        rt.addEventListener('dispose', () => { const i = this.targets.indexOf(entry); if (i >= 0) this.targets.splice(i, 1); });
        this.sizeTarget(rt, scale);
        return rt;
      },
      blit: (texture, o) => {
        this.blitMat.uniforms.tMap.value = texture;
        this.blitMat.uniforms.uOpacity.value = o?.opacity ?? 1;
        this.blitMat.uniforms.uDither.value = o?.dither === false ? 0 : 1;
        const b = o?.blending ?? 'normal';
        this.blitMat.blending = b === 'additive' ? THREE.AdditiveBlending : b === 'opaque' ? THREE.NoBlending : THREE.NormalBlending;
        this.blitMat.premultipliedAlpha = b === 'normal';
        this.renderer.render(this.blitMesh, this.orthoCam);
      },
    };

    opts.container.insertBefore(canvas, opts.container.querySelector('.stage-grain'));
    this.readTheme(true);
    this.resize(true);
    this.configureGlow();
    this.attach();
    this.scanSections();
    this.startNow = performance.now();
    this.start();
  }

  /* ---------------------------------------------------------------- public API */

  addLayer(factory: StageLayerFactory): () => void {
    const entry: Entry = { key: this.nextKey++, factory, layer: null, status: 'loading', visible: true };
    this.entries.push(entry);
    void this.initEntry(entry);
    return () => this.removeEntry(entry);
  }

  setMode(mode: StageMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.configureGlow();
    this.governor?.reset();
    emitStageEvent('stage:mode', { mode });
    if (mode === 'off') this.stop(); else this.start();
    this.requestRender();
  }

  /** Re-scan [data-aurora] sections (call after client navigation). */
  scanSections() {
    if (!this.sectionObserver) return;
    this.sectionObserver.disconnect();
    this.visibleSections.clear();
    document.querySelectorAll('[data-aurora]').forEach((el) => this.sectionObserver!.observe(el));
    this.pickSection();
  }

  requestRender() {
    this.dirty = true;
    if (!this.raf && !this.disposed && !this.lost && this.mode !== 'off' && !document.hidden) this.raf = requestAnimationFrame(this.tick);
  }

  info(): EngineInfo {
    return {
      tier: this.tier.name, reason: this.reason, gpu: this.gpu, dpr: this.size.dpr,
      bufferWidth: this.size.bufferWidth, bufferHeight: this.size.bufferHeight,
      layers: this.entries.filter((e) => e.status === 'ready' && e.layer).map((e) => `${e.layer!.id}${e.visible ? '' : ' (offscreen)'}`),
      frameMs: Math.round(this.intervalEma * 10) / 10, jsMs: Math.round(this.jsEma * 100) / 100,
      frames: this.frameCount, mode: this.mode, reducedMotion: stageInput.reducedMotion, glow: !!this.glow,
    };
  }

  setTier(name: TierName, reason: string) {
    if (name === this.tier.name) return;
    if (name === 'static') { this.onStatic(reason); return; }
    this.tier = TIERS[name];
    this.reason = reason;
    this.uniforms.uQuality.value = this.tier.level;
    this.resize(true);
    this.configureGlow();
    for (const e of this.entries) if (e.layer?.setTier) try { e.layer.setTier(this.tier); } catch (err) { this.fail(e, err); }
    this.governor?.reset();
    emitStageEvent('stage:tier', { tier: name, reason });
    this.requestRender();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    for (const c of this.cleanups.splice(0)) try { c(); } catch { /* ignore */ }
    for (const e of this.entries.splice(0)) this.disposeEntry(e);
    this.sectionObserver?.disconnect();
    this.sectionMutation?.disconnect();
    window.clearTimeout(this.rescanTimer);
    this.glow?.dispose();
    for (const t of [...this.targets]) t.rt.dispose();
    this.blitMat.dispose();
    this.tri.dispose();
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch { /* already lost */ }
    this.canvas.remove();
  }

  /* ---------------------------------------------------------------- layers */

  private async initEntry(entry: Entry) {
    try {
      const layer = await entry.factory();
      if (this.isRemoved(entry) || this.disposed) { try { layer.dispose(); } catch { /* ignore */ } return; }
      entry.layer = layer;
      await layer.init(this.ctx);
      if (this.isRemoved(entry) || this.disposed) { layer.dispose(); return; }
      layer.resize?.(this.size);
      entry.status = 'ready';
      this.observeAnchor(entry);
      this.entries.sort((a, b) => (a.layer?.order ?? 0) - (b.layer?.order ?? 0));
      this.requestRender();
    } catch (err) {
      this.fail(entry, err);
    }
  }

  /** Read through a method: the status may change while an async init awaits. */
  private isRemoved(entry: Entry) { return entry.status === 'removed'; }

  private observeAnchor(entry: Entry) {
    const anchor = entry.layer?.anchor ?? null;
    if (anchor === entry.observed) return;
    entry.observer?.disconnect();
    entry.observed = anchor;
    if (!anchor) { entry.visible = true; return; }
    entry.visible = false;
    entry.observer = new IntersectionObserver((records) => {
      for (const r of records) entry.visible = r.isIntersecting;
      this.requestRender();
    }, { rootMargin: '25% 0px 25% 0px' });
    entry.observer.observe(anchor);
  }

  private fail(entry: Entry, err: unknown) {
    entry.status = 'failed';
    if (process.env.NODE_ENV !== 'production') console.error('[stage] layer failed', entry.layer?.id, err);
    this.disposeEntry(entry);
  }

  private disposeEntry(entry: Entry) {
    entry.observer?.disconnect();
    if (entry.layer) { try { entry.layer.dispose(); } catch { /* ignore */ } }
    entry.layer = null;
  }

  private removeEntry(entry: Entry) {
    entry.status = 'removed';
    this.disposeEntry(entry);
    const i = this.entries.indexOf(entry);
    if (i >= 0) this.entries.splice(i, 1);
    this.requestRender();
  }

  /* ---------------------------------------------------------------- environment */

  private attach() {
    const onVis = () => { if (document.hidden) this.stop(); else { this.lastNow = 0; this.governor?.reset(); this.start(); } };
    document.addEventListener('visibilitychange', onVis);
    this.cleanups.push(() => document.removeEventListener('visibilitychange', onVis));

    let resizeTimer = 0;
    const onResize = () => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => this.resize(false), 120); };
    window.addEventListener('resize', onResize, { passive: true });
    this.cleanups.push(() => { window.removeEventListener('resize', onResize); window.clearTimeout(resizeTimer); });

    const onLost = (e: Event) => {
      e.preventDefault();
      this.lost = true;
      this.lossCount++;
      this.stop();
      const fatal = this.lossCount > 2;
      emitStageEvent('stage:lost', { fatal });
      if (fatal) this.onStatic('repeated context loss');
    };
    const onRestored = () => {
      if (this.disposed || this.lossCount > 2) return;
      this.lost = false;
      // three re-creates its internal GL state on restore; layers rebuild their own resources from scratch.
      for (const e of this.entries) {
        if (!e.layer) continue;
        try { e.layer.dispose(); } catch { /* ignore */ }
        e.status = 'loading';
        const layer = e.layer;
        e.layer = null;
        e.factory = () => layer;
        void this.initEntry(e);
      }
      for (const t of [...this.targets]) t.rt.dispose();
      this.configureGlow(true);
      this.governor?.reset();
      this.start();
    };
    this.canvas.addEventListener('webglcontextlost', onLost, false);
    this.canvas.addEventListener('webglcontextrestored', onRestored, false);
    this.cleanups.push(() => { this.canvas.removeEventListener('webglcontextlost', onLost); this.canvas.removeEventListener('webglcontextrestored', onRestored); });

    // Theme changes must draw even when idle (reduced motion renders on demand)
    const themeObs = new MutationObserver(() => this.requestRender());
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    this.cleanups.push(() => themeObs.disconnect());

    // Events that change uniforms
    this.cleanups.push(onStageEvent('ui:ripple', (d) => this.addRipple(d.x, d.y, d.strength ?? 1)));
    this.cleanups.push(onStageEvent('scan:start', (d) => {
      this.scanning = true; this.energy = Math.max(this.energy, 0.9);
      if (d.origin) this.addRipple(d.origin.x + d.origin.width / 2, d.origin.y + d.origin.height / 2, 1.4);
    }));
    this.cleanups.push(onStageEvent('scan:page', () => { this.energy = Math.min(1, this.energy + 0.22); this.requestRender(); }));
    this.cleanups.push(onStageEvent('scan:finding', (d) => {
      const sev = { critical: 1, high: 0.72, medium: 0.45, low: 0.2 }[d.severity];
      (this.uniforms.uFinding.value as V3).set(0, sev, d.certainty === 'confirmed' ? 1 : 0.5);
      this.energy = Math.min(1, this.energy + 0.4);
      this.requestRender();
    }));
    const end = () => { this.scanning = false; this.requestRender(); };
    this.cleanups.push(onStageEvent('scan:done', end));
    this.cleanups.push(onStageEvent('scan:error', end));

    // Sections
    this.sectionObserver = new IntersectionObserver((records) => {
      for (const r of records) { if (r.isIntersecting) this.visibleSections.add(r.target); else this.visibleSections.delete(r.target); }
      this.pickSection();
    }, { rootMargin: '-45% 0px -45% 0px' });
    this.sectionMutation = new MutationObserver(() => {
      window.clearTimeout(this.rescanTimer);
      this.rescanTimer = window.setTimeout(() => this.scanSections(), 400);
    });
    this.sectionMutation.observe(document.body, { childList: true, subtree: true });
  }

  private pickSection() {
    let best: Element | null = null;
    for (const el of this.visibleSections) {
      if (!el.isConnected) { this.visibleSections.delete(el); continue; }
      // innermost wins (a nested data-aurora inside a section overrides it)
      if (!best || best.contains(el)) best = el;
    }
    if (best !== this.activeSection) {
      this.activeSection = best;
      this.readPalette(1.2);
    }
  }

  private readPalette(duration: number) {
    const el = this.activeSection ?? document.documentElement;
    const style = getComputedStyle(el);
    const u = this.uniforms;
    const cur = [u.uAuroraA.value, u.uAuroraB.value, u.uAuroraC.value, u.uAuroraD.value] as unknown as THREE.Color[];
    const fallbacks = ['#2fe3d0', '#2ee59a', '#7b6cff', '#a5f3ff'];
    for (let i = 0; i < 4; i++) {
      this.paletteFrom[i].copy(cur[i]);
      readColor(style, PALETTE_VARS[i], fallbacks[i], this.paletteTo[i]);
    }
    if (duration <= 0 || stageInput.reducedMotion) { for (let i = 0; i < 4; i++) cur[i].copy(this.paletteTo[i]); this.paletteT = 1; }
    else { this.paletteT = 0; this.paletteDur = duration; }
    this.requestRender();
  }

  private readTheme(initial: boolean) {
    const root = getComputedStyle(document.documentElement);
    const theme = stageInput.theme;
    const u = this.uniforms;
    const bg = u.uBg.value as unknown as THREE.Color;
    (u.uBgPrev.value as unknown as THREE.Color).copy(bg);
    readColor(root, '--bg', theme === 'light' ? '#f3f6f6' : '#05080b', bg);
    if (initial) (u.uBgPrev.value as unknown as THREE.Color).copy(bg);
    u.uIntensity.value = parseFloat(root.getPropertyValue('--aurora-intensity')) || (theme === 'light' ? 0.55 : 1);
    u.uCeiling.value = parseFloat(root.getPropertyValue('--aurora-ceiling')) || 0.06;
    u.uFloor.value = parseFloat(root.getPropertyValue('--aurora-floor')) || 0;
    this.theme = theme;
    if (initial) { this.themeMix = theme === 'light' ? 1 : 0; u.uThemeMix.value = this.themeMix; }
    else {
      // The illumination wave starts where the user acted (the toggle), else from the top right corner.
      const recent = performance.now() - stageInput.pointer.lastMove < 4000 && stageInput.pointer.x >= 0;
      const ox = recent ? stageInput.pointer.x / this.size.width : 0.92;
      const oy = recent ? 1 - stageInput.pointer.y / this.size.height : 0.96;
      (u.uWave.value as V3).set(ox, oy, 0);
      this.waveStart = this.time;
      emitStageEvent('theme:wave', { x: ox * this.size.width, y: (1 - oy) * this.size.height, theme });
    }
    this.readPalette(0);
  }

  private configureGlow(force = false) {
    const want = this.mode === 'full' && this.tier.glow !== false ? this.tier.glow : 0;
    if (this.glow && (!want || force || this.glow.scale !== want)) { this.glow.dispose(); this.glow = null; }
    if (want && !this.glow) {
      this.glow = new GlowPass(this.renderer, want, this.tri);
      this.glow.resize(this.size.bufferWidth, this.size.bufferHeight);
    }
  }

  private sizeTarget(rt: THREE.WebGLRenderTarget, scale: number) {
    rt.setSize(Math.max(1, Math.round(this.size.bufferWidth * scale)), Math.max(1, Math.round(this.size.bufferHeight * scale)));
  }

  private resize(force: boolean) {
    const w = window.innerWidth, h = window.innerHeight;
    // Mobile browsers resize the viewport when the URL bar shows/hides. Re-allocate only when the width changes
    // or the height grows/shrinks by more than 140 px; the canvas is stretched by CSS in between.
    if (!force && w === this.size.width && Math.abs(h - this.size.height) < 140) return;
    const dprRaw = window.devicePixelRatio || 1;
    const calmCap = this.mode === 'calm' ? 1 : Infinity;
    const dpr = Math.min(dprRaw, this.tier.dprCap, calmCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const buf = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.size = { width: w, height: h, dpr, bufferWidth: buf.x, bufferHeight: buf.y };
    (this.uniforms.uResolution.value as V2).set(buf.x, buf.y);
    (this.uniforms.uViewport.value as V2).set(w, h);
    this.uniforms.uDpr.value = dpr;
    for (const t of this.targets) this.sizeTarget(t.rt, t.scale);
    this.glow?.resize(buf.x, buf.y);
    for (const e of this.entries) if (e.layer?.resize) try { e.layer.resize(this.size); } catch (err) { this.fail(e, err); }
    this.requestRender();
  }

  private addRipple(x: number, y: number, strength: number) {
    if (stageInput.reducedMotion) return;
    const arr = this.uniforms.uRipples.value as unknown as V4[];
    let slot = arr.find((r) => r.z < 0) ?? arr.reduce((a, b) => (a.z > b.z ? a : b));
    slot.set(x / this.size.width, 1 - y / this.size.height, 0, strength);
    this.requestRender();
  }

  /* ---------------------------------------------------------------- loop */

  private start() {
    if (this.running || this.disposed || this.lost || this.mode === 'off') return;
    this.running = true;
    this.requestRender();
  }

  private stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** Continuous animation unless reduced motion / off (then: render on demand). */
  private get continuous() { return this.running && !stageInput.reducedMotion && this.mode !== 'off'; }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.disposed || this.lost || document.hidden) return;
    const continuous = this.continuous;
    if (continuous) this.raf = requestAnimationFrame(this.tick);
    const cap = this.mode === 'calm' ? 24 : this.tier.fpsCap;
    if (continuous && cap && this.lastNow && now - this.lastNow < 1000 / cap - 2) return;
    const interval = this.lastNow ? now - this.lastNow : 1000 / 60;
    this.lastNow = now;
    if (!continuous) {
      // On demand: draw when something changed (theme, size, palette, layer added, explicit request).
      if (!this.dirty && stageInput.version === this.lastVersion && this.paletteT >= 1) return;
    }
    this.dirty = false;
    const t0 = performance.now();
    const dt = continuous ? Math.min(interval / 1000, 1 / 15) : 0;
    this.frame(dt);
    const work = performance.now() - t0;
    this.jsEma = this.jsEma === 0 ? work : this.jsEma * 0.95 + work * 0.05;
    if (continuous && interval < 250) this.intervalEma = this.intervalEma === 0 ? interval : this.intervalEma * 0.95 + interval * 0.05;
    this.frameCount++;
    if (!this.readyFired && this.frameCount >= 2) {
      this.readyFired = true;
      emitStageEvent('stage:ready', { tier: this.tier.name });
      this.onReady(this.info());
    }
    if (continuous && this.governor) {
      const verdict = this.governor.sample(interval, this.tier.name, cap);
      if (verdict === 'static') this.setTier('static', 'too slow even at low');
      else if (verdict === 'down') this.setTier(lowerTier(this.tier.name), `slow frames (${Math.round(this.governor.average)} ms)`);
    }
    if (!continuous && (this.paletteT < 1 || this.waveStart >= 0)) this.requestRender();
  };

  private frame(dt: number) {
    const u = this.uniforms;
    const inp = stageInput;
    const reduced = inp.reducedMotion;
    if (!reduced) this.time += dt * (1 - this.calm * 0.6);
    else this.time = 42; // a composed still moment
    this.lastVersion = inp.version;

    // theme
    if (inp.theme !== this.theme) this.readTheme(false);
    // The field switches with the DOM in the same frame (a cross-fade through mid-grey would drop text contrast
    // for its duration); the visible transition is the illumination wave (uWave) travelling outward.
    this.themeMix = this.theme === 'light' ? 1 : 0;
    u.uThemeMix.value = this.themeMix;
    const wave = u.uWave.value as V3;
    if (this.waveStart >= 0) {
      const p = reduced ? 1 : clamp((this.time - this.waveStart) / 1.1);
      wave.z = p;
      if (p >= 1) this.waveStart = -1;
    }

    // palette cross-fade
    if (this.paletteT < 1) {
      this.paletteT = reduced ? 1 : Math.min(1, this.paletteT + (dt || 1 / 60) / this.paletteDur);
      const k = this.paletteT < 0.5 ? 2 * this.paletteT * this.paletteT : 1 - (-2 * this.paletteT + 2) ** 2 / 2;
      const cur = [u.uAuroraA.value, u.uAuroraB.value, u.uAuroraC.value, u.uAuroraD.value] as unknown as THREE.Color[];
      for (let i = 0; i < 4; i++) cur[i].copy(this.paletteFrom[i]).lerp(this.paletteTo[i], k);
    }

    // pointer: critically damped follow (gentle spring), velocity from the smoothed path
    const W = this.size.width, H = this.size.height;
    const hasPointer = inp.pointer.x >= 0;
    const tx = hasPointer ? inp.pointer.x : W / 2, ty = hasPointer ? inp.pointer.y : H / 2;
    if (reduced || dt === 0) { this.pxPx = tx; this.pyPx = ty; this.pvx = 0; this.pvy = 0; }
    else {
      const k = 120, c = 22;
      const ax = -k * (this.pxPx - tx) - c * this.pvx, ay = -k * (this.pyPx - ty) - c * this.pvy;
      this.pvx += ax * dt; this.pvy += ay * dt;
      this.pxPx += this.pvx * dt; this.pyPx += this.pvy * dt;
    }
    this.px = this.pxPx / W; this.py = 1 - this.pyPx / H;
    const idle = performance.now() - inp.pointer.lastMove;
    const presentTarget = inp.pointer.inside && (inp.pointer.down || idle < (inp.pointer.kind === 'touch' ? 1200 : 2500)) ? 1 : 0;
    this.pActive += (presentTarget - this.pActive) * (reduced ? 1 : 1 - Math.exp(-dt / (presentTarget ? 0.25 : 0.9)));
    (u.uPointer.value as V2).set(this.px, this.py);
    (u.uPointerVel.value as V2).set(this.pvx / W, -this.pvy / H);
    u.uPointerActive.value = reduced ? 0 : this.pActive;

    // scroll
    const sy = inp.scroll.y;
    const rawVel = dt > 0 ? (sy - this.lastScroll) / dt : 0;
    this.lastScroll = sy;
    this.scrollVel += (rawVel - this.scrollVel) * (1 - Math.exp(-(dt || 0.016) / 0.15));
    u.uScroll.value = sy;
    u.uScrollVel.value = reduced ? 0 : this.scrollVel;
    u.uScrollProgress.value = clamp(sy / inp.scroll.max);

    // calm / mode
    const calmTarget = this.mode === 'calm' ? 1 : 0;
    this.calm += (calmTarget - this.calm) * (reduced ? 1 : 1 - Math.exp(-(dt || 1) / 0.6));
    u.uCalm.value = this.calm;
    u.uReduced.value = reduced ? 1 : 0;

    // energy and scan
    const restEnergy = this.scanning ? 0.35 : 0;
    this.energy += (restEnergy - this.energy) * (1 - Math.exp(-dt / 2.5));
    u.uEnergy.value = this.energy;
    u.uScanning.value += ((this.scanning ? 1 : 0) - u.uScanning.value) * (reduced ? 1 : 1 - Math.exp(-dt / 0.4));
    (u.uFinding.value as V3).x += dt;
    for (const r of u.uRipples.value as unknown as V4[]) if (r.z >= 0) { r.z += dt; if (r.z > 2.6) r.z = -1; }

    // focus
    const fe = inp.focus.el;
    const focusTarget = fe && fe.isConnected && (inp.focus.kind === 'input' || inp.focus.role) ? 1 : 0;
    this.focusAmt += (focusTarget - this.focusAmt) * (reduced ? 1 : 1 - Math.exp(-dt / 0.2));
    if (fe && focusTarget) {
      const r = fe.getBoundingClientRect();
      (u.uFocusRect.value as V4).set(r.left / W, 1 - r.bottom / H, r.width / W, r.height / H);
    }
    u.uFocus.value = this.focusAmt;
    u.uTime.value = this.time;
    u.uDelta.value = dt;

    const frame: StageFrame = {
      time: this.time, delta: dt, frame: this.frameCount, width: W, height: H, dpr: this.size.dpr, tier: this.tier, mode: this.mode,
      reducedMotion: reduced, theme: this.theme,
      pointer: { x: this.pxPx, y: this.pyPx, u: this.px, v: this.py, vx: this.pvx, vy: this.pvy, active: this.pActive, down: inp.pointer.down, kind: inp.pointer.kind },
      scroll: { y: sy, vy: this.scrollVel, progress: u.uScrollProgress.value },
      energy: this.energy, pass: 'color',
    };

    const live: StageLayer[] = [];
    for (const e of this.entries) {
      const l = e.layer;
      if (e.status !== 'ready' || !l || !e.visible) continue;
      if (!(l.modes ?? ['full']).includes(this.mode)) continue;
      if (l.anchor !== e.observed) this.observeAnchor(e);
      live.push(l);
    }
    for (const l of live) if (l.update) try { l.update(frame); } catch (err) { this.failLayer(l, err); }

    const r = this.renderer;
    r.setRenderTarget(null);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    for (const l of live) try { l.render(frame); } catch (err) { this.failLayer(l, err); }
    if (this.glow) {
      const glowing = live.filter((l) => l.glow);
      if (glowing.length) {
        frame.pass = 'glow';
        this.glow.begin();
        for (const l of glowing) try { l.render(frame); } catch (err) { this.failLayer(l, err); }
        this.glow.end(this.theme === 'light' ? 0.45 : 1, null);
        frame.pass = 'color';
      }
    }
  }

  private failLayer(layer: StageLayer, err: unknown) {
    const e = this.entries.find((x) => x.layer === layer);
    if (e) this.fail(e, err);
  }
}
