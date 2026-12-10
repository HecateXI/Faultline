'use client';
import { useEffect, useRef, useState } from 'react';
import { IconMoon, IconSun } from '@/components/icons';
import { glass } from '@/components/glass/engine/controller';
import { cn } from '@/lib/cn';

/**
 * Inline script (in <head>) that runs before paint: sets data-theme from localStorage ('fl-theme') or the
 * OS preference (no flash), and flags that JavaScript runs (`html.js`, used by TextReveal's pending state).
 */
export const themeScript = `(function(){var d=document.documentElement;d.classList.add('js');try{var t=localStorage.getItem('fl-theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}d.dataset.theme=t}catch(e){d.dataset.theme='light'}})()`;

export type Theme = 'light' | 'dark';

export interface SetThemeOptions {
  /** Where the illumination wave starts: an element (its centre) or a viewport point. Default: the last pointer
   *  position if recent, else the top right corner (where the toggle usually lives). */
  origin?: Element | { x: number; y: number } | null;
}

let lastPointer = { x: -1, y: -1, t: 0 };
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => { lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { passive: true, capture: true });
}

function resolveOrigin(origin: SetThemeOptions['origin']): { x: number; y: number } {
  if (origin && 'getBoundingClientRect' in origin) {
    const r = origin.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  if (origin) return origin;
  if (performance.now() - lastPointer.t < 1500 && lastPointer.x >= 0) return { x: lastPointer.x, y: lastPointer.y };
  return { x: window.innerWidth - 40, y: 32 };
}

/**
 * Set the theme for this browser and notify listeners (WebGL scenes re-read their colours on this event).
 *
 * The switch is a wave of light, not a fade: with the View Transitions API the new theme is revealed by a
 * soft-edged circle expanding from the origin over `--dur-wave` (every pixel is either the old or the new theme,
 * so text never passes through a low-contrast grey); the stage draws its ring of light (uWave) from the same
 * point and glass rims catch the light as the wave passes. Without the API: instant switch + the stage's ring
 * and the rim wave. Reduced motion: instant.
 */
export function setTheme(next: Theme, opts: SetThemeOptions = {}) {
  const root = document.documentElement;
  const apply = () => {
    root.dataset.theme = next;
    try { localStorage.setItem('fl-theme', next); } catch {}
    window.dispatchEvent(new CustomEvent('fl-theme', { detail: next }));
  };
  if (root.dataset.theme === next) { apply(); return; }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).get('motion') === 'reduce';
  const o = resolveOrigin(opts.origin);
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
  if (reduced || typeof doc.startViewTransition !== 'function' || root.hasAttribute('data-theme-wave')) {
    apply();
    if (!reduced) glass.waveFrom(o);
    return;
  }
  const far = Math.max(Math.hypot(o.x, o.y), Math.hypot(innerWidth - o.x, o.y), Math.hypot(o.x, innerHeight - o.y), Math.hypot(innerWidth - o.x, innerHeight - o.y));
  root.style.setProperty('--wave-x', `${o.x.toFixed(0)}px`);
  root.style.setProperty('--wave-y', `${o.y.toFixed(0)}px`);
  root.style.setProperty('--wave-end', `${Math.ceil(far + 100)}px`);
  root.setAttribute('data-theme-wave', '');
  // SVG backdrop filters cannot be snapshotted by View Transitions in Chromium: suspend refraction meanwhile.
  const resume = glass.suspendRefraction();
  try {
    const vt = doc.startViewTransition(() => { apply(); });
    glass.waveFrom(o);
    vt.finished.finally(() => { root.removeAttribute('data-theme-wave'); resume(); });
  } catch {
    root.removeAttribute('data-theme-wave');
    resume();
    apply();
  }
}

/**
 * Theme toggle: a round control of clear glass; the sun and moon turn into each other. The wave starts at the
 * toggle. Pass `className` to size or place it (it adds to the glass classes).
 */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setThemeState] = useState<Theme | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const read = () => setThemeState((document.documentElement.dataset.theme as Theme) || 'light');
    read();
    window.addEventListener('fl-theme', read);
    return () => window.removeEventListener('fl-theme', read);
  }, []);
  useEffect(() => glass.install(), []);
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next, { origin: ref.current });
    setThemeState(next);
  };
  return (
    <button
      ref={ref}
      type="button" onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      data-lg-track=""
      className={cn('gtheme lgb lgb-ghost inline-flex size-11 items-center justify-center rounded-full text-ink-2 hover:text-ink md:size-10', className)}
    >
      <span className="gt-stack" aria-hidden="true">
        <IconMoon size={18} className="gt-moon" />
        <IconSun size={18} className="gt-sun" />
      </span>
    </button>
  );
}
