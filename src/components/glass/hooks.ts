'use client';
/**
 * React bindings for the Liquid Glass engine. None of these load three.js; the engine is ~6 KB.
 */
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { createSpring, SPRING } from '@/lib/motion';
import { glass, type RefractOptions, type TrackOptions } from './engine/controller';
import type { GlassTier } from './engine/capability';

export const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Install the shared engine while mounted (reference-counted; safe to call from many components). */
export function useGlassEngine() {
  useEffect(() => glass.install(), []);
}

/** The current glass tier: 'css' | 'refract' | 'refract-full' (server: 'css'). */
export function useGlassTier(): GlassTier {
  return useSyncExternalStore((fn) => glass.subscribe(fn), () => glass.tier, () => 'css');
}

export interface UseGlassOptions {
  /** Pointer light / magnetic pull / press (false = off). */
  track?: TrackOptions | false;
  /** Refraction target (false = off). Pass a different element with `refractRef` (e.g. a button's glass body). */
  refract?: RefractOptions | false;
  refractRef?: RefObject<HTMLElement | null>;
  /** Adaptive transparency + ambient colour (floating surfaces). */
  adapt?: boolean;
}

/** Register an element with the engine. Options are read on mount and when `key` changes. */
export function useGlass(ref: RefObject<HTMLElement | null>, { track = {}, refract = false, refractRef, adapt = false }: UseGlassOptions, key: unknown = 0) {
  const opts = useRef({ track, refract, adapt });
  opts.current = { track, refract, adapt };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const off: Array<() => void> = [glass.install()];
    const o = opts.current;
    if (o.track) off.push(glass.track(el, o.track));
    const target = refractRef?.current ?? el;
    if (o.refract) off.push(glass.refract(target, o.refract));
    if (o.adapt) off.push(glass.adapt(el));
    return () => { for (let i = off.length - 1; i >= 0; i--) off[i](); };
  }, [ref, refractRef, key]);
}

/**
 * A liquid indicator that slides between items and stretches while it travels: the leading edge moves on a
 * fast spring, the trailing edge on the softer `liquid` spring, so the capsule elongates, then catches up.
 * Items are found inside `listRef` by `[data-ind-key="<key>"]`; the indicator is positioned with left/width
 * (it is absolutely positioned in the list, so this never affects page layout).
 */
export function useLiquidIndicator(listRef: RefObject<HTMLElement | null>, indRef: RefObject<HTMLElement | null>, activeKey: string | null, reduced: boolean) {
  const state = useRef<{ l: ReturnType<typeof createSpring>; r: ReturnType<typeof createSpring>; placed: boolean; raf: number } | null>(null);
  useIsoLayoutEffect(() => {
    const list = listRef.current, ind = indRef.current;
    if (!list || !ind) return;
    if (!state.current) state.current = { l: createSpring(0, SPRING.liquid), r: createSpring(0, SPRING.liquid), placed: false, raf: 0 };
    const st = state.current;
    const apply = () => {
      const l = st.l.value, r = Math.max(st.l.value + 4, st.r.value);
      ind.style.left = `${l.toFixed(2)}px`;
      ind.style.width = `${(r - l).toFixed(2)}px`;
    };
    const measure = () => {
      if (activeKey == null) return null;
      const el = list.querySelector<HTMLElement>(`[data-ind-key="${CSS.escape(activeKey)}"]`);
      if (!el) return null;
      return { l: el.offsetLeft, r: el.offsetLeft + el.offsetWidth };
    };
    const m = measure();
    if (!m) { ind.removeAttribute('data-ready'); return; }
    ind.setAttribute('data-ready', '');
    cancelAnimationFrame(st.raf);
    if (!st.placed || reduced) { st.l.snap(m.l); st.r.snap(m.r); st.placed = true; apply(); }
    else {
      const movingRight = m.l > st.l.value;
      // Leading edge: fast; trailing edge: liquid. Swap with direction.
      const fast = { ...SPRING.snappy, precision: 0.05 }, soft = { ...SPRING.liquid, stiffness: 190, precision: 0.05 };
      const lv = st.l.value, rv = st.r.value;
      st.l = createSpring(lv, movingRight ? soft : fast);
      st.r = createSpring(rv, movingRight ? fast : soft);
      st.l.target = m.l; st.r.target = m.r;
      let last = 0;
      const loop = (t: number) => {
        const dt = last ? (t - last) / 1000 : 1 / 60; last = t;
        const a = st.l.step(dt), b = st.r.step(dt);
        apply();
        if (!(a && b)) st.raf = requestAnimationFrame(loop);
      };
      st.raf = requestAnimationFrame(loop);
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
      const mm = measure(); if (!mm) return;
      if (Math.abs(mm.l - st.l.target) > 0.5 || Math.abs(mm.r - st.r.target) > 0.5) { cancelAnimationFrame(st.raf); st.l.snap(mm.l); st.r.snap(mm.r); apply(); }
    }) : null;
    ro?.observe(list);
    return () => { ro?.disconnect(); cancelAnimationFrame(st.raf); };
  }, [activeKey, reduced]);
}

/* ---------------------------------------------------------------- announcements */

let liveEl: HTMLElement | null = null;
/** Announce a short status to screen readers through one shared polite (or assertive) live region. */
export function announce(text: string, politeness: 'polite' | 'assertive' = 'polite') {
  if (typeof document === 'undefined' || !text) return;
  if (!liveEl || !liveEl.isConnected) {
    liveEl = document.createElement('div');
    liveEl.className = 'sr-only';
    liveEl.setAttribute('data-glass-live', '');
    document.body.appendChild(liveEl);
  }
  liveEl.setAttribute('aria-live', politeness);
  liveEl.setAttribute('role', politeness === 'assertive' ? 'alert' : 'status');
  liveEl.textContent = '';
  window.setTimeout(() => { if (liveEl) liveEl.textContent = text; }, 40);
}

/** Merge refs (React 19 passes ref as a prop). */
export function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>): React.RefCallback<T> {
  return (value) => {
    for (const r of refs) {
      if (typeof r === 'function') r(value);
      else if (r && typeof r === 'object') (r as React.RefObject<T | null>).current = value;
    }
  };
}
