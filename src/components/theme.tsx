'use client';
import { useEffect, useState } from 'react';
import { IconMoon, IconSun } from '@/components/icons';
import { cn } from '@/lib/cn';

/**
 * Inline script (in <head>) that runs before paint: sets data-theme from localStorage ('fl-theme') or the
 * OS preference (no flash), and flags that JavaScript runs (`html.js`, used by TextReveal's pending state).
 */
export const themeScript = `(function(){var d=document.documentElement;d.classList.add('js');try{var t=localStorage.getItem('fl-theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}d.dataset.theme=t}catch(e){d.dataset.theme='light'}})()`;

export type Theme = 'light' | 'dark';

/** Set the theme for this browser and notify listeners (WebGL scenes re-read their colours on this event). */
export function setTheme(next: Theme) {
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('fl-theme', next); } catch {}
  window.dispatchEvent(new CustomEvent('fl-theme', { detail: next }));
}

export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setThemeState] = useState<Theme | null>(null);
  useEffect(() => { setThemeState((document.documentElement.dataset.theme as Theme) || 'light'); }, []);
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    setThemeState(next);
  };
  return (
    <button
      type="button" onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      className={className ?? cn('inline-flex size-11 items-center justify-center rounded-md text-ink-2 transition-colors duration-(--dur-quick) hover:bg-surface-2 hover:text-ink md:size-9')}
    >
      {/* Before hydration both icons are hidden by theme so the right one shows without a flash */}
      <IconMoon size={18} className="[[data-theme=dark]_&]:hidden" />
      <IconSun size={18} className="hidden [[data-theme=dark]_&]:block" />
    </button>
  );
}
