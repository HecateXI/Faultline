'use client';
import { useEffect } from 'react';

/**
 * Marks elements carrying `data-observe` inside the element with id `scope` with `data-inview` once they are
 * well inside the viewport. CSS does the rest (short, meaningful transitions in the flow layout). Without
 * JavaScript, or with reduced motion, the CSS shows the final state, so nothing depends on this.
 */
export function InViewMarker({ scope }: { scope: string }) {
  useEffect(() => {
    const root = document.getElementById(scope);
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const els = [...root.querySelectorAll<HTMLElement>('[data-observe]')];
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { (e.target as HTMLElement).dataset.inview = ''; io.unobserve(e.target); }
      }
    }, { rootMargin: '0px 0px -22% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [scope]);
  return null;
}
