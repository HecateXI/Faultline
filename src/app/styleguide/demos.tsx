'use client';
/* Interactive demos for the style guide only. Not product code. */
import { useEffect, useRef, useState } from 'react';
import { LogoMark, type LogoState } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { AnimatedNumber, Magnetic, TextReveal, useAnimationGate, useReducedMotion } from '@/components/ui/motion';
import { ScoreDial } from '@/components/ui/score';
import { createSpring, cssEase, DURATION, EASE, SPRING, type EaseName, type SpringName } from '@/lib/motion';
import { IconArrowRight, IconRescan } from '@/components/icons';

/** Reads a CSS custom property from its own position in the tree (so scoped themes report their own value). */
export function TokenValue({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [v, setV] = useState('');
  useEffect(() => {
    const read = () => { if (ref.current) setV(getComputedStyle(ref.current).getPropertyValue(name).trim()); };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, [name]);
  return <span ref={ref} className="diag text-ink-3">{v || ' '}</span>;
}

export function LogoCycle() {
  const states: LogoState[] = ['idle', 'scanning', 'found', 'aligned'];
  const [i, setI] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => setI((n) => (n + 1) % states.length), 2200);
    return () => clearInterval(t);
  }, [reduced, states.length]);
  return (
    <div className="flex items-center gap-4">
      <LogoMark size={72} state={states[i]} />
      <div>
        <p className="text-sm font-[560] text-ink">Cycling states</p>
        <p className="diag">{states[i]}</p>
        <button type="button" className="link mt-1 text-xs" onClick={() => setI((n) => (n + 1) % states.length)}>Next state</button>
      </div>
    </div>
  );
}

export function EasingDemo() {
  const [on, setOn] = useState(false);
  const names = Object.keys(EASE) as EaseName[];
  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <Button variant="secondary" size="sm" onClick={() => setOn((v) => !v)} icon={<IconRescan size={14} />}>Play easings</Button>
        <span className="text-xs text-ink-3">Each marker travels for {DURATION.scene} ms with its curve.</span>
      </div>
      <div className="flex flex-col gap-3">
        {names.map((n) => (
          <div key={n} className="grid grid-cols-[7.5rem_1fr] items-center gap-4">
            <div><p className="text-sm font-[560] text-ink">{n}</p><p className="diag text-ink-3">{EASE[n].join(', ')}</p></div>
            <div className="relative h-6 border-b border-line [container-type:inline-size]">
              <span
                className="absolute bottom-0 left-0 block h-4 w-1.5 bg-ink"
                style={{ transform: on ? 'translateX(calc(100cqw - 6px))' : 'translateX(0)', transition: `transform ${DURATION.scene}ms ${cssEase(n)}` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Three markers follow the pointer, each on one spring preset. Runs only when visible. */
export function SpringDemo() {
  const area = useRef<HTMLDivElement>(null);
  const dots = useRef<Array<HTMLSpanElement | null>>([]);
  const active = useAnimationGate(area);
  const presets: SpringName[] = ['snappy', 'gentle', 'heavy'];
  const target = useRef({ x: 0.5, y: 0.5 });
  useEffect(() => {
    if (!active) return;
    const springs = presets.map((p) => ({ x: createSpring(0.5, SPRING[p]), y: createSpring(0.5, SPRING[p]) }));
    let raf = 0; let last = 0;
    const loop = (t: number) => {
      const dt = last ? (t - last) / 1000 : 1 / 60; last = t;
      springs.forEach((s, i) => {
        s.x.target = target.current.x; s.y.target = target.current.y; s.x.step(dt); s.y.step(dt);
        const el = dots.current[i]; if (el) el.style.transform = `translate(${(s.x.value * 100).toFixed(2)}cqw, ${(s.y.value * 100).toFixed(2)}cqh)`;
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return (
    <div>
      <div
        ref={area}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); target.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; }}
        onPointerLeave={() => { target.current = { x: 0.5, y: 0.5 }; }}
        className="strata relative h-48 overflow-hidden border border-line bg-surface [container-type:size]"
        aria-label="Spring demo: move the pointer over this area" role="img"
      >
        {presets.map((p, i) => (
          <span key={p} ref={(el) => { dots.current[i] = el; }} className="absolute left-0 top-0 -ml-1.5 -mt-1.5 block size-3" style={{ background: i === 0 ? 'var(--text)' : i === 1 ? 'var(--accent)' : 'var(--steel)', transform: 'translate(50cqw, 50cqh)' }} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
        {presets.map((p, i) => (
          <span key={p} className="inline-flex items-center gap-2 text-xs text-ink-2">
            <span className="size-2.5" style={{ background: i === 0 ? 'var(--text)' : i === 1 ? 'var(--accent)' : 'var(--steel)' }} />
            <span className="font-[560] text-ink">{p}</span><span className="diag">k {SPRING[p].stiffness} · c {SPRING[p].damping}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function NumberDemo() {
  const values = [61, 92, 34, 78, 100, 0];
  const [i, setI] = useState(0);
  return (
    <div className="flex flex-wrap items-center gap-8">
      <ScoreDial score={values[i]} size={148} numeral={<AnimatedNumber value={values[i]} from={0} />} showWord />
      <div>
        <p className="numeral text-4xl text-ink"><AnimatedNumber value={values[i] * 7} from={0} /></p>
        <p className="diag mt-1">demo value · numeric spring (no overshoot)</p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => setI((n) => (n + 1) % values.length)}>Next value</Button>
      </div>
    </div>
  );
}

export function RevealDemo() {
  const [k, setK] = useState(0);
  return (
    <div>
      <TextReveal key={k} as="p" split="lines" trigger="mount" className="display-m max-w-[18ch] text-ink">Until you look closer.</TextReveal>
      <TextReveal key={`w${k}`} as="p" split="words" trigger="mount" delay={0.3} className="lede mt-4 max-w-[36ch]">The beam passes, and the hairline faults appear one by one.</TextReveal>
      <Button variant="ghost" size="sm" className="mt-4" onClick={() => setK((n) => n + 1)} icon={<IconRescan size={14} />}>Replay</Button>
    </div>
  );
}

export function MagneticDemo() {
  return (
    <div className="flex flex-wrap items-center gap-6 py-6">
      <Magnetic><Button variant="accent" size="xl" iconRight={<IconArrowRight size={18} />}>Crash-test my site</Button></Magnetic>
      <span className="text-xs text-ink-3">Magnetic pull within 90 px, snappy spring, max 8 px. Off on touch and under reduced motion.</span>
    </div>
  );
}
