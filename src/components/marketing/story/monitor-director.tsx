'use client';
import { useEffect, useRef } from 'react';
import { loadGsap } from '@/components/ui/motion';
import { SCROLL } from '@/lib/motion';

/**
 * Draws the monitoring trace with scroll on large screens: a beam travels along the twelve weeks, the line is
 * revealed behind it and each scan's marker and callout arrive as the beam reaches them. Scroll is the only
 * clock (scrub, no pin). Off below 1024 px and under reduced motion (the chart is then static and complete).
 * Initial states are set only once GSAP is loaded, so the chart never depends on this script.
 */
export function MonitorDirector() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const section = ref.current?.closest('section');
    const chart = section?.querySelector<HTMLElement>('[data-chart]');
    if (!chart) return;
    let revert: (() => void) | null = null;
    let disposed = false;
    loadGsap().then(({ gsap }) => {
      if (disposed) return;
      const mm = gsap.matchMedia();
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const band = chart.querySelector<HTMLElement>('[data-band]')!;
        const head = chart.querySelector<HTMLElement>('[data-head]')!;
        const scans = [...chart.querySelectorAll<HTMLElement>('[data-scan]')];
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: chart, start: 'top 78%', end: 'bottom 52%', scrub: SCROLL.scrub, invalidateOnRefresh: true },
        });
        tl.fromTo(band, { clipPath: 'inset(-20% 100% -20% 0%)' }, { clipPath: 'inset(-20% 0% -20% 0%)', duration: 1 }, 0);
        tl.fromTo(head, { x: 0, opacity: 1 }, { x: () => band.clientWidth, duration: 1 }, 0);
        tl.to(head, { opacity: 0, duration: 0.04 }, 0.97);
        scans.forEach((li) => {
          const i = Number(li.dataset.scan) - 1;
          const at = (i + 0.5) / 12;
          const parts = li.querySelectorAll<HTMLElement>('[data-callout], :scope > span:not([data-callout])');
          tl.fromTo(parts, { opacity: 0 }, { opacity: 1, duration: 0.035, ease: 'power2.out' }, Math.max(0, at - 0.012));
          const callout = li.querySelector<HTMLElement>('[data-callout]');
          if (callout) tl.fromTo(callout, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.07, ease: 'power3.out' }, at);
        });
        return () => tl.kill();
      });
      revert = () => mm.revert();
    }).catch(() => { /* static chart stays */ });
    return () => { disposed = true; revert?.(); };
  }, []);
  return <span ref={ref} hidden />;
}
