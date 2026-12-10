'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { defaultModeFor, stage } from './controller';
import { StagePoster } from './poster';

/**
 * <Stage/>: mounted ONCE in the root layout, first child of <body>. Server-renders the static poster and the
 * grain (so no page is ever flat black, with or without JavaScript or WebGL); on the client it lazily starts
 * the WebGL engine behind all content. Fixed, full viewport, z-index -1, aria-hidden, no pointer events.
 */
export function Stage() {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const initialMode = defaultModeFor(pathname ?? '/');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    stage.mount(el);
    return () => stage.unmount();
  }, []);

  useEffect(() => { stage.setRouteMode(defaultModeFor(pathname ?? '/')); }, [pathname]);

  return (
    <div ref={ref} className="stage" aria-hidden="true" data-mode={initialMode} suppressHydrationWarning>
      <StagePoster />
      <div className="stage-grain" />
    </div>
  );
}
