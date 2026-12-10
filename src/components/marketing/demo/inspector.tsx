'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { CATEGORY_LABELS, type Viewport } from '@/engine/types';
import { CATEGORY_ICON, EVIDENCE_ICON, IconArrowRight, IconDesktop, IconPass, IconPhone } from '@/components/icons';
import { Badge, ConfidenceBadge, SeverityBadge, SeverityGlyph } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { useInView, useReducedMotion } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { BrowserFrame, PhoneFrame } from '@/components/marketing/story/device';
import { Crack } from './crack';
import { MiniSite } from './mini-site';
import {
  DIFFICULTY_LABEL, EXAMPLE, NATIVE, PAGE_PATH, RANKED, viewportName,
  type EvidenceLine, type ExampleProblem, type PageId, type ProblemId, type Rect,
} from './example';
import s from './demo.module.css';

/**
 * The interactive example: a miniature product experience on the fictional site. Pick a device, pick a
 * problem, the lens travels to it and the evidence magnifies out of the screen; "Preview the fix" shows the
 * corrected site. Everything is example data (labelled by the section); nothing here pretends to scan.
 *
 * Accessibility: problems are a vertical tablist (arrow keys, Home/End, automatic activation), the device is a
 * native radio group, the picture is aria-hidden (the panel says the same in text), and one polite live region
 * announces what changed. Motion: CSS transitions (cut by the global reduced-motion rule) plus two WAAPI FLIPs
 * (device morph, magnification) that are skipped under reduced motion.
 */

const EASE_RECONSTRUCT = 'cubic-bezier(.16,1,.3,1)';
const EVIDENCE_NAME = { screenshot: 'Screenshot', element: 'Element', http: 'HTTP status', comparison: 'Two pages compared', console: 'Console error', metric: 'Measurement' } as const;
const SEV_TEXT = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' } as const;
const MAG_ASPECT = 16 / 10;

interface Target { page: PageId; rect: Rect; menuOpen: boolean; applies: boolean; note?: string }

function targetFor(p: ExampleProblem, viewport: Viewport, fixed: boolean): Target {
  const spot = p.spots[viewport];
  if (spot) {
    // The corrected opening-hours table is 350 px wide instead of 470 px.
    const rect = fixed && p.id === 'overflow' ? { ...spot.rect, w: 350 } : spot.rect;
    return { page: spot.page, rect, menuOpen: !!spot.menuOpen, applies: true };
  }
  const pass = p.passes?.[viewport];
  return pass
    ? { page: pass.page, rect: pass.rect, menuOpen: false, applies: false, note: pass.note }
    : { page: 'home', rect: { x: 0, y: 0, w: NATIVE[viewport].w, h: NATIVE[viewport].h }, menuOpen: false, applies: false };
}

/** The part of the page the magnifier shows: the region plus some context, at a fixed aspect ratio. */
function windowFor(rect: Rect, viewport: Viewport, beyond = 0) {
  const n = NATIVE[viewport];
  const maxW = n.w + beyond;
  let w = Math.max(rect.w * 1.3, rect.h * 1.5 * MAG_ASPECT, viewport === 'mobile' ? 250 : 460);
  w = Math.min(w, maxW);
  let h = w / MAG_ASPECT;
  if (h > n.h) { h = n.h; w = h * MAG_ASPECT; }
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  const x = Math.max(0, Math.min(cx - w / 2, maxW - w));
  const y = Math.max(0, Math.min(cy - h / 2, n.h - h));
  return { x, y, w, h };
}

const pathOf = (page: PageId) => (page === 'home' ? '/' : PAGE_PATH[page]);
const where = (v: Viewport, page: PageId) => `${v === 'mobile' ? 'phone' : 'desktop'} ${NATIVE[v].w}×${NATIVE[v].h} · ${pathOf(page)}`;
const pct = (n: number) => Math.round(n * 1000) / 1000;

export function Inspector() {
  const uid = useId();
  const reduced = useReducedMotion();
  const [viewport, setViewport] = useState<Viewport>('mobile');
  const [selected, setSelected] = useState<ProblemId>(RANKED[0].id);
  const [fixed, setFixed] = useState<ProblemId[]>([]);
  const [announce, setAnnounce] = useState('');

  const rootRef = useRef<HTMLDivElement>(null);
  const deviceRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const magRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<ProblemId, HTMLButtonElement | null>>>({});
  const prevDevice = useRef<DOMRect | null>(null);
  const hydrated = useRef(false);

  // The lens "locks on" the first time the bench scrolls into view (it starts framing the whole screen).
  const inView = useInView(rootRef, { rootMargin: '0px 0px -30% 0px', once: true });
  const [armed, setArmed] = useState(true);
  useEffect(() => {
    if (reduced) { setArmed(true); return; }
    const r = rootRef.current?.getBoundingClientRect();
    if (!inView && r && r.top > window.innerHeight * 0.7) setArmed(false);
    if (inView) setArmed(true);
  }, [inView, reduced]);

  const p = RANKED.find((x) => x.id === selected)!;
  const isFixed = fixed.includes(p.id);
  const t = targetFor(p, viewport, isFixed);
  const n = NATIVE[viewport];
  const tone: 'critical' | 'pass' = t.applies && !isFixed ? 'critical' : 'pass';
  const onDevice = (q: ExampleProblem) => q.viewports.includes(viewport);
  const countHere = RANKED.filter(onDevice).length;
  const linkStatus = viewport === 'desktop' && p.id === 'link' && t.applies;
  const ghost = viewport === 'mobile' && t.page === 'home';
  const screenKey = `${viewport}:${t.page}:${t.menuOpen ? 'menu' : 'page'}`;
  /** The magnifier may look past the right edge of the phone (the part of the table a visitor cannot see). */
  const beyond = viewport === 'mobile' && p.id === 'overflow' ? 120 : 0;

  /* ---------------------------------------------------------------- actions */

  const select = (id: ProblemId, focus = false) => {
    setSelected(id);
    if (focus) tabRefs.current[id]?.focus();
    const q = RANKED.find((x) => x.id === id)!;
    setAnnounce(q.viewports.includes(viewport)
      ? `${viewportName(viewport)}. Problem ${q.rank} of ${RANKED.length}: ${q.title}. ${cap(q.severity)}, ${q.confidence}.`
      : `${q.title}. Not a problem on a ${viewportName(viewport).toLowerCase()}. ${q.passes?.[viewport]?.note ?? ''}`);
  };
  const switchTo = (v: Viewport) => {
    if (v === viewport) return;
    prevDevice.current = deviceRef.current?.getBoundingClientRect() ?? null;
    setViewport(v);
    const here = RANKED.filter((q) => q.viewports.includes(v)).length;
    setAnnounce(`${viewportName(v)} view: ${here} of ${RANKED.length} problems happen here.`);
  };
  const toggleFix = () => {
    const on = !isFixed;
    setFixed((f) => (on ? [...f, p.id] : f.filter((x) => x !== p.id)));
    setAnnounce(on ? `Fix preview on. ${p.fixPreview}` : 'Fix preview off. The problem is shown again.');
  };
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = RANKED.findIndex((x) => x.id === selected);
    const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: RANKED.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    select(RANKED[(to + RANKED.length) % RANKED.length].id, true);
  };

  /* ---------------------------------------------------------------- motion (FLIP), skipped on first paint and under reduced motion */

  useLayoutEffect(() => {
    const el = deviceRef.current, from = prevDevice.current;
    prevDevice.current = null;
    if (!el || !from || reduced) return;
    const to = el.getBoundingClientRect();
    if (!to.height) return;
    const k = from.height / to.height;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 640, easing: EASE_RECONSTRUCT });
  }, [viewport, reduced]);

  useLayoutEffect(() => {
    if (!hydrated.current) { hydrated.current = true; return; }
    const mag = magRef.current, screen = screenRef.current;
    if (!mag || !screen || reduced) return;
    // The magnified view grows out of the region it shows: from its window on the device to the panel.
    const win = windowFor(t.rect, viewport, beyond);
    const sr = screen.getBoundingClientRect(), dr = mag.getBoundingClientRect();
    if (!sr.width || !dr.width) return;
    const k = sr.width / NATIVE[viewport].w;
    const scale = (win.w * k) / dr.width;
    const dx = sr.left + win.x * k - dr.left, dy = sr.top + win.y * k - dr.top;
    mag.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0.15 },
      { opacity: 1, offset: 0.35 },
      { transform: 'none', opacity: 1 },
    ], { duration: 720, easing: EASE_RECONSTRUCT });
    // Only when the selection or the device changes (not when a fix is previewed).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, viewport, reduced]);

  /* ---------------------------------------------------------------- lens geometry (native px -> % of the screen) */

  const lensRect = armed ? t.rect : { x: 0, y: 0, w: n.w, h: n.h };
  const lensVars = {
    '--x': pct((lensRect.x / n.w) * 100), '--y': pct((lensRect.y / n.h) * 100),
    '--w': pct((lensRect.w / n.w) * 100), '--h': pct((lensRect.h / n.h) * 100),
  } as CSSProperties;
  const tagBelow = lensRect.y / n.h < 0.07;

  const win = windowFor(t.rect, viewport, beyond);
  const panelId = `${uid}-panel`;
  const tabId = (id: ProblemId) => `${uid}-tab-${id}`;

  const screen = (
    <div ref={screenRef} className="relative">
      <div key={screenKey} className={s.pageIn}>
        <MiniSite
          viewport={viewport} page={t.page} visitor fixed={fixed} menuOpen={t.menuOpen} linkStatus={linkStatus}
          ghost={ghost} radius={viewport === 'mobile' ? 44 : 0}
        />
      </div>
      <div className={s.lens} style={lensVars} data-tone={tone} data-armed={armed || undefined}>
        <span className={cn(s.edge, s.eT)} /><span className={cn(s.edge, s.eB)} />
        <span className={cn(s.edge, s.eL)} /><span className={cn(s.edge, s.eR)} />
        <span className={cn(s.corner, s.cTL)} /><span className={cn(s.corner, s.cTR)} />
        <span className={cn(s.corner, s.cBL)} /><span className={cn(s.corner, s.cBR)} />
        {p.id === 'cookie' && t.applies && !isFixed && armed && (
          <span className={s.xray} style={{ left: `${(t.rect.x / n.w) * 100}%`, top: `${(t.rect.y / n.h) * 100}%`, width: `${(t.rect.w / n.w) * 100}%`, height: `${(t.rect.h / n.h) * 100}%` }}>
            <span>“Book now”, underneath</span>
          </span>
        )}
        <span className={cn(s.tag, tagBelow && s.tagBelow)}>
          {tone === 'critical'
            ? <><SeverityGlyph severity={p.severity} className={SEV_TEXT[p.severity]} />{p.short}</>
            : <><IconPass size={12} className="text-pass" />{t.applies ? 'Fix preview' : `Fine on ${viewport === 'mobile' ? 'a phone' : 'desktop'}`}</>}
        </span>
      </div>
    </div>
  );

  return (
    <div ref={rootRef} className={s.bench}>
      {/* ------------------------------------------------ left: device switch + ranked problems */}
      <div className={s.left}>
        <fieldset className={s.switch}>
          <legend className="sr-only">Device to inspect</legend>
          {(['mobile', 'desktop'] as const).map((v) => {
            const Icon = v === 'mobile' ? IconPhone : IconDesktop;
            return (
              <label key={v} className={s.seg} data-on={viewport === v || undefined}>
                <input type="radio" name={`${uid}-device`} value={v} checked={viewport === v} onChange={() => switchTo(v)} className="sr-only" />
                <Icon size={18} aria-hidden="true" />
                <span>{viewportName(v)}</span>
                <span className="diag text-ink-3">{NATIVE[v].w}×{NATIVE[v].h}</span>
              </label>
            );
          })}
        </fieldset>

        <div className={s.tabsWrap}>
          <p className="text-sm text-ink-2" id={`${uid}-count`}>
            <span className="numeral tabular text-ink">{countHere}</span> of {RANKED.length} problems happen on {viewport === 'mobile' ? 'a phone' : 'a desktop'}. Ranked by what to fix first.
          </p>
          <div role="tablist" aria-orientation="vertical" aria-label="Problems found on the example site" aria-describedby={`${uid}-count`} className={s.tabs} onKeyDown={onTabKey}>
            {RANKED.map((q) => {
              const here = onDevice(q);
              const sel = q.id === selected;
              return (
                <button
                  key={q.id} ref={(el) => { tabRefs.current[q.id] = el; }}
                  type="button" role="tab" id={tabId(q.id)} aria-selected={sel} aria-controls={panelId} tabIndex={sel ? 0 : -1}
                  onClick={() => select(q.id)} className={s.tab} data-off={!here || undefined}
                >
                  <span className="diag text-ink-3" aria-hidden="true">{String(q.rank).padStart(2, '0')}</span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-2">
                      <SeverityGlyph severity={q.severity} className={here ? SEV_TEXT[q.severity] : 'text-ink-3'} />
                      <span>{cap(q.severity)}</span>
                      <span aria-hidden="true" className="text-ink-3">·</span>
                      <span>{q.viewports.length === 2 ? 'Phone and desktop' : here ? 'Phone only' : 'Phone only, fine here'}</span>
                      {fixed.includes(q.id) && here && <span className="inline-flex items-center gap-1 text-pass-ink"><IconPass size={12} aria-hidden="true" />Fix previewed</span>}
                    </span>
                    <span className={cn(s.tabTitle, 'mt-1 block')}>{q.title}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ------------------------------------------------ the device under inspection */}
      <div className={s.stage} data-vp={viewport} aria-hidden="true">
          <div ref={deviceRef} className={viewport === 'mobile' ? s.phone : s.browser}>
            {viewport === 'mobile'
              ? <PhoneFrame>{screen}</PhoneFrame>
              : <BrowserFrame path={t.page === 'home' ? '/' : PAGE_PATH[t.page]}>{screen}</BrowserFrame>}
            <div className={cn(s.dims, viewport === 'mobile' && s.dimsPhone)}>
              <span className={s.dim}><span className="diag">{n.w} px</span></span>
              {viewport === 'mobile' && p.id === 'overflow' && t.page === 'home' && !isFixed && (
                <span className={cn(s.dim, s.dimBad)} style={{ width: `${(490 / n.w) * 100}%` }}><span className="diag">page 490 px</span></span>
              )}
            </div>
          </div>
        </div>

      {/* ------------------------------------------------ the evidence */}
      <div role="tabpanel" id={panelId} aria-labelledby={tabId(p.id)} className={s.panel}>
          <figure className="m-0">
            <div ref={magRef} className={s.mag} aria-hidden="true">
              <MiniSite
                viewport={viewport} page={t.page} visitor fixed={fixed} menuOpen={t.menuOpen} linkStatus={linkStatus} ghost={ghost}
                style={{ position: 'absolute', width: `${(n.w / win.w) * 100}%`, left: `${(-win.x / win.w) * 100}%`, top: `${(-win.y / win.h) * 100}%` }}
              />
              <span
                className={s.magRegion} data-tone={tone}
                style={{ left: `${((t.rect.x - win.x) / win.w) * 100}%`, top: `${((t.rect.y - win.y) / win.h) * 100}%`, width: `${(t.rect.w / win.w) * 100}%`, height: `${(t.rect.h / win.h) * 100}%` }}
              >
                {tone === 'critical' && <Crack seed={p.rank} className={s.crack} />}
              </span>
            </div>
            <figcaption className="diag mt-2 flex flex-wrap gap-x-2 text-ink-3">
              <span>screenshot</span><span aria-hidden="true">·</span><span>{where(viewport, t.page)}{t.menuOpen ? ' (menu open)' : ''}</span>
            </figcaption>
          </figure>

          <div className="min-w-0">
            {t.applies ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <SeverityBadge severity={p.severity} />
                  <ConfidenceBadge confidence={p.confidence} />
                  <CategoryTag problem={p} />
                </div>
                <h3 className={cn(s.panelTitle, 'mt-3 text-ink')}>{p.title}</h3>
                <dl className="mt-4 grid gap-3 text-sm leading-6">
                  <div><dt className="label">What a customer experiences</dt><dd className="mt-0.5 text-ink-2">{p.impact}</dd></div>
                  <div><dt className="label">What to do</dt><dd className="mt-0.5 text-ink">{p.recommendation} <span className="text-ink-3">{DIFFICULTY_LABEL[p.difficulty]}.</span></dd></div>
                </dl>
                <Evidence lines={p.evidence[viewport] ?? []} />
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <button type="button" aria-pressed={isFixed} onClick={toggleFix} className={cn(buttonClass('secondary', 'lg'), s.fixBtn, s.tap)}>
                    <span className={s.fixBox} aria-hidden="true">{isFixed && <IconPass size={12} />}</span>
                    Preview the fix
                  </button>
                  <NextButton p={p} onNext={(id) => select(id, true)} />
                </div>
                <p className={cn('mt-3 min-h-12 text-sm leading-6', isFixed ? 'text-pass-ink' : 'text-ink-3')}>
                  {isFixed ? p.fixPreview : 'Shows the corrected site. Only a preview of the example: nothing is changed anywhere.'}
                </p>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="pass"><IconPass size={12} aria-hidden="true" />Fine on {viewport === 'mobile' ? 'a phone' : 'a desktop'}</Badge>
                  <CategoryTag problem={p} />
                </div>
                <h3 className={cn(s.panelTitle, 'mt-3 text-ink')}>{p.title}</h3>
                <p className="mt-4 text-sm leading-6 text-ink-2">{t.note} This problem only happens on a phone, so it is not counted on desktop.</p>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => switchTo('mobile')} className={cn(buttonClass('secondary', 'lg'), s.tap)}>
                    <IconPhone size={16} aria-hidden="true" />Show it on a phone
                  </button>
                  <NextButton p={p} onNext={(id) => select(id, true)} />
                </div>
              </>
            )}
          </div>
        </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">{announce}</p>
    </div>
  );
}

function cap(x: string) { return x.charAt(0).toUpperCase() + x.slice(1); }

function CategoryTag({ problem }: { problem: ExampleProblem }) {
  const Icon = CATEGORY_ICON[problem.category];
  return <span className="ml-1 inline-flex items-center gap-1.5 text-xs text-ink-3"><Icon size={14} aria-hidden="true" />{CATEGORY_LABELS[problem.category]}</span>;
}

function NextButton({ p, onNext }: { p: ExampleProblem; onNext: (id: ProblemId) => void }) {
  const next = RANKED[(RANKED.findIndex((x) => x.id === p.id) + 1) % RANKED.length];
  return (
    <button type="button" onClick={() => onNext(next.id)} className={cn(buttonClass('ghost', 'lg'), s.tap)}>
      Next problem<IconArrowRight size={16} aria-hidden="true" />
    </button>
  );
}

/** Evidence as text: quoted values, statuses and messages exactly as the (fictional) pages gave them. */
function Evidence({ lines }: { lines: EvidenceLine[] }) {
  const kinds = [...new Set(lines.map((e) => e.kind))];
  const data = lines.filter((e) => e.kind !== 'screenshot');
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="label flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>Evidence</span>
        {kinds.map((k) => { const I = EVIDENCE_ICON[k]; return <span key={k} className="inline-flex items-center gap-1 text-ink-2"><I size={13} aria-hidden="true" />{EVIDENCE_NAME[k]}</span>; })}
      </p>
      <div className="mt-3 grid gap-3">
        {data.map((e, i) => <EvidenceItem key={i} e={e} />)}
      </div>
    </div>
  );
}

function EvidenceItem({ e }: { e: EvidenceLine }) {
  switch (e.kind) {
    case 'http':
      return (
        <div className={s.evBox}>
          <p className="diag text-ink"><span className="text-ink-3">{e.method}</span> {EXAMPLE.host}{e.url}</p>
          <p className="diag mt-1"><span className="text-critical-ink">{e.status} {e.statusText}</span></p>
          <p className="mt-2 text-xs leading-5 text-ink-2">Linked from <span className="diag text-ink">{e.foundOn}</span>{e.linkText ? <> as “{e.linkText}”</> : null}</p>
        </div>
      );
    case 'comparison':
      return (
        <div>
          <p className="text-xs text-ink-2">{e.label}: two pages, two answers</p>
          <div className={s.compare}>
            {e.values.map((v) => (
              <figure key={v.path} className={s.quote}>
                <span className={cn('numeral', s.quoteValue)}>{v.value}</span>
                <blockquote className="mt-1 text-xs leading-5 text-ink-2">“{v.context}”</blockquote>
                <figcaption className="diag mt-1 text-ink-3">{EXAMPLE.host}{v.path}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      );
    case 'console':
      return (
        <div className={s.evBox}>
          <p className="diag text-critical-ink">console.{e.level}</p>
          <p className="diag mt-1 text-ink">{e.message}</p>
          <p className="diag mt-1 text-ink-3">{e.source}</p>
        </div>
      );
    case 'element':
      return (
        <dl className={cn(s.evBox, 'grid grid-cols-[auto_1fr] gap-x-3 gap-y-1')}>
          {e.rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="diag text-ink-3">{k}</dt><dd className="diag text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      );
    case 'metric':
      return (
        <p className={cn(s.evBox, 'flex items-baseline justify-between gap-3')}>
          <span className="text-xs text-ink-2">{e.label}</span><span className="diag text-critical-ink">{e.value}</span>
        </p>
      );
    default:
      return null;
  }
}
