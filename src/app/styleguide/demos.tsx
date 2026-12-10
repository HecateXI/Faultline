'use client';
/* Interactive demos for the style guide only. Not product code. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LogoMark, type LogoState } from '@/components/brand/logo';
import { emitStageEvent, rippleFrom } from '@/components/stage/bus';
import { StageMode, useStageEvent, useStageLayer, useStageStatus } from '@/components/stage/hooks';
import type { StageMode as StageModeName } from '@/components/stage/types';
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

const DOT = ['var(--text)', 'var(--aurora-a)', 'var(--aurora-c)', 'var(--aurora-b)'];

/** Markers follow the pointer, each on one Liquid Aurora spring preset. Runs only when visible. */
export function SpringDemo() {
  const area = useRef<HTMLDivElement>(null);
  const dots = useRef<Array<HTMLSpanElement | null>>([]);
  const active = useAnimationGate(area);
  const presets: SpringName[] = ['press', 'magnetic', 'liquid', 'drift'];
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
        className="lg lg-frost relative h-48 overflow-hidden [container-type:size]"
        aria-label="Spring demo: move the pointer over this area" role="img"
      >
        {presets.map((p, i) => (
          <span key={p} ref={(el) => { dots.current[i] = el; }} className="absolute left-0 top-0 -ml-1.5 -mt-1.5 block size-3 rounded-full" style={{ background: DOT[i], boxShadow: `0 0 12px ${DOT[i]}`, transform: 'translate(50cqw, 50cqh)' }} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
        {presets.map((p, i) => (
          <span key={p} className="inline-flex items-center gap-2 text-xs text-ink-2">
            <span className="size-2.5 rounded-full" style={{ background: DOT[i] }} />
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


/* ------------------------------------------------------------------------------------------ Liquid Aurora */

/** The point-sampled symbol as a stage layer (placeholder particle layer, anchored to this box). */
export function SymbolParticlesDemo() {
  const ref = useRef<HTMLDivElement>(null);
  useStageLayer(() => import('@/components/stage/layers/symbol-particles-placeholder').then((m) => m.createSymbolParticles(ref.current!)), []);
  return <div ref={ref} className="relative aspect-square w-full max-w-[26rem]" aria-label="The Nullora symbol formed from particles (decorative)" role="img" />;
}

/** Live stage status + controls that emit the same events the product emits. */
export function StageLab() {
  const status = useStageStatus();
  const [mode, setMode] = useState<StageModeName | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const push = (s: string) => setLog((l) => [s, ...l].slice(0, 5));
  useStageEvent('stage:tier', (d) => push(`tier -> ${d.tier} (${d.reason})`));
  useStageEvent('theme:wave', (d) => push(`theme wave -> ${d.theme}`));
  const info = (globalThis as { __stage?: { status(): typeof status } }).__stage?.status().info ?? status.info;
  const rows: Array<[string, string]> = [
    ['state', status.state + (status.staticReason ? ` (${status.staticReason})` : '')],
    ['mode', status.mode],
    ['tier', info ? `${info.tier} · ${info.reason}` : '-'],
    ['canvas', info ? `${info.bufferWidth}x${info.bufferHeight} @ dpr ${info.dpr}` : '-'],
    ['frame', info ? `${info.frameMs} ms interval · ${info.jsMs} ms JS` : '-'],
    ['layers', info ? info.layers.join(', ') || 'none' : '-'],
    ['glow', info ? (info.glow ? 'on' : 'off') : '-'],
    ['motion', info ? (info.reducedMotion ? 'reduced (on-demand frames)' : 'full') : '-'],
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {mode && <StageMode mode={mode} />}
      <dl className="lg lg-frost grid grid-cols-[6rem_1fr] gap-x-4 gap-y-1.5 p-5 text-sm">
        {rows.map(([k, v]) => (<div key={k} className="contents"><dt className="diag text-ink-3">{k}</dt><dd className="mono min-w-0 break-words text-ink">{v}</dd></div>))}
      </dl>
      <div className="flex flex-col gap-4">
        <div>
          <p className="label mb-2">Scan events (product code emits these from real progress only)</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="md" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); emitStageEvent('scan:start', { url: 'example.com', origin: { x: r.left, y: r.top, width: r.width, height: r.height } }); push('scan:start'); }}>scan:start</Button>
            <Button variant="secondary" size="md" onClick={() => { emitStageEvent('scan:page', { url: '/contact', index: 1 }); push('scan:page'); }}>scan:page</Button>
            <Button variant="secondary" size="md" onClick={() => { emitStageEvent('scan:finding', { severity: 'critical', certainty: 'confirmed' }); push('scan:finding critical'); }}>scan:finding</Button>
            <Button variant="secondary" size="md" onClick={() => { emitStageEvent('scan:done', { findings: 1 }); push('scan:done'); }}>scan:done</Button>
            <Button variant="secondary" size="md" onClick={(e) => { rippleFrom(e.currentTarget, 1.2); push('ui:ripple'); }}>ui:ripple</Button>
          </div>
        </div>
        <div>
          <p className="label mb-2">Mode (route default: full on marketing, calm in the app and report)</p>
          <div className="flex flex-wrap gap-2">
            {(['full', 'calm', 'off'] as const).map((m) => <Button key={m} variant={mode === m ? 'primary' : 'ghost'} size="md" onClick={() => setMode(mode === m ? null : m)}>{m}</Button>)}
          </div>
        </div>
        <div>
          <p className="label mb-2">Quality override (reloads)</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {['ultra', 'high', 'medium', 'low', 'static'].map((q) => <a key={q} className="link" href={`?quality=${q}#stage`}>{q}</a>)}
            <a className="link" href="?#stage">auto</a>
          </div>
        </div>
        <ol className="diag min-h-[5rem] text-ink-2" aria-live="polite">{log.map((l, i) => <li key={i}>{l}</li>)}</ol>
      </div>
    </div>
  );
}

/** Drives --lg-x / --lg-y from the pointer so the CSS material's specular highlight follows the light. */
export function GlassSpecular({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  return (
    <div
      ref={ref}
      className={className}
      onPointerMove={(e) => {
        if (reduced) return;
        for (const el of ref.current?.querySelectorAll<HTMLElement>('.lg') ?? []) {
          const r = el.getBoundingClientRect();
          el.style.setProperty('--lg-x', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
          el.style.setProperty('--lg-y', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
        }
      }}
      onPointerLeave={() => { for (const el of ref.current?.querySelectorAll<HTMLElement>('.lg') ?? []) { el.style.removeProperty('--lg-x'); el.style.removeProperty('--lg-y'); } }}
    >
      {children}
    </div>
  );
}
