/**
 * The stage's shared input bus. Framework-free and three-free: any client code may import it to emit app events
 * (`emitStageEvent('scan:page', ...)`) without loading WebGL. Safe to import on the server (no window access at
 * module load); listeners attach only when the Stage mounts (`attachStageInput`).
 *
 * Two things live here:
 *  1. Events: typed pub/sub. Extend `StageEventMap` with declaration merging for your own events.
 *  2. Input: the raw, current state of pointer, touch, scroll, focus, theme and reduced motion. The engine
 *     smooths it with springs once per frame; layers read the smoothed values from StageFrame/uniforms.
 *
 * Honesty rule: scan events must mirror REAL scanner progress (a page actually visited, a finding actually
 * stored). Never emit them on a timer to make a scan look busy.
 */

export interface StageEventMap {
  /** The user started a real scan. `origin` = the rect of the control that started it (CSS px, viewport). */
  'scan:start': { url?: string; origin?: { x: number; y: number; width: number; height: number } };
  /** The scanner reported a real page (discovered or visited). */
  'scan:page': { url: string; index: number; total?: number; status?: number };
  /** A real finding was stored. */
  'scan:finding': { severity: 'critical' | 'high' | 'medium' | 'low'; certainty: 'confirmed' | 'suspected'; page?: string };
  /** The scan finished (the report exists). */
  'scan:done': { findings?: number };
  /** The scan failed or was cancelled. */
  'scan:error': { message?: string };
  /** An energy ripple at a viewport point (CSS px): primary button press, scan start, success. */
  'ui:ripple': { x: number; y: number; strength?: number; tone?: 'accent' | 'pass' | 'critical' };
  /** Emitted by the stage itself. */
  'stage:ready': { tier: string };
  'stage:tier': { tier: string; reason: string };
  'stage:lost': { fatal: boolean };
  'stage:mode': { mode: 'full' | 'calm' | 'off' };
  'theme:wave': { x: number; y: number; theme: 'dark' | 'light' };
}
export type StageEventName = keyof StageEventMap;
type Handler<K extends StageEventName> = (detail: StageEventMap[K]) => void;

const handlers = new Map<StageEventName, Set<Handler<StageEventName>>>();

/** Subscribe. Returns an unsubscribe function. */
export function onStageEvent<K extends StageEventName>(type: K, fn: Handler<K>): () => void {
  let set = handlers.get(type);
  if (!set) { set = new Set(); handlers.set(type, set); }
  set.add(fn as Handler<StageEventName>);
  return () => { set!.delete(fn as Handler<StageEventName>); };
}

/** Publish. Handlers run synchronously; a throwing handler never breaks the emitter. */
export function emitStageEvent<K extends StageEventName>(type: K, detail: StageEventMap[K]): void {
  const set = handlers.get(type);
  if (!set) return;
  for (const fn of [...set]) {
    try { (fn as Handler<K>)(detail); } catch (e) { if (process.env.NODE_ENV !== 'production') console.error('[stage] handler error', type, e); }
  }
}

export interface StageBus { on: typeof onStageEvent; emit: typeof emitStageEvent }
export const stageBus: StageBus = { on: onStageEvent, emit: emitStageEvent };

/* ------------------------------------------------------------------------------------------------ input */

export type FocusKind = 'input' | 'button' | 'link' | 'control' | 'other';

export interface StageInput {
  pointer: { x: number; y: number; down: boolean; kind: 'mouse' | 'touch' | 'pen' | 'none'; inside: boolean; lastMove: number };
  scroll: { y: number; max: number; lastChange: number };
  viewport: { width: number; height: number };
  /** The focused element (keyboard or pointer focus) and what it is. `role` = its data-stage-focus value, if any. */
  focus: { el: Element | null; kind: FocusKind | null; role: string | null };
  theme: 'dark' | 'light';
  reducedMotion: boolean;
  /** Bumped on every change, so the on-demand renderer (reduced motion) knows to draw. */
  version: number;
}

export const stageInput: StageInput = {
  pointer: { x: -1, y: -1, down: false, kind: 'none', inside: false, lastMove: 0 },
  scroll: { y: 0, max: 1, lastChange: 0 },
  viewport: { width: 1, height: 1 },
  focus: { el: null, kind: null, role: null },
  theme: 'dark',
  reducedMotion: false,
  version: 0,
};

function classifyFocus(el: Element | null): FocusKind | null {
  if (!el || el === document.body) return null;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable) return 'input';
  if (tag === 'BUTTON') return 'button';
  if (tag === 'A') return 'link';
  if (el.getAttribute('role')) return 'control';
  return 'other';
}

let attached = 0;
let detach: (() => void) | null = null;

/** Attach window listeners (passive). Reference-counted; returns the matching detach. */
export function attachStageInput(): () => void {
  attached++;
  if (attached === 1) {
    const s = stageInput;
    const now = () => performance.now();
    const readTheme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark') as 'dark' | 'light';
    const readScroll = () => {
      const se = document.scrollingElement ?? document.documentElement;
      s.scroll.y = window.scrollY;
      s.scroll.max = Math.max(1, se.scrollHeight - window.innerHeight);
      s.scroll.lastChange = now();
      s.version++;
    };
    const readViewport = () => { s.viewport.width = window.innerWidth; s.viewport.height = window.innerHeight; s.version++; readScroll(); };
    const onPointer = (e: PointerEvent) => {
      s.pointer.x = e.clientX; s.pointer.y = e.clientY;
      s.pointer.kind = (e.pointerType as 'mouse' | 'touch' | 'pen') || 'mouse';
      s.pointer.inside = true; s.pointer.lastMove = now();
      if (e.type === 'pointerdown') s.pointer.down = true;
      else if (e.type === 'pointerup' || e.type === 'pointercancel') s.pointer.down = false;
      s.version++;
    };
    const onLeave = (e: PointerEvent | MouseEvent) => { if (!(e as MouseEvent).relatedTarget) { s.pointer.inside = false; s.pointer.down = false; s.version++; } };
    const onTouchEnd = () => { s.pointer.down = false; s.pointer.inside = false; s.version++; };
    const onFocus = () => {
      const el = document.activeElement;
      s.focus.el = el && el !== document.body ? el : null;
      s.focus.kind = classifyFocus(s.focus.el);
      s.focus.role = s.focus.el?.closest('[data-stage-focus]')?.getAttribute('data-stage-focus') ?? null;
      s.version++;
    };
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = () => { s.reducedMotion = mq.matches || new URLSearchParams(location.search).get('motion') === 'reduce'; s.version++; };
    const themeObserver = new MutationObserver(() => { const t = readTheme(); if (t !== s.theme) { s.theme = t; s.version++; } });
    s.theme = readTheme();
    onMq(); readViewport();
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    window.addEventListener('pointerup', onPointer, { passive: true });
    window.addEventListener('pointercancel', onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave as EventListener, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', readViewport, { passive: true });
    document.addEventListener('focusin', onFocus);
    const onFocusOut = () => queueMicrotask(onFocus);
    document.addEventListener('focusout', onFocusOut);
    mq.addEventListener('change', onMq);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    detach = () => {
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('pointerup', onPointer);
      window.removeEventListener('pointercancel', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave as EventListener);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('scroll', readScroll);
      window.removeEventListener('resize', readViewport);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onFocusOut);
      mq.removeEventListener('change', onMq);
      themeObserver.disconnect();
    };
  }
  return () => {
    attached = Math.max(0, attached - 1);
    if (attached === 0 && detach) { detach(); detach = null; }
  };
}

/** Convenience for components: fire a ripple from the centre of an element (e.g. a pressed button). */
export function rippleFrom(el: Element, strength = 1, tone: StageEventMap['ui:ripple']['tone'] = 'accent') {
  const r = el.getBoundingClientRect();
  emitStageEvent('ui:ripple', { x: r.left + r.width / 2, y: r.top + r.height / 2, strength, tone });
}
