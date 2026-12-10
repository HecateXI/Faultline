/**
 * The Stage controller: a three-free singleton that owns the engine's lifecycle. It loads the engine lazily
 * (after first paint, on idle), keeps layer registrations across engine restarts, resolves the stage mode
 * (route default, overridden by <StageMode/>), and falls back to the static poster for good when WebGL is
 * unavailable or too slow. React talks to it through ./hooks; anything else may call it directly.
 */
import { attachStageInput, emitStageEvent } from './bus';
import { DEFAULT_LAYERS } from './default-layers';
import type { EngineInfo, StageEngine } from './engine';
import type { StageLayerFactory, StageMode } from './types';

interface Registration { factory: StageLayerFactory; remove: (() => void) | null }

export interface StageStatus {
  state: 'idle' | 'loading' | 'running' | 'static';
  mode: StageMode;
  staticReason: string | null;
  info: EngineInfo | null;
}

/** Route default: the signed-in app, the report and onboarding get the calm stage. */
export function defaultModeFor(pathname: string): StageMode {
  return /^\/(app|admin|onboarding|r)(\/|$)/.test(pathname) ? 'calm' : 'full';
}

class StageController {
  private engine: StageEngine | null = null;
  private container: HTMLElement | null = null;
  private readonly registrations = new Set<Registration>();
  private readonly modeStack: Array<{ key: number; mode: StageMode }> = [];
  private routeMode: StageMode = 'full';
  private nextKey = 1;
  private detachInput: (() => void) | null = null;
  private state: StageStatus['state'] = 'idle';
  private staticReason: string | null = null;
  private idleHandle = 0;
  private readonly listeners = new Set<() => void>();
  private snapshot: StageStatus = { state: 'idle', mode: 'full', staticReason: null, info: null };

  get mode(): StageMode { return this.modeStack.length ? this.modeStack[this.modeStack.length - 1].mode : this.routeMode; }

  mount(container: HTMLElement) {
    if (this.container === container) return;
    this.container = container;
    this.detachInput = attachStageInput();
    // Development handle for QA scripts (window.__stage.status()).
    if (process.env.NODE_ENV !== 'production') (window as Window & { __stage?: StageController }).__stage = this;
    for (const l of DEFAULT_LAYERS) this.register(l.load);
    container.dataset.mode = this.mode;
    const params = new URLSearchParams(location.search);
    if (params.get('quality') === 'static' || params.get('stage') === 'off') { this.goStatic('url override'); return; }
    this.state = 'loading';
    this.publish();
    const go = () => { this.idleHandle = 0; void this.load(params.get('governor') !== 'off'); };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    this.idleHandle = w.requestIdleCallback ? w.requestIdleCallback(go, { timeout: 1200 }) : window.setTimeout(go, 400);
  }

  unmount() {
    const w = window as Window & { cancelIdleCallback?: (h: number) => void };
    if (this.idleHandle) { w.cancelIdleCallback ? w.cancelIdleCallback(this.idleHandle) : window.clearTimeout(this.idleHandle); this.idleHandle = 0; }
    this.engine?.dispose();
    this.engine = null;
    for (const r of this.registrations) r.remove = null;
    this.registrations.clear();
    this.detachInput?.();
    this.detachInput = null;
    if (this.container) delete this.container.dataset.ready;
    this.container = null;
    this.state = 'idle';
    this.publish();
  }

  private async load(governor: boolean) {
    try {
      const { StageEngine } = await import('./engine');
      if (!this.container || this.state === 'static') return;
      const container = this.container;
      const engine = StageEngine.create({
        container,
        mode: this.mode,
        governor,
        onReady: () => { container.dataset.ready = ''; this.state = 'running'; this.publish(); },
        onStatic: (reason) => this.goStatic(reason),
      });
      if (!engine) return;
      this.engine = engine;
      for (const r of this.registrations) r.remove = engine.addLayer(r.factory);
      this.publish();
    } catch (e) {
      this.goStatic(`engine failed to load: ${(e as Error).message}`);
    }
  }

  private goStatic(reason: string) {
    this.staticReason = reason;
    this.state = 'static';
    const engine = this.engine;
    this.engine = null;
    for (const r of this.registrations) r.remove = null;
    // dispose outside the engine's own call stack
    if (engine) queueMicrotask(() => engine.dispose());
    if (this.container) { delete this.container.dataset.ready; this.container.dataset.static = reason; }
    emitStageEvent('stage:tier', { tier: 'static', reason });
    this.publish();
  }

  /** Register a layer for as long as the returned function is not called. Survives engine restarts. */
  register(factory: StageLayerFactory): () => void {
    const reg: Registration = { factory, remove: null };
    this.registrations.add(reg);
    if (this.engine) reg.remove = this.engine.addLayer(factory);
    return () => {
      reg.remove?.();
      reg.remove = null;
      this.registrations.delete(reg);
    };
  }

  setRouteMode(mode: StageMode) {
    this.routeMode = mode;
    this.applyMode();
    this.engine?.scanSections();
  }

  /** Push a mode override (e.g. a page that wants 'calm'). Returns the pop function. */
  pushMode(mode: StageMode): () => void {
    const key = this.nextKey++;
    this.modeStack.push({ key, mode });
    this.applyMode();
    return () => {
      const i = this.modeStack.findIndex((m) => m.key === key);
      if (i >= 0) this.modeStack.splice(i, 1);
      this.applyMode();
    };
  }

  private applyMode() {
    const mode = this.mode;
    if (this.container) this.container.dataset.mode = mode;
    this.engine?.setMode(mode);
    this.publish();
  }

  /** Ask for a frame (useful for layers that change state outside the loop under reduced motion). */
  requestRender() { this.engine?.requestRender(); }

  /** Live status (polled by the style guide; cheap). */
  status(): StageStatus {
    return { state: this.state, mode: this.mode, staticReason: this.staticReason, info: this.engine ? this.engine.info() : null };
  }

  subscribe(fn: () => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  getSnapshot = (): StageStatus => this.snapshot;
  private publish() {
    this.snapshot = this.status();
    for (const fn of this.listeners) fn();
  }
}

export const stage = new StageController();
