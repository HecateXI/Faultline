'use client';
/**
 * The hero's visual island: the Fault Field in a reserved, fixed-aspect frame, steered by the pointer over
 * the whole hero and by the hero's scroll position. The scanner reaches the field through HeroFieldContext.
 * The frame is wrapped in a named <ViewTransition> so the field can continue into the scan page
 * (/r/[token] should render its field inside <ViewTransition name="fault-field" share="fl-field-morph">).
 */
import { createContext, use, useEffect, useRef, ViewTransition, type ReactNode, type RefObject } from 'react';
import { FaultField, type FaultFieldHandle, type TierName } from '@/components/fault-field';
import { cn } from '@/lib/cn';

const HeroFieldContext = createContext<RefObject<FaultFieldHandle | null> | null>(null);

/** The field handle for components inside the hero (null until/unless the live field runs). */
export function useHeroField(): RefObject<FaultFieldHandle | null> | null {
  return use(HeroFieldContext);
}

export function HeroFieldProvider({ children }: { children: ReactNode }) {
  const ref = useRef<FaultFieldHandle | null>(null);
  return <HeroFieldContext value={ref}>{children}</HeroFieldContext>;
}

export function HeroStage({ still, className, frameClassName, debug, tier }: { still: ReactNode; className?: string; frameClassName?: string; debug?: boolean; tier?: TierName }) {
  const ref = use(HeroFieldContext);
  const stageRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  // Pointer target = the whole hero section (the field reacts while the visitor reads and types).
  useEffect(() => { sectionRef.current = stageRef.current?.closest('section') ?? null; }, []);

  // Scroll: the surface tilts and splits as the hero scrolls away. Passive listener, one update per frame.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const section = sectionRef.current;
      if (!section || !ref?.current) return;
      const r = section.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height * 0.85)));
      ref.current.setScroll(p);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => { window.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [ref]);

  return (
    <div ref={stageRef} className={cn('pointer-events-none', className)} aria-hidden="true">
      <ViewTransition name="fault-field" share="fl-field-morph" exit="fl-field-exit" default="none">
        <div className={frameClassName ?? 'relative'}>
          <FaultField
            ref={ref ?? undefined}
            fallback={still}
            pointerTarget={sectionRef}
            debug={debug}
            tier={tier}
            onModeChange={(m) => { if (m === 'live') ref?.current?.setScroll(0); }}
          />
        </div>
      </ViewTransition>
    </div>
  );
}
