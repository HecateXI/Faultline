'use client';
/**
 * Client motion primitives. Values come from src/lib/motion.ts; rules from docs/DESIGN_SYSTEM.md ("Motion").
 * Everything here honours prefers-reduced-motion and pauses when off-screen or when the tab is hidden.
 */
import { createElement, useEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ElementType, type ReactNode, type RefObject } from 'react';
import { cn } from '@/lib/cn';
import { createSpring, GSAP_DEFAULTS, GSAP_EASE, SPRING, STAGGER, DURATION, type SpringConfig } from '@/lib/motion';

/* ------------------------------------------------------------------ GSAP (lazy) */

type GsapBundle = {
  gsap: typeof import('gsap').gsap;
  ScrollTrigger: typeof import('gsap/ScrollTrigger').ScrollTrigger;
  SplitText: typeof import('gsap/SplitText').SplitText;
};
let gsapPromise: Promise<GsapBundle> | null = null;

/**
 * Load GSAP + ScrollTrigger + SplitText on demand (keeps them out of pages that do not animate),
 * register plugins once and apply the house defaults. All GSAP plugins are free since 3.13
 * ("Standard 'no charge' license", see node_modules/gsap/package.json).
 */
export function loadGsap(): Promise<GsapBundle> {
  if (!gsapPromise) {
    gsapPromise = Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('gsap/SplitText')]).then(([g, st, sp]) => {
      const gsap = g.gsap;
      gsap.registerPlugin(st.ScrollTrigger, sp.SplitText);
      gsap.defaults({ ...GSAP_DEFAULTS });
      return { gsap, ScrollTrigger: st.ScrollTrigger, SplitText: sp.SplitText };
    });
  }
  return gsapPromise;
}

/* ------------------------------------------------------------------ environment hooks */

function subscribeMedia(query: string) {
  return (cb: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener('change', cb);
    return () => m.removeEventListener('change', cb);
  };
}
const reducedQuery = '(prefers-reduced-motion: reduce)';
const subscribeReduced = subscribeMedia(reducedQuery);

/** True when the user asked for reduced motion. Server render assumes false; corrected on hydration. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduced, () => window.matchMedia(reducedQuery).matches, () => false);
}

const coarseQuery = '(pointer: coarse)';
const subscribeCoarse = subscribeMedia(coarseQuery);
/** True on touch-first devices (no hover physics there). */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(subscribeCoarse, () => window.matchMedia(coarseQuery).matches, () => false);
}

function subscribeVisibility(cb: () => void) {
  document.addEventListener('visibilitychange', cb);
  return () => document.removeEventListener('visibilitychange', cb);
}
/** False while the tab is hidden. Stop rAF loops when false. */
export function usePageVisible(): boolean {
  return useSyncExternalStore(subscribeVisibility, () => document.visibilityState === 'visible', () => true);
}

/** IntersectionObserver as a hook. `once` keeps it true after the first intersection. */
export function useInView(ref: RefObject<Element | null>, { rootMargin = '0px', threshold = 0, once = false }: { rootMargin?: string; threshold?: number; once?: boolean } = {}): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setInView(true); return; }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setInView(true); if (once) io.disconnect(); }
      else if (!once) setInView(false);
    }, { rootMargin, threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin, threshold, once]);
  return inView;
}

/**
 * The gate every continuous animation must pass: on screen AND tab visible AND motion allowed.
 * Render loops (WebGL, canvas, rAF) run only while this is true.
 */
export function useAnimationGate(ref: RefObject<Element | null>, rootMargin = '120px'): boolean {
  const inView = useInView(ref, { rootMargin });
  const visible = usePageVisible();
  const reduced = useReducedMotion();
  return inView && visible && !reduced;
}

/* ------------------------------------------------------------------ magnetic behaviour */

/**
 * Magnetic pull: the element drifts toward the pointer when it is within `radius` px of the element's
 * centre, on the `snappy` spring, and springs back when the pointer leaves. Off for touch and reduced motion.
 * Use on at most one or two primary actions per view.
 */
export function useMagnetic(ref: RefObject<HTMLElement | null>, { strength = 0.22, radius = 90, max = 8, config = SPRING.snappy as SpringConfig } = {}) {
  const reduced = useReducedMotion();
  const coarse = useCoarsePointer();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced || coarse) return;
    const sx = createSpring(0, config), sy = createSpring(0, config);
    let raf = 0; let last = 0; let running = false;
    const loop = (t: number) => {
      const dt = last ? (t - last) / 1000 : 1 / 60; last = t;
      const a = sx.step(dt), b = sy.step(dt);
      el.style.transform = `translate3d(${sx.value.toFixed(2)}px, ${sy.value.toFixed(2)}px, 0)`;
      if (a && b) { running = false; last = 0; if (sx.value === 0 && sy.value === 0) el.style.transform = ''; return; }
      raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!running) { running = true; raf = requestAnimationFrame(loop); } };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const reach = radius + Math.max(r.width, r.height) / 2;
      const inside = Math.hypot(dx, dy) < reach;
      const clampV = (v: number) => Math.max(-max, Math.min(max, v));
      sx.target = inside ? clampV(dx * strength) : 0;
      sy.target = inside ? clampV(dy * strength) : 0;
      kick();
    };
    const onLeave = () => { sx.target = 0; sy.target = 0; kick(); };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove); document.removeEventListener('pointerleave', onLeave); el.style.transform = ''; };
  }, [ref, reduced, coarse, strength, radius, max, config]);
}

/** Wrapper that makes its child magnetic. Put a Button or ButtonLink inside. */
export function Magnetic({ children, className, strength, radius }: { children: ReactNode; className?: string; strength?: number; radius?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useMagnetic(ref, { strength, radius });
  return <span ref={ref} className={cn('inline-flex will-change-transform', className)}>{children}</span>;
}

/* ------------------------------------------------------------------ AnimatedNumber */

/**
 * A number that moves to its new value on the over-damped `numeric` spring (never overshoots, so it never
 * displays a value the data does not have). Screen readers get only the final value.
 * `from` animates on first mount (e.g. a score counting up from 0 when it first appears).
 */
export function AnimatedNumber({ value, from, format = (n) => Math.round(n).toString(), className, config = SPRING.numeric }: { value: number; from?: number; format?: (n: number) => string; className?: string; config?: SpringConfig }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const spring = useRef(createSpring(from ?? value, config));
  const [display, setDisplay] = useState(() => format(from ?? value));
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    const s = spring.current;
    if (reduced) { s.snap(value); setDisplay(format(value)); return; }
    if (!inView) return;
    s.target = value;
    let raf = 0; let last = 0;
    const loop = (t: number) => {
      const dt = last ? (t - last) / 1000 : 1 / 60; last = t;
      const done = s.step(dt);
      setDisplay(format(s.value));
      if (!done) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced, inView, format]);
  return (
    <span ref={ref} className={cn('tabular', className)}>
      <span aria-hidden="true">{display}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ TextReveal */

type RevealSplit = 'lines' | 'words' | 'chars';

/**
 * Masked text reveal with GSAP SplitText. Server-renders the plain text (SEO, no-JS); on the client it
 * splits after fonts are ready and slides each line/word/char up from behind a mask.
 * Rules: never on the LCP element (the hero headline renders immediately); one reveal per act headline;
 * no reveals in the app or report. Under reduced motion the text is simply shown.
 */
export function TextReveal<T extends ElementType = 'h2'>({ as, children, split = 'lines', trigger = 'view', delay = 0, className, ...rest }: { as?: T; children: string; split?: RevealSplit; trigger?: 'view' | 'mount'; delay?: number; className?: string } & Omit<ComponentProps<T>, 'children' | 'className'>) {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const [state, setState] = useState<'pending' | 'done'>('pending');
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced) { setState('done'); return; }
    let cancelled = false;
    let cleanup = () => {};
    const run = async () => {
      const { gsap, SplitText } = await loadGsap();
      if (document.fonts?.ready) await document.fonts.ready;
      if (cancelled) return;
      const types = split === 'chars' ? 'lines,words,chars' : split === 'words' ? 'lines,words' : 'lines';
      const st = SplitText.create(el, { type: types, mask: 'lines', aria: 'auto', linesClass: 'fl-line' });
      const targets = split === 'chars' ? st.chars : split === 'words' ? st.words : st.lines;
      const stagger = split === 'chars' ? STAGGER.chars : split === 'words' ? STAGGER.words : STAGGER.lines;
      gsap.set(targets, { yPercent: 110 });
      setState('done');
      const play = () => gsap.to(targets, { yPercent: 0, duration: DURATION.scene / 1000, ease: GSAP_EASE.reconstruct, stagger, delay, onComplete: () => st.revert() });
      if (trigger === 'mount') { play(); cleanup = () => st.revert(); return; }
      const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); play(); } }, { rootMargin: '0px 0px -12% 0px' });
      io.observe(el);
      cleanup = () => { io.disconnect(); st.revert(); };
    };
    run().catch(() => setState('done'));
    return () => { cancelled = true; cleanup(); };
  }, [reduced, split, trigger, delay]);
  return createElement(as ?? 'h2', { ...rest, ref, className, 'data-reveal': state }, children);
}
