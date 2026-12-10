'use client';
/**
 * React wrapper for the Fault Field engine. Renders a fixed-aspect frame (16:10, the canonical frame) that
 * holds the server-rendered still (`fallback`, normally <StaticField />). After the page has painted, when
 * the frame is near the viewport and the main thread is idle, it imports the engine (three.js is a separate
 * chunk), builds the particles over several tasks and cross-fades from the still to the live field.
 *
 * It stays on the still when WebGL2 is unavailable, the context is lost, Save-Data is on, the frames stay
 * too slow at the lowest tier, or the visitor prefers reduced motion. The loop runs only while the frame is
 * on screen and the tab is visible. Everything is disposed on unmount.
 *
 * Imperative handle (ref): see FaultFieldHandle and README.md.
 */
import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode, type Ref, type RefObject } from 'react';
import { cn } from '@/lib/cn';
import { useInView, usePageVisible, useReducedMotion } from '@/components/ui/motion';
import type { FaultFieldEngine, FieldSeverity, FieldState, FieldStats } from './engine';
import type { TierName } from './tiers';

export type FieldMode = 'still' | 'loading' | 'live';

export interface FaultFieldHandle {
  /** True once the live engine is running (false on the still). */
  readonly ready: boolean;
  readonly state: FieldState;
  setState(state: FieldState): void;
  setPointer(clientX: number, clientY: number): void;
  clearPointer(): void;
  setScroll(progress: number): void;
  /** Ring wave from a client point (or from the fault when omitted). */
  pulseFracture(at?: { x: number; y: number } | null, strength?: number): void;
  beginScan(): void;
  setScanProgress(progress: number | null): void;
  addFinding(severity: FieldSeverity): void;
  resolve(): void;
  reset(): void;
  stats(): FieldStats | null;
}

export interface FaultFieldProps {
  /** Server-rendered still shown before, and instead of, the live field. */
  fallback: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Element whose pointer events steer the lens (default: window). Listeners are passive: never blocks scrolling. */
  pointerTarget?: RefObject<HTMLElement | null>;
  /** Starting tier (default: chosen from the device). */
  tier?: TierName;
  /** Lower the tier on slow frames (default true). */
  adaptive?: boolean;
  /** Load as soon as mounted instead of waiting for idle time (e.g. the scan page). */
  eager?: boolean;
  /** State to enter once live. */
  initialState?: FieldState;
  onModeChange?: (mode: FieldMode) => void;
  /** Expose the handle as window.__faultField (lab and tests only). */
  debug?: boolean;
  ref?: Ref<FaultFieldHandle>;
}

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };

export function FaultField({ fallback, className, style, pointerTarget, tier, adaptive = true, eager = false, initialState, onModeChange, debug, ref }: FaultFieldProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<FaultFieldEngine | null>(null);
  const [mode, setMode] = useState<FieldMode>('still');
  const [live, setLive] = useState(false);
  const reduced = useReducedMotion();
  const near = useInView(frameRef, { rootMargin: '200px', once: true });
  const inView = useInView(frameRef, { rootMargin: '80px' });
  const visible = usePageVisible();
  const modeCb = useRef(onModeChange);
  useEffect(() => { modeCb.current = onModeChange; });
  const initial = useRef(initialState);

  useImperativeHandle(ref, () => {
    const e = () => engineRef.current;
    return {
      get ready() { return !!engineRef.current; },
      get state() { return engineRef.current?.state ?? 'idle'; },
      setState: (s) => e()?.setState(s),
      setPointer: (x, y) => e()?.setPointer(x, y),
      clearPointer: () => e()?.clearPointer(),
      setScroll: (p) => e()?.setScroll(p),
      pulseFracture: (at, s) => e()?.pulseFracture(at, s),
      beginScan: () => e()?.beginScan(),
      setScanProgress: (p) => e()?.setScanProgress(p),
      addFinding: (s) => e()?.addFinding(s),
      resolve: () => e()?.resolve(),
      reset: () => e()?.reset(),
      stats: () => e()?.stats() ?? null,
    };
  }, []);

  // Load the engine: near the viewport, after paint, when idle. Not under reduced motion.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || reduced || !near) return;
    let cancelled = false;
    const abort = new AbortController();
    const w = window as IdleWindow;
    let idleId = 0, timer = 0;
    const setM = (m: FieldMode) => { if (!cancelled) { setMode(m); modeCb.current?.(m); } };

    const start = async () => {
      setM('loading');
      let mod: typeof import('./engine');
      try { mod = await import('./engine'); } catch { setM('still'); return; }
      if (cancelled) return;
      if (!mod.FaultFieldEngine.isSupported()) { setM('still'); return; }
      let engine: FaultFieldEngine;
      try {
        engine = await mod.FaultFieldEngine.create({
          container: frame, tier, adaptive, signal: abort.signal,
          onContextLost: () => { setLive(false); setM('still'); },
          onContextRestored: () => { if (!cancelled) { setLive(true); setM('live'); } },
          onTooSlow: () => {
            // Even the lowest tier cannot keep up: keep the still (it is the same picture).
            engineRef.current = null;
            engine.dispose();
            setLive(false); setM('still');
          },
        });
      } catch { setM('still'); return; }
      if (cancelled) { engine.dispose(); return; }
      engineRef.current = engine;
      if (initial.current) engine.setState(initial.current);
      if (debug) (window as unknown as { __faultField?: unknown }).__faultField = engine;
      // Cross-fade on the next frame so the first WebGL frame is on screen before the still fades.
      requestAnimationFrame(() => { if (!cancelled) { setLive(true); setM('live'); } });
    };

    const schedule = () => {
      if (eager) { void start(); return; }
      if (w.requestIdleCallback) idleId = w.requestIdleCallback(() => void start(), { timeout: 1500 });
      else timer = window.setTimeout(() => void start(), 300);
    };
    // Wait for the first paint of the page before any of this.
    if (document.readyState === 'complete') schedule();
    else { const onLoad = () => schedule(); window.addEventListener('load', onLoad, { once: true }); timer = window.setTimeout(schedule, 2500); }

    return () => {
      cancelled = true;
      abort.abort();
      if (idleId && w.cancelIdleCallback) w.cancelIdleCallback(idleId);
      window.clearTimeout(timer);
      const engine = engineRef.current;
      engineRef.current = null;
      engine?.dispose();
      if (debug) delete (window as unknown as { __faultField?: unknown }).__faultField;
      setLive(false);
      setMode('still');
    };
  }, [reduced, near, tier, adaptive, eager, debug]);

  // Run only while on screen and the tab is visible.
  useEffect(() => { engineRef.current?.setRunning(live && inView && visible); }, [live, inView, visible]);

  // Wiring: resize, theme, pointer (passive; never blocks scrolling).
  useEffect(() => {
    const engine = engineRef.current;
    const frame = frameRef.current;
    if (!live || !engine || !frame) return;
    const ro = new ResizeObserver(() => engine.resize());
    ro.observe(frame);
    const onTheme = () => requestAnimationFrame(() => engine.refreshColors());
    window.addEventListener('fl-theme', onTheme);
    const mo = new MutationObserver(onTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const target: HTMLElement | Window = pointerTarget?.current ?? window;
    const onMove = (ev: Event) => {
      const e = ev as PointerEvent;
      if (e.pointerType === 'touch' && e.buttons === 0) return;
      engine.setPointer(e.clientX, e.clientY);
    };
    const onDown = (ev: Event) => {
      const e = ev as PointerEvent;
      if (e.pointerType !== 'touch') return;
      engine.setPointer(e.clientX, e.clientY);
      engine.pulseFracture({ x: e.clientX, y: e.clientY }, 0.7);
    };
    const onUp = (ev: Event) => { if ((ev as PointerEvent).pointerType === 'touch') engine.clearPointer(); };
    const onLeave = () => engine.clearPointer();
    const opts = { passive: true } as const;
    target.addEventListener('pointermove', onMove, opts);
    target.addEventListener('pointerdown', onDown, opts);
    target.addEventListener('pointerup', onUp, opts);
    target.addEventListener('pointercancel', onUp, opts);
    target.addEventListener('pointerleave', onLeave, opts);
    document.documentElement.addEventListener('pointerleave', onLeave, opts);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('fl-theme', onTheme);
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerdown', onDown);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      target.removeEventListener('pointerleave', onLeave);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, [live, pointerTarget]);

  return (
    <div
      ref={frameRef}
      data-field={mode}
      className={cn('fault-field relative aspect-[16/10] w-full select-none [&>canvas]:transition-opacity [&>canvas]:duration-700', live ? '[&>canvas]:opacity-100' : '[&>canvas]:opacity-0', className)}
      style={style}
      aria-hidden="true"
    >
      <div className={cn('absolute inset-0 transition-opacity duration-700 ease-standard [&>svg]:size-full', live ? 'opacity-0' : 'opacity-100')}>{fallback}</div>
    </div>
  );
}
