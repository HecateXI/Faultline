'use client';
/**
 * Particle engine lab (development and QA only). Every formation and transition, scroll-style scrubbing, the
 * scan graph API, fractures, pulses, beam, focus lean, live numbers and a GPU bench. Test controls that emit
 * stage scan events are labelled as tests: the product only emits them from real scanner progress.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { HERO_SEQUENCE, ParticleField, useParticleDirector } from '@/components/particles';
import { FORMATIONS, type Certainty, type FormationName, type GraphNodeView, type MorphOrder, type Severity } from '@/components/particles/types';
import { emitStageEvent } from '@/components/stage/bus';
import { stage } from '@/components/stage/controller';
import { ThemeToggle } from '@/components/theme';

const SCRUB: FormationName[] = ['scatter', 'site', 'layers', 'fracture', 'fragments', 'timeline', 'symbol'];
const btn = 'lg lg-frost lg-capsule min-h-9 px-3 text-[0.8125rem] font-medium text-ink hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-40';
const label = 'diag text-ink-3';

export function ParticleLab({ brand, formation, auto, panel, scan }: { brand: string; formation?: string; auto: boolean; panel: boolean; scan: boolean }) {
  const start = (FORMATIONS as readonly string[]).includes(formation ?? '') ? (formation as FormationName) : undefined;
  const director = useParticleDirector({
    sequence: auto ? HERO_SEQUENCE : [],
    initial: start ?? (auto ? undefined : 'waves'),
    enter: !start,
    scan,
    formations: { text: { text: brand } },
  });
  const heroRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const siteRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(panel);
  const [showDom, setShowDom] = useState(false);
  const [duration, setDuration] = useState(2.4);
  const [order, setOrder] = useState<MorphOrder>('random');
  const [scrub, setScrub] = useState(0);
  const [sev, setSev] = useState<Severity>('high');
  const [cert, setCert] = useState<Certainty>('confirmed');
  const [stats, setStats] = useState('');
  const [bench, setBench] = useState('');
  const [nodes, setNodes] = useState<GraphNodeView[]>([]);
  const pageCount = useRef(0);

  useEffect(() => {
    // QA handles for scripted recordings (lab only)
    Object.assign(window, { __particles: director, __stageEmit: emitStageEvent });
    director.setAvoid([titleRef.current]);
    director.prepare('site', { element: siteRef.current });
    director.prepare('layers', { element: siteRef.current });
  }, [director]);

  // live numbers + node labels
  useEffect(() => {
    let raf = 0;
    const iv = window.setInterval(() => {
      const s = director.stats;
      const st = stage.status();
      const i = st.info;
      setStats([
        `stage ${st.state} · ${st.mode} · tier ${i?.tier ?? '-'} (${i?.reason ?? st.staticReason ?? ''})`,
        `frame ${i?.frameMs ?? '-'} ms · stage JS ${i?.jsMs ?? '-'} ms · dpr ${i?.dpr ?? '-'} · buffer ${i?.bufferWidth ?? '-'}x${i?.bufferHeight ?? '-'}`,
        s ? `particles ${s.count.toLocaleString('en')} (${s.textureSize.join('x')}, ${s.precision}) · layer JS ${s.jsMs} ms` : 'particles: loading',
        s ? `calls ${s.calls} · points ${s.points.toLocaleString('en')} · ${s.from} -> ${s.to} ${s.morph}` : '',
        s ? `data builds ${s.dataBuilds} (last ${s.lastBuildMs} ms) · memory ${JSON.stringify(director.debug?.memory() ?? {})}` : '',
        `status ${director.status}`,
      ].join('\n'));
    }, 500);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const n = director.getNodes();
      setNodes((prev) => (prev.length === n.length && prev.every((p, k) => Math.abs(p.x - n[k].x) < 0.5 && Math.abs(p.y - n[k].y) < 0.5 && p.severity === n[k].severity) ? prev : n.map((v) => ({ ...v }))));
    };
    raf = requestAnimationFrame(loop);
    return () => { window.clearInterval(iv); cancelAnimationFrame(raf); };
  }, [director]);

  const go = (name: FormationName) => director.setFormation(name, { duration, order, element: name === 'site' || name === 'layers' ? siteRef.current : undefined });
  const centre = () => {
    const r = heroRef.current!.getBoundingClientRect();
    return { x: r.left + r.width * 0.42, y: r.top + r.height * 0.36 };
  };
  const addPage = () => {
    const paths = ['/', '/pricing', '/contact', '/blog', '/blog/opening-hours', '/products', '/products/lamp', '/products/chair', '/about', '/faq', '/checkout', '/blog/new-menu'];
    if (director.nodes.length === 0) director.addNode({ id: 'root', url: 'https://example.test/' });
    const p = paths[(pageCount.current++ % (paths.length - 1)) + 1];
    director.setFormation('graph', { duration: 2.2, order: 'radial' });
    director.addNode({ url: `https://example.test${p}${pageCount.current > paths.length ? `?v=${pageCount.current}` : ''}` });
  };
  const testBus = useMemo(() => ({
    start: () => emitStageEvent('scan:start', { url: 'https://example.test/', origin: { ...centre(), width: 0, height: 0 } }),
    page: () => { const p = ['/pricing', '/contact', '/blog', '/blog/a', '/about', '/faq'][pageCount.current++ % 6]; emitStageEvent('scan:page', { url: `https://example.test${p}`, index: pageCount.current }); },
    finding: () => emitStageEvent('scan:finding', { severity: sev, certainty: cert, page: director.nodes[director.nodes.length - 1]?.url ?? undefined }),
    done: () => emitStageEvent('scan:done', { findings: 1 }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [sev, cert, director]);

  return (
    <>
      <section ref={heroRef} data-aurora="scan" className="relative isolate min-h-[100svh] overflow-hidden">
        <ParticleField director={director} className="absolute inset-0" />
        <div className="relative z-10 mx-auto flex min-h-[100svh] max-w-page flex-col justify-end gap-6 px-gutter pb-[12vh] pt-24">
          <p className="diag text-ink-3">Particle engine lab · {director.status}</p>
          <h1 ref={titleRef} className="display-l max-w-[14ch] text-[clamp(2.4rem,1rem+4.2vw,5.4rem)] leading-[0.98] text-ink">A field that finds the cracks.</h1>
          <form className="flex max-w-[34rem] gap-3" onSubmit={(e) => { e.preventDefault(); rippleAndStart(); }} data-stage-focus="scan">
            <label className="sr-only" htmlFor="lab-url">Website address</label>
            <input id="lab-url" className="lg lg-frost lg-capsule min-h-12 flex-1 px-5 text-ink placeholder:text-ink-3" placeholder="yourshop.com (focus me)" />
            <button type="submit" className={btn + ' min-h-12 px-5'}>Pulse</button>
          </form>
        </div>
        <div ref={siteRef} aria-hidden="true" className="pointer-events-none absolute left-[22%] top-[9%] hidden h-[44%] w-[42%] rounded-xl border border-[var(--border-strong)] p-4 transition-opacity md:block" style={{ opacity: showDom ? 0.6 : 0 }}>
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2"><span className="h-4 w-10 rounded bg-[var(--surface-3)]" /><span className="text-[11px] text-ink-2">Menu · Shop · Visit · Book</span><span className="rounded-full border border-[var(--border-strong)] px-3 py-1 text-[11px] text-ink">Book a table</span></div>
          <div className="mt-4 grid grid-cols-2 gap-4"><div><p className="text-lg font-semibold text-ink">Fresh bread daily</p><p className="mt-1 text-[11px] leading-snug text-ink-2">Open every day from seven. Order online for pickup or delivery around town.</p><span className="mt-3 inline-block rounded-full border border-[var(--border-strong)] px-3 py-1 text-[11px] text-ink">Order now</span></div><div className="h-24 rounded-lg bg-[var(--surface-3)]" style={{ backgroundImage: 'linear-gradient(135deg, var(--surface-2), var(--surface-3))' }} /></div>
          <div className="mt-4 grid grid-cols-3 gap-3">{[0, 1, 2].map((i) => <div key={i} className="rounded-lg border border-[var(--border)] p-2"><p className="text-[11px] text-ink">Card {i + 1}</p><p className="text-[10px] text-ink-3">Two short lines of text here</p></div>)}</div>
        </div>
        {nodes.map((n) => n.visible && n.url ? (
          <span key={n.id} className="diag pointer-events-none absolute z-10 -translate-x-1/2 translate-y-3 whitespace-nowrap text-[10px] text-ink-2" style={{ left: n.x, top: n.y - (heroRef.current?.getBoundingClientRect().top ?? 0) }}>
            {safePath(n.url)}{n.severity ? ` · ${n.severity} (${n.certainty})` : ''}
          </span>
        ) : null)}
      </section>

      <section className="relative mx-auto max-w-page px-gutter py-16">
        <p className="lede max-w-prose">Scroll spacer: the field tilts away as its anchor scrolls out and stops rendering once it is offscreen.</p>
        <div className="h-[60vh]" />
      </section>

      <button type="button" className={btn + ' fixed bottom-4 right-4 z-50'} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="lab-panel">{open ? 'Hide controls' : 'Controls'}</button>
      {open ? (
        <aside id="lab-panel" aria-label="Particle lab controls" className="lg lg-frost fixed bottom-16 right-4 top-4 z-40 w-[min(25rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl p-4 text-sm text-ink">
          <div className="flex items-center justify-between"><h2 className="title text-base">Particle engine</h2><ThemeToggle /></div>

          <p className={label + ' mt-4'}>Formation</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{FORMATIONS.map((f) => <button key={f} type="button" className={btn} data-formation={f} onClick={() => go(f)}>{f}</button>)}</div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className={label}>morph {duration.toFixed(1)} s</span><input type="range" min={0} max={5} step={0.1} value={duration} onChange={(e) => setDuration(+e.target.value)} /></label>
            <label className="flex flex-col gap-1"><span className={label}>order</span>
              <select className="lg lg-frost rounded-lg px-2 py-1 text-ink" value={order} onChange={(e) => setOrder(e.target.value as MorphOrder)}>{['random', 'sweep', 'radial'].map((o) => <option key={o}>{o}</option>)}</select></label>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button type="button" className={btn} data-lab="play" onClick={() => director.play(HERO_SEQUENCE)}>Autoplay hero</button>
            <button type="button" className={btn} onClick={() => director.pause()}>Pause</button>
            <button type="button" className={btn} onClick={() => setShowDom((v) => !v)}>{showDom ? 'Hide' : 'Show'} DOM site</button>
            <button type="button" className={btn} onClick={() => director.invalidate('site')}>Re-sample site</button>
          </div>

          <p className={label + ' mt-5'}>Scroll scrub: {SCRUB.join(' → ')}</p>
          <input aria-label="Scrub" className="mt-2 w-full" type="range" min={0} max={SCRUB.length - 1} step={0.01} value={scrub} onChange={(e) => { const v = +e.target.value; setScrub(v); director.prepare('site', { element: siteRef.current }); director.scrubSequence(SCRUB, v, { order: 'sweep', spread: 0.5 }); }} />
          <label className="mt-2 flex flex-col gap-1"><span className={label}>layer separation</span><input type="range" min={0} max={1.5} step={0.01} defaultValue={1} onChange={(e) => director.setLayerSeparation(+e.target.value)} /></label>
          <label className="mt-2 flex flex-col gap-1"><span className={label}>scanning beam (manual)</span><input type="range" min={-0.1} max={1.1} step={0.005} defaultValue={-0.1} onChange={(e) => { const v = +e.target.value; director.setBeam(v <= -0.09 ? null : v); }} /></label>

          <p className={label + ' mt-5'}>Effects</p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className={label}>intensity</span><input type="range" min={0} max={1.5} step={0.05} defaultValue={1} onChange={(e) => director.setIntensity(+e.target.value)} /></label>
            <label className="flex flex-col gap-1"><span className={label}>inspect (lattice)</span><input type="range" min={0} max={1} step={0.05} defaultValue={0.85} onChange={(e) => director.setInspect(+e.target.value)} /></label>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button type="button" className={btn} data-lab="pulse" onClick={() => director.pulse(centre())}>Pulse</button>
            <select aria-label="Severity" className="lg lg-frost rounded-lg px-2 py-1 text-ink" value={sev} onChange={(e) => setSev(e.target.value as Severity)}>{['critical', 'high', 'medium', 'low'].map((o) => <option key={o}>{o}</option>)}</select>
            <select aria-label="Certainty" className="lg lg-frost rounded-lg px-2 py-1 text-ink" value={cert} onChange={(e) => setCert(e.target.value as Certainty)}>{['confirmed', 'suspected'].map((o) => <option key={o}>{o}</option>)}</select>
            <button type="button" className={btn} data-lab="fracture" onClick={() => { const c = centre(); director.fracture({ x: c.x - 90, y: c.y - 90, width: 180, height: 180 }, sev, cert); }}>Fracture centre</button>
            <button type="button" className={btn} onClick={() => director.clearFractures()}>Clear</button>
          </div>

          <p className={label + ' mt-5'}>Scan graph (API)</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" className={btn} data-lab="node" onClick={addPage}>Add page node</button>
            <button type="button" className={btn} data-lab="node-fracture" onClick={() => { const n = director.nodes[director.nodes.length - 1]; if (n) director.fractureNode(n.id, sev, cert); }}>Fracture last node</button>
            <button type="button" className={btn} onClick={() => { const n = director.nodes; if (n.length > 3) director.addLink(n[n.length - 1].id, n[1].id); }}>Add cross link</button>
            <button type="button" className={btn} onClick={() => { const n = director.nodes[Math.floor(Math.random() * director.nodes.length)]; director.illuminate(n?.id ?? null); }}>Illuminate one</button>
            <button type="button" className={btn} onClick={() => director.illuminate(null)}>Rest</button>
            <button type="button" className={btn} onClick={() => { director.clearGraph(); pageCount.current = 0; }}>Clear graph</button>
          </div>
          <p className={label + ' mt-3'}>Test only: stage bus events (needs ?scan=1)</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" className={btn} data-lab="bus-start" onClick={testBus.start}>scan:start</button>
            <button type="button" className={btn} data-lab="bus-page" onClick={testBus.page}>scan:page</button>
            <button type="button" className={btn} data-lab="bus-finding" onClick={testBus.finding}>scan:finding</button>
            <button type="button" className={btn} onClick={testBus.done}>scan:done</button>
          </div>

          <p className={label + ' mt-5'}>Text</p>
          <input aria-label="Text formation" className="lg lg-frost lg-capsule mt-2 min-h-9 w-full px-3 text-ink" defaultValue={brand} onKeyDown={(e) => { if (e.key === 'Enter') director.setFormation('text', { text: (e.target as HTMLInputElement).value, duration }); }} />

          <p className={label + ' mt-5'}>Numbers</p>
          <pre className="diag mt-2 whitespace-pre-wrap text-[11px] leading-relaxed text-ink-2" data-lab="stats">{stats}</pre>
          <button type="button" className={btn + ' mt-2'} data-lab="bench" onClick={() => setBench(JSON.stringify(director.debug?.bench(10) ?? 'not running'))}>GPU bench (gl.finish)</button>
          <pre className="diag mt-2 whitespace-pre-wrap text-[11px] text-ink-2" data-lab="bench-out">{bench}</pre>
        </aside>
      ) : null}
    </>
  );

  function rippleAndStart() {
    const c = centre();
    director.pulse(c, { strength: 1.3 });
  }
}

function safePath(url: string) {
  try { const u = new URL(url); return u.pathname + u.search; } catch { return url; }
}
