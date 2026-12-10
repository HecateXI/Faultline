'use client';
/** On phones a tab row can be wider than the screen: bring the current tab into view once, without animation. */
import { useEffect, useRef } from 'react';

export function ScrollActiveIntoView({ active }: { active: string | undefined }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const nav = ref.current?.parentElement;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    const r = active.getBoundingClientRect(), n = nav.getBoundingClientRect();
    if (r.right > n.right - 8 || r.left < n.left) nav.scrollLeft += r.left - n.left - 16;
  }, [active]);
  return <span ref={ref} hidden />;
}
