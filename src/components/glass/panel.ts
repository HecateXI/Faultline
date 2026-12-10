'use client';
/**
 * Shared machinery for floating glass (popovers, menus, selects, dialogs): anchored placement and the
 * "glass stretching out of its trigger" morph.
 *
 * The morph never squashes the material: the surface starts translated onto the trigger and scaled UNIFORMLY
 * (so the rim and radius stay proportional), clipped by a rounded inset with the trigger's aspect and radius;
 * it then grows to its own shape on the `liquid` spring (CSS linear(), 540 ms) while the content fades in
 * after 150 ms. Closing plays it back into the trigger. Reduced motion: a 120 ms fade.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useIsoLayoutEffect } from './hooks';

export type Placement = 'bottom-start' | 'bottom-end' | 'bottom' | 'top-start' | 'top-end' | 'top';

const LIQUID = 'linear(0, 0.053, 0.171, 0.309, 0.45, 0.58, 0.698, 0.791, 0.863, 0.92, 0.959, 0.986, 1.003, 1.013, 1.017, 1.019, 1.018, 1.016, 1.013, 1.011, 1.008, 1.006, 1.004, 1.003, 1.002, 1.001, 1, 1, 1)';
const LIQUID_FALLBACK = 'cubic-bezier(0.32, 0.72, 0, 1)';

const prefersReduced = () => typeof window !== 'undefined' && (window.matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).get('motion') === 'reduce');

function animate(el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions): Animation | null {
  try { return el.animate(frames, opts); }
  catch {
    try { return el.animate(frames, { ...opts, easing: LIQUID_FALLBACK }); } catch { return null; }
  }
}

/** Morph `surface` out of (or back into) `from`. Resolves when finished. */
export function morphFrom(surface: HTMLElement, content: HTMLElement | null, from: DOMRect, { reverse = false, radiusFrom, radiusTo = 22 }: { reverse?: boolean; radiusFrom?: number; radiusTo?: number } = {}): Promise<void> {
  surface.getAnimations().forEach((a) => a.cancel());
  content?.getAnimations().forEach((a) => a.cancel());
  if (prefersReduced()) {
    const a = animate(surface, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out', direction: reverse ? 'reverse' : 'normal', fill: 'both' });
    return (a?.finished ?? Promise.resolve()).then(() => { a?.cancel(); }, () => {});
  }
  const p = surface.getBoundingClientRect();
  if (!p.width || !p.height) return Promise.resolve();
  const s = Math.min(1, Math.max(0.2, Math.max(from.width / p.width, from.height / p.height)));
  const dx = from.left + from.width / 2 - (p.left + p.width / 2);
  const dy = from.top + from.height / 2 - (p.top + p.height / 2);
  // In the surface's own (unscaled) coordinates, the visible box is the trigger box divided by the scale.
  const ix = Math.max(0, (p.width - from.width / s) / 2), iy = Math.max(0, (p.height - from.height / s) / 2);
  const r0 = (radiusFrom ?? Math.min(from.height / 2, 999)) / s;
  const start: Keyframe = { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(4)})`, clipPath: `inset(${iy.toFixed(1)}px ${ix.toFixed(1)}px round ${r0.toFixed(1)}px)`, opacity: 0.4 };
  const end: Keyframe = { transform: 'translate(0px, 0px) scale(1)', clipPath: `inset(-48px round ${radiusTo + 48}px)`, opacity: 1 };
  surface.style.transformOrigin = 'center';
  const dur = reverse ? 340 : 540;
  const a = animate(surface, reverse ? [end, start] : [start, end], { duration: dur, easing: reverse ? 'cubic-bezier(0.5, 0, 0.75, 0)' : LIQUID, fill: 'both' });
  if (content) animate(content, reverse ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], reverse ? { duration: 120, fill: 'both' } : { duration: 260, delay: 150, easing: 'ease-out', fill: 'both' });
  return (a?.finished ?? Promise.resolve()).then(() => {
    if (!reverse) { a?.cancel(); content?.getAnimations().forEach((x) => x.cancel()); }
  }, () => {});
}

export interface PlaceResult { left: number; top: number; side: 'top' | 'bottom' }

export function placePanel(trigger: DOMRect, w: number, h: number, placement: Placement, gap = 8, margin = 8): PlaceResult {
  const vw = window.innerWidth, vh = window.innerHeight;
  const wantsTop = placement.startsWith('top');
  const below = vh - trigger.bottom - gap - margin, above = trigger.top - gap - margin;
  const side: 'top' | 'bottom' = wantsTop ? (above >= h || above > below ? 'top' : 'bottom') : (below >= h || below >= above ? 'bottom' : 'top');
  let left = placement.endsWith('start') ? trigger.left : placement.endsWith('end') ? trigger.right - w : trigger.left + trigger.width / 2 - w / 2;
  left = Math.max(margin, Math.min(vw - margin - w, left));
  const top = side === 'bottom' ? Math.min(trigger.bottom + gap, vh - margin - h) : Math.max(margin, trigger.top - gap - h);
  return { left, top, side };
}

export type PanelPhase = 'closed' | 'open' | 'closing';

/**
 * Open/close state for an anchored panel: mounts, positions (flip + clamp), morphs, closes on outside press,
 * Escape and Tab-out, repositions on scroll/resize, and returns focus to the trigger.
 */
export function useAnchoredPanel({ triggerRef, placement = 'bottom-start', matchWidth = false, onOpened }: {
  triggerRef: RefObject<HTMLElement | null>;
  placement?: Placement;
  matchWidth?: boolean;
  onOpened?: (panel: HTMLElement) => void;
}) {
  const [phase, setPhase] = useState<PanelPhase>('closed');
  const panelRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const onOpenedRef = useRef(onOpened);
  onOpenedRef.current = onOpened;

  const position = useCallback(() => {
    const t = triggerRef.current, p = panelRef.current;
    if (!t || !p) return;
    const tr = t.getBoundingClientRect();
    if (matchWidth) p.style.minWidth = `${Math.round(tr.width)}px`;
    const w = p.offsetWidth, h = p.offsetHeight;
    const { left, top, side } = placePanel(tr, w, h, placement);
    p.style.left = `${Math.round(left)}px`;
    p.style.top = `${Math.round(top)}px`;
    p.dataset.placement = side;
  }, [triggerRef, placement, matchWidth]);

  const open = useCallback(() => { if (phaseRef.current === 'closed') setPhase('open'); }, []);
  const close = useCallback((returnFocus = true) => {
    if (phaseRef.current !== 'open') return;
    setPhase('closing');
    const s = surfaceRef.current, t = triggerRef.current;
    const done = () => { setPhase('closed'); if (returnFocus) t?.focus({ preventScroll: true }); };
    if (s && t) morphFrom(s, contentRef.current, t.getBoundingClientRect(), { reverse: true }).then(done);
    else done();
  }, [triggerRef]);
  const toggle = useCallback(() => { if (phaseRef.current === 'open') close(); else open(); }, [open, close]);

  useIsoLayoutEffect(() => {
    if (phase !== 'open') return;
    const p = panelRef.current, s = surfaceRef.current, t = triggerRef.current;
    if (!p || !s || !t) return;
    position();
    morphFrom(s, contentRef.current, t.getBoundingClientRect());
    onOpenedRef.current?.(p);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'open') return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    };
    const onFocusOut = () => {
      requestAnimationFrame(() => {
        const a = document.activeElement;
        if (phaseRef.current === 'open' && a && a !== document.body && !panelRef.current?.contains(a) && !triggerRef.current?.contains(a)) close(false);
      });
    };
    let raf = 0;
    const onMove = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(position); };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocusOut);
    window.addEventListener('scroll', onMove, { passive: true, capture: true });
    window.addEventListener('resize', onMove, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocusOut);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      cancelAnimationFrame(raf);
    };
  }, [phase, close, position, triggerRef]);

  return { phase, isOpen: phase === 'open', mounted: phase !== 'closed', open, close, toggle, panelRef, surfaceRef, contentRef };
}

/** Keyboard roving focus for a list of items inside `container` (menus, listboxes). */
export function moveFocus(container: HTMLElement | null, selector: string, dir: 1 | -1 | 'first' | 'last') {
  if (!container) return;
  const items = Array.from(container.querySelectorAll<HTMLElement>(selector)).filter((el) => el.getAttribute('aria-disabled') !== 'true');
  if (!items.length) return;
  const i = items.indexOf(document.activeElement as HTMLElement);
  const next = dir === 'first' ? 0 : dir === 'last' ? items.length - 1 : i < 0 ? (dir === 1 ? 0 : items.length - 1) : (i + dir + items.length) % items.length;
  items[next].focus({ preventScroll: false });
}
