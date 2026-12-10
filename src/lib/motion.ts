/**
 * Motion system: named durations, easings, spring presets, GSAP defaults and a tiny dependency-free spring
 * solver. Pure module (no React, no DOM, no GSAP import) so server and client code can both read the values.
 * React hooks and components built on this live in `src/components/ui/motion.tsx` (client).
 * Rules and bans: docs/LIQUID_AURORA.md (motion language, binding) and docs/DESIGN_SYSTEM.md section "Motion".
 * CSS mirrors: `--dur-*` variables and the `ease-*` utilities in globals.css.
 *
 * Liquid Aurora in one line: light flows (slow, continuous, never bouncy), glass responds (fast springs with a
 * trace of overshoot, like a physical surface), data never overshoots (over-damped numbers).
 */

/** Durations in milliseconds. Pick by distance and meaning, not by taste. */
export const DURATION = {
  /** Colour/opacity feedback on press, toggles. */
  instant: 80,
  /** Hover, focus, small state changes. */
  quick: 140,
  /** Default UI transition: menus, tabs, badges appearing. */
  base: 220,
  /** Larger moves inside a view: panels, the beam on a button, line reveals. */
  slow: 420,
  /** Glass changing shape: a menu stretching out of its button, a capsule morphing, the selected-plan lens. */
  liquid: 520,
  /** Marketing scene beats (one headline reveal, a fragment group settling). */
  scene: 900,
  /** The theme-switch illumination wave crossing the interface. */
  wave: 1100,
  /** Whole-scene transforms (break-apart, reconstruction). Marketing only. */
  epic: 1600,
} as const;
export type DurationName = keyof typeof DURATION;

/** Cubic-bezier easings. Names describe the physical idea. */
export const EASE = {
  /** Arrive and settle (ease-out-quint). Default for anything entering or responding. */
  standard: [0.22, 1, 0.36, 1],
  /** Fragments returning into order (ease-out-expo). Long tail, no overshoot. */
  reconstruct: [0.16, 1, 0.3, 1],
  /** A surface giving way (ease-in-expo). Only for breaking apart and for exits that "snap". */
  fracture: [0.7, 0, 0.84, 0],
  /** Symmetric move between two resting states (ease-in-out-cubic-ish). Loops, camera moves. */
  settle: [0.65, 0, 0.35, 1],
  /** Constant velocity: beam sweeps and drawn traces. */
  beam: [0, 0, 1, 1],
  /** Glass stretching into a new shape: quick departure, very long soft arrival (no overshoot in CSS). */
  liquid: [0.32, 0.72, 0, 1],
  /** Light travelling across a surface or a heading: eases in and out, lingers at the end. */
  lumen: [0.45, 0, 0.2, 1],
} as const;
export type EaseName = keyof typeof EASE;
export const cssEase = (name: EaseName) => `cubic-bezier(${EASE[name].join(', ')})`;

/** GSAP ease strings that match EASE (use these in timelines, not ad-hoc eases). */
export const GSAP_EASE: Record<EaseName, string> = {
  standard: 'power4.out',
  reconstruct: 'expo.out',
  fracture: 'expo.in',
  settle: 'power2.inOut',
  beam: 'none',
  liquid: 'expo.out',
  lumen: 'power2.inOut',
};

/** gsap.defaults(GSAP_DEFAULTS) is applied by `loadGsap()` in src/components/ui/motion.tsx. */
export const GSAP_DEFAULTS = { duration: DURATION.slow / 1000, ease: GSAP_EASE.standard } as const;

/** ScrollTrigger conventions for pinned marketing scenes. */
export const SCROLL = {
  /** Seconds of smoothing between scroll position and scene progress. */
  scrub: 0.6,
  /** Pinned scene length in viewport heights (desktop). Mobile scenes are never pinned. */
  pinLength: 1.6,
  /** Minimum width (px) for pinned scenes and 3D; below it, scenes render statically or as simple reveals. */
  pinMinWidth: 768,
} as const;

/** Stagger rules (seconds). Total stagger for a group must stay under DURATION.scene. */
export const STAGGER = {
  /** Characters of a short display line (max ~24 chars). */
  chars: 0.018,
  /** Words of a headline. */
  words: 0.045,
  /** Lines of a headline or paragraph. */
  lines: 0.08,
  /** Rows of a list (findings, categories). Cap: 8 rows animated, the rest appear with the 8th. */
  rows: 0.05,
  maxRows: 8,
} as const;

/* -------------------------------------------------------------------------------------------------
 * Springs. Interaction physics (magnetic buttons, cursor following, number tweens, field pointer).
 * Semi-implicit Euler with fixed 1/240 s sub-steps: stable for every preset below at any frame rate.
 * ---------------------------------------------------------------------------------------------- */

export interface SpringConfig {
  /** Spring constant k (N/m in unit mass terms). Higher = faster. */
  stiffness: number;
  /** Damping coefficient c. Critical damping is 2 * sqrt(k * m). */
  damping: number;
  /** Mass m (default 1). */
  mass?: number;
  /** Settled when |x - target| and |v| are below this (default 0.001 in the value's units). */
  precision?: number;
}

export const SPRING = {
  /** Buttons, toggles, magnetic pull: fast, a hint of overshoot (zeta ~0.83). */
  snappy: { stiffness: 520, damping: 38 },
  /** Cursor-following and lenses: smooth, slight lag (zeta ~1.0). */
  gentle: { stiffness: 170, damping: 26 },
  /** The Fault Field surface: mass and inertia, closes over ~1.2 s (zeta ~1.16). */
  heavy: { stiffness: 60, damping: 18 },
  /**
   * Numbers (scores, counters): over-damped (zeta ~1.1). Never overshoots, so a displayed value never
   * passes the real one. Required for any figure that represents data.
   */
  numeric: { stiffness: 120, damping: 24 },
  /**
   * Liquid Aurora additions.
   * press: a glass surface compressing under a finger and releasing (zeta ~0.62: one visible rebound, gone
   * in ~250 ms). Scale 1 -> 0.965 on press, back on release.
   */
  press: { stiffness: 700, damping: 33 },
  /** Magnetic attraction toward the cursor (zeta ~0.7). Max travel 6 px for buttons, 10 px for the scan button. */
  magnetic: { stiffness: 260, damping: 22.5 },
  /** Glass morphs (menu stretching into shape, capsule indicator sliding between tabs) (zeta ~0.78). */
  liquid: { stiffness: 300, damping: 27 },
  /** Ambient inertia: light and particles following the cursor or scroll at a distance (zeta ~0.95). */
  drift: { stiffness: 40, damping: 12 },
} as const satisfies Record<string, SpringConfig>;
export type SpringName = keyof typeof SPRING;

/** Damping ratio zeta (1 = critical). Useful in tests and docs. */
export const dampingRatio = (c: SpringConfig) => c.damping / (2 * Math.sqrt(c.stiffness * (c.mass ?? 1)));

export interface SpringState { value: number; velocity: number }

const SUBSTEP = 1 / 240;

/**
 * Advance a spring toward `target` by `dt` seconds. Mutates and returns `state`.
 * dt is clamped to 1/15 s so a backgrounded tab does not explode the simulation.
 */
export function stepSpring(state: SpringState, target: number, config: SpringConfig, dt: number): SpringState {
  const m = config.mass ?? 1;
  let remaining = Math.min(Math.max(dt, 0), 1 / 15);
  while (remaining > 0) {
    const h = Math.min(SUBSTEP, remaining);
    const force = -config.stiffness * (state.value - target) - config.damping * state.velocity;
    state.velocity += (force / m) * h;
    state.value += state.velocity * h;
    remaining -= h;
  }
  return state;
}

export const isSettled = (state: SpringState, target: number, config: SpringConfig) => {
  const p = config.precision ?? 0.001;
  return Math.abs(state.value - target) < p && Math.abs(state.velocity) < p;
};

/** A 1-D spring you can retarget at any time. Drive it with `step(dt)` from your own rAF loop. */
export function createSpring(initial: number, config: SpringConfig) {
  const state: SpringState = { value: initial, velocity: 0 };
  let target = initial;
  return {
    get value() { return state.value; },
    get velocity() { return state.velocity; },
    get target() { return target; },
    set target(t: number) { target = t; },
    /** Jump without animation (e.g. reduced motion). */
    snap(v: number) { state.value = v; state.velocity = 0; target = v; },
    step(dt: number) { stepSpring(state, target, config, dt); if (isSettled(state, target, config)) { state.value = target; state.velocity = 0; return true; } return false; },
    get settled() { return isSettled(state, target, config); },
  };
}
export type Spring = ReturnType<typeof createSpring>;

/**
 * Animate a value with a spring on requestAnimationFrame (browser only). Returns a cancel function.
 * `onUpdate` receives the current value every frame; `onRest` fires once when settled.
 */
export function animateSpring(opts: { from: number; to: number; config?: SpringConfig; onUpdate: (v: number) => void; onRest?: () => void }): () => void {
  const config = opts.config ?? SPRING.gentle;
  const s = createSpring(opts.from, config);
  s.target = opts.to;
  let raf = 0; let last = 0; let cancelled = false;
  const frame = (t: number) => {
    if (cancelled) return;
    const dt = last ? (t - last) / 1000 : 1 / 60; last = t;
    const done = s.step(dt);
    opts.onUpdate(s.value);
    if (done) { opts.onRest?.(); return; }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelled = true; cancelAnimationFrame(raf); };
}

/** Clamp, lerp and map helpers shared by scenes. */
export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Map v from [a,b] to [0,1], clamped. Use to derive sub-progress from a scene's scroll progress. */
export const progressIn = (v: number, a: number, b: number) => clamp((v - a) / (b - a));

/**
 * What may animate (enforced in review):
 * - transform and opacity (compositor-only), stroke-dashoffset on small SVGs, CSS variables read by shaders.
 * - Never animate layout properties (width/height/top/left/margin) on scroll; never animate box-shadow loops.
 */
export const ANIMATABLE = ['transform', 'opacity', 'stroke-dashoffset', 'clip-path', 'filter (one-off only)'] as const;
