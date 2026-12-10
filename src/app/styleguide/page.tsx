import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Logo, LogoMark } from '@/components/brand/logo';
import { LuminousMark } from '@/components/brand/luminous-mark';
import { ALL_ICONS, CATEGORY_ICON, EVIDENCE_ICON, IconArrowRight, IconExport, IconScan, IconShare, IconPage } from '@/components/icons';
import { StagePoster } from '@/components/stage/poster';
import { TIERS } from '@/components/stage/quality';
import { ThemeToggle } from '@/components/theme';
import { Badge, CheckStatusBadge, ConfidenceBadge, SeverityBadge, SeverityGlyph } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Field, Input, inputClassLg, Select, Textarea } from '@/components/ui/form';
import { Callout, EmptyState, Kbd, PageHeader, Panel, PanelHeader } from '@/components/ui/panel';
import { ScoreDial, ScoreMeter, Sparkline } from '@/components/ui/score';
import { CATEGORY_LABELS, type Category } from '@/engine/types';
import { BRAND } from '@/lib/brand';
import { DURATION, SPRING, dampingRatio } from '@/lib/motion';
import { EasingDemo, GlassSpecular, LogoCycle, MagneticDemo, NumberDemo, RevealDemo, SpringDemo, StageLab, SymbolParticlesDemo, TokenValue } from './demos';

export const metadata: Metadata = {
  title: 'Style guide',
  robots: { index: false, follow: false, nocache: true },
};

const NAV = [
  ['idea', 'Idea'], ['symbol', 'Symbol'], ['palette', 'Palettes'], ['type', 'Type'], ['materials', 'Materials'],
  ['stage', 'Stage & light'], ['motion', 'Motion'], ['icons', 'Icons'], ['controls', 'Controls'], ['status', 'Status'],
  ['instruments', 'Instruments'], ['surfaces', 'Surfaces'], ['patterns', 'Patterns'], ['themes', 'Both themes'],
] as const;

function Section({ id, title, intro, children, aurora }: { id: string; title: string; intro?: ReactNode; children: ReactNode; aurora?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} data-aurora={aurora} className="scroll-mt-20 pt-24 first:pt-6">
      <h2 id={`${id}-h`} className="display-m text-ink">{title}</h2>
      {intro && <p className="body-lg mt-4 max-w-[62ch]">{intro}</p>}
      <div className="mt-10">{children}</div>
    </section>
  );
}

function Sub({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="pt-5 pb-10">
      <hr className="rule-light mb-5" />
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="text-md font-semibold text-ink">{title}</h3>
        {note && <p className="text-xs text-ink-3">{note}</p>}
      </div>
      {children}
    </div>
  );
}

function Swatch({ v, label, util }: { v: string; label: string; util: string }) {
  return (
    <div className="min-w-0">
      <div className="h-14 rounded-lg" style={{ background: `var(${v})`, boxShadow: 'inset 0 0 0 1px var(--lg-hairline)' }} />
      <p className="mt-2 truncate text-sm font-[560] text-ink">{label}</p>
      <p className="diag truncate">{util}</p>
      <TokenValue name={v} />
    </div>
  );
}

const NEUTRALS: Array<[string, string, string]> = [
  ['--bg', 'Page', 'bg-bg'], ['--bg-deep', 'Deep', 'bg-bg-deep'], ['--surface', 'Surface', 'bg-surface'], ['--surface-2', 'Surface 2', 'bg-surface-2'],
  ['--surface-3', 'Surface 3', 'bg-surface-3'], ['--border', 'Line', 'border-line'], ['--border-strong', 'Line strong', 'border-line-strong'],
  ['--text', 'Ink', 'text-ink'], ['--text-2', 'Ink 2', 'text-ink-2'], ['--text-3', 'Ink 3', 'text-ink-3'],
];
const ACCENT: Array<[string, string, string]> = [
  ['--accent', 'Turquoise', 'bg-accent'], ['--accent-soft', 'Turquoise soft', 'bg-accent-soft'], ['--accent-text', 'Turquoise ink', 'text-accent-ink'],
  ['--accent-on', 'On turquoise', 'text-accent-on'], ['--focus', 'Focus', 'outline-focus'],
];
const AURORA: Array<[string, string, string]> = [
  ['--aurora-a', 'Key light', 'aurora-a'], ['--aurora-b', 'Spectral emerald', 'aurora-b'], ['--aurora-c', 'Violet', 'aurora-c'],
  ['--aurora-d', 'Specular', 'aurora-d'], ['--aurora-iris', 'Iridescent', 'aurora-iris'],
];
const SEVERITY = ['critical', 'high', 'medium', 'low', 'pass'] as const;
const TYPE_SCALE: Array<[string, number, string]> = [['2xs', 11, 'text-2xs'], ['xs', 12, 'text-xs'], ['sm', 13, 'text-sm'], ['base', 14, 'text-base'], ['md', 16, 'text-md'], ['lg', 20, 'text-lg'], ['xl', 24, 'text-xl'], ['2xl', 32, 'text-2xl'], ['3xl', 44, 'text-3xl'], ['4xl', 60, 'text-4xl']];
const SEV_TEXT = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' } as const;

const MATERIALS: Array<{ cls: string; name: string; recipe: string; use: string; text: 'full' | 'label' | 'none' }> = [
  { cls: 'lg lg-clear', name: 'Clear liquid', recipe: 'tint 3.5 % · blur 6 · saturate 1.7 · rim + specular', use: 'controls over rich backgrounds: nav capsule over the hero, icon buttons, segmented controls', text: 'label' },
  { cls: 'lg lg-frost', name: 'Frosted liquid', recipe: 'tint 60 % · blur 24 · saturate 1.7 · inner shadow', use: 'anything carrying text: menus, popovers, tooltips, nav over content, product cards', text: 'full' },
  { cls: 'lg lg-smoke', name: 'Dark smoked', recipe: 'tint 74-82 % obsidian · blur 18 · light ink in both themes', use: 'toasts, the scan console, the primary action in Pearl, dialogs over busy scenes', text: 'full' },
  { cls: 'lg lg-iris', name: 'Iridescent', recipe: 'frosted body · spectral conic edge 1.25 px (turns with --lg-angle)', use: 'selection and the one signature action per view (selected plan, scan button rim)', text: 'full' },
  { cls: 'lg lg-optical', name: 'Optical', recipe: 'tint 1.5 % · no frost · crisp rim · strong specular · refraction (engine)', use: 'lenses: evidence magnifier, screenshot zoom, the scan input lens edge', text: 'none' },
];

const EXAMPLE_ISSUES: Array<{ title: string; sev: 'critical' | 'high' | 'medium' | 'low'; conf: 'confirmed' | 'suspected'; path: string; cat: Category }> = [
  { title: '"Book now" cannot be tapped on a phone', sev: 'critical', conf: 'confirmed', path: '/contact', cat: 'mobile' },
  { title: '"Treatments & prices" leads to a missing page', sev: 'high', conf: 'confirmed', path: '/', cat: 'navigation' },
  { title: 'Two different prices for a first appointment', sev: 'high', conf: 'suspected', path: '/prices', cat: 'consistency' },
  { title: 'The home page takes 6.8 seconds to show on a phone', sev: 'medium', conf: 'confirmed', path: '/', cat: 'performance' },
  { title: 'The footer "Instagram" link goes nowhere', sev: 'low', conf: 'confirmed', path: '/ (footer)', cat: 'navigation' },
];

function ThemeSample() {
  return (
    <div className="grain flex flex-col gap-5 p-6">
      <div className="flex items-center justify-between">
        <Logo size={22} />
        <Badge tone="accent"><span className="live-dot" aria-hidden="true" />Scanning</Badge>
      </div>
      <p className="display-s max-w-[16ch] text-ink">Everything looks fine.</p>
      <p className="text-sm text-ink-2">Until you look closer: <span className="mono text-ink">GET /contact → 404</span></p>
      <div className="flex flex-wrap gap-2">
        <Button variant="accent" size="lg">Crash-test my site</Button>
        <Button variant="primary" size="lg">Open report</Button>
        <Button variant="secondary" size="lg">Share</Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <SeverityBadge severity="critical" /><SeverityBadge severity="high" /><SeverityBadge severity="medium" /><SeverityBadge severity="low" />
        <ConfidenceBadge confidence="confirmed" /><ConfidenceBadge confidence="suspected" /><CheckStatusBadge status="untested" /><CheckStatusBadge status="passed" />
      </div>
      <div className="flex items-center gap-6">
        <ScoreDial score={61} size={112} />
        <div className="flex-1">
          <ScoreMeter label="Links & buttons" score={68} /><ScoreMeter label="Speed" score={88} /><ScoreMeter label="Accessibility" score={null} />
        </div>
      </div>
      <div className="lg lg-frost p-4 text-sm text-ink-2">Frosted glass carries text in both themes.</div>
      <Callout tone="note" title="Not tested">Forms deliver messages: a public scan never submits a form.</Callout>
    </div>
  );
}

export default function StyleGuidePage() {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-3 z-40 px-gutter">
        <div className="lg lg-frost lg-capsule mx-auto flex h-14 max-w-page items-center justify-between gap-4 pl-5 pr-2">
          <a href="#idea" className="group inline-flex items-center"><Logo size={22} /></a>
          <p className="hidden text-xs text-ink-3 md:block">Design system · Liquid Aurora · internal, not linked, not indexed</p>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto grid max-w-page grid-cols-1 gap-x-12 px-gutter pb-32 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <nav aria-label="Style guide sections" className="hidden lg:block">
          <ol className="sticky top-24 mt-10 flex flex-col gap-0.5 text-sm">
            {NAV.map(([id, label], i) => (
              <li key={id}><a href={`#${id}`} className="flex items-baseline gap-3 rounded-sm py-1 text-ink-2 transition-colors hover:text-ink"><span className="diag w-5 text-ink-3">{String(i + 1).padStart(2, '0')}</span>{label}</a></li>
            ))}
          </ol>
        </nav>

        <main id="main" tabIndex={-1} className="min-w-0 outline-none">
          {/* ------------------------------------------------------------ IDEA */}
          <section id="idea" aria-labelledby="idea-h" data-aurora="symbol" className="grid items-center gap-10 pt-16 md:grid-cols-12">
            <div className="md:col-span-7">
              <h1 id="idea-h" className="display-xl max-w-[10ch] text-ink"><span className="ink-lumen">Liquid</span> Aurora.</h1>
              <p className="lede mt-8 max-w-[44ch]">
                A dark digital environment lit by an intelligent, flowing energy field. Translucent glass interfaces float above it.
                When {BRAND.name} finds a fault, the field is disturbed: a fracture, a spectral shift, a warning pulse.
              </p>
              <ol className="mt-10 grid gap-3 text-sm text-ink-2 sm:grid-cols-3">
                {[['Aurora engine', 'ambient light, atmosphere, spectral transitions'], ['Liquid Glass engine', 'materials, refraction, buttons, surfaces'], ['Particle engine', 'sculptures, diagnostics, scene transitions']].map(([a, b]) => (
                  <li key={a} className="lg lg-frost p-4"><span className="block font-semibold text-ink">{a}</span><span className="mt-1 block">{b}</span></li>
                ))}
              </ol>
            </div>
            <div className="flex justify-center md:col-span-5"><LuminousMark size={320} className="h-auto w-full max-w-[22rem]" /></div>
          </section>

          {/* ------------------------------------------------------------ SYMBOL */}
          <Section id="symbol" title="Symbol" aurora="symbol" intro="A ring of glass (the null, the lens, the instrument) crossed by one aurora ribbon (the light that reveals). The ring is cut where the ribbon passes, so at 16 px it is a calm null glyph and at 400 px a lit glass ring with a curtain of light through it.">
            <Sub title="Sizes and tones" note="LogoMark: small cut <= 24 px (heavier ring, wider cuts), regular above. tone = aurora | mono.">
              <div className="flex flex-wrap items-end gap-8">
                {[16, 20, 24, 32, 48, 64].map((s) => (<div key={s} className="flex flex-col items-center gap-2"><LogoMark size={s} className="text-ink" /><span className="diag">{s}</span></div>))}
                {[16, 24, 48].map((s) => (<div key={`m${s}`} className="flex flex-col items-center gap-2"><LogoMark size={s} tone="mono" className="text-ink" /><span className="diag">mono {s}</span></div>))}
              </div>
            </Sub>
            <Sub title="States" note="idle · aligned (one pulse) · scanning (loops) · found (a critical arc; the ribbon dims). Hover a .group parent for the pulse.">
              <div className="flex flex-wrap items-center gap-10">
                {(['idle', 'aligned', 'scanning', 'found'] as const).map((s) => (<div key={s} className="flex flex-col items-center gap-3"><LogoMark size={64} state={s} className="text-ink" /><span className="diag">{s}</span></div>))}
                <LogoCycle />
              </div>
            </Sub>
            <Sub title="Lockups, luminous mark, app icons" note="Wordmark: Mona Sans 112 % width, 560. Name from BRAND.name. Icons: src/app/icon.svg, favicon.ico, apple-icon.png.">
              <div className="flex flex-wrap items-center gap-10">
                <a href="#symbol" className="group"><Logo size={20} /></a>
                <a href="#symbol" className="group"><Logo size={28} /></a>
                <a href="#symbol" className="group"><Logo size={40} /></a>
                <LuminousMark size={120} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icon.svg" width={64} height={64} alt="App icon (SVG favicon)" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/apple-icon.png" width={96} height={96} alt="Home screen icon" className="rounded-[22px]" />
              </div>
            </Sub>
            <Sub title="Point-sampled (particle formation)" note="sampleSymbol(count) in src/components/brand/symbol-geometry.ts. Below: the placeholder particle layer on the stage, anchored to this box. Move the pointer through it.">
              <div className="flex justify-center"><SymbolParticlesDemo /></div>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ PALETTES */}
          <Section id="palette" title="Palettes" aurora="quiet" intro="Nocturne (dark) is deep obsidian lit by turquoise and spectral emerald, with restrained violet and iridescent highlights. Pearl (light) is pearl white, clear glass and silver, with restrained cyan and emerald. Each is art-directed, never inverted. Severity colours belong to findings only.">
            <div className="grid gap-px overflow-hidden rounded-3xl md:grid-cols-2" style={{ boxShadow: 'var(--lg-drop)' }}>
              {(['dark', 'light'] as const).map((t) => (
                <div key={t} data-theme={t} className="grain p-6">
                  <p className="display-s text-ink">{t === 'dark' ? 'Nocturne' : 'Pearl'}</p>
                  <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-5">{NEUTRALS.map(([v, l, u]) => <Swatch key={v} v={v} label={l} util={u} />)}</div>
                  <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-5">{ACCENT.map(([v, l, u]) => <Swatch key={v} v={v} label={l} util={u} />)}</div>
                  <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-5">{AURORA.map(([v, l, u]) => <Swatch key={v} v={v} label={l} util={u} />)}</div>
                  <div className="mt-8 grid grid-cols-5 gap-2">
                    {SEVERITY.map((s) => (
                      <div key={s} className="flex flex-col gap-1">
                        <div className="h-9 rounded-md" style={{ background: `var(--${s})` }} />
                        <div className="rounded-md px-2 py-1.5 text-xs font-[560]" style={{ background: `var(--${s}-soft)`, color: `var(--${s}-text)` }}>{s}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <Sub title="Luminance budget" note="Measured: docs/LIQUID_AURORA.md section 4.">
              <ul className="grid gap-3 text-sm text-ink-2 md:grid-cols-3">
                <li className="lg lg-frost p-4"><span className="block font-semibold text-ink">Nocturne ceiling 0.045</span>The field never exceeds this relative luminance where text may sit: ink-3 stays &gt;= 4.8:1, ink-2 &gt;= 5.9:1.</li>
                <li className="lg lg-frost p-4"><span className="block font-semibold text-ink">Pearl floor 0.70</span>Pale spectral tints never drop pearl below this: ink-3 stays &gt;= 5.2:1.</li>
                <li className="lg lg-frost p-4"><span className="block font-semibold text-ink">Peaks</span>Brighter light only in thin structures (curtain rims, particles, glints) that never sit under running text.</li>
              </ul>
            </Sub>
            <Sub title="Section palettes" note='data-aurora="scan | fault | evidence | monitor | symbol | quiet" retints the field while the section is active (1.2 s cross-fade). Scroll through these bands.'>
              <div className="flex flex-col gap-3">
                {(['scan', 'fault', 'evidence', 'monitor', 'symbol', 'quiet'] as const).map((p) => (
                  <div key={p} data-aurora={p} className="flex min-h-[38vh] items-end rounded-3xl p-6" style={{ background: 'linear-gradient(180deg, transparent, color-mix(in oklab, var(--aurora-a) 6%, transparent))', boxShadow: 'inset 0 0 0 1px var(--lg-hairline)' }}>
                    <div className="flex items-center gap-4">
                      <div className="flex gap-1.5">{['a', 'b', 'c', 'd'].map((k) => <span key={k} className="size-6 rounded-full" style={{ background: `var(--aurora-${k})` }} />)}</div>
                      <p className="mono text-sm text-ink">data-aurora=&quot;{p}&quot;</p>
                    </div>
                  </div>
                ))}
              </div>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ TYPE */}
          <Section id="type" title="Type" intro="Mona Sans for display: luminous light weights at large sizes, slightly expanded; the weight steps up as the size steps down, and Pearl runs 20 units heavier to compensate irradiation. Instrument Sans for reading and UI. Martian Mono only for what the scanner measured. All OFL, self-hosted from npm.">
            <Sub title="Display (fluid)" note="clamp() from 360 px to 1600 px. Left-aligned, balanced, sentence case.">
              <div className="flex flex-col gap-6">
                <p className="display-xl text-ink">Find the cracks.</p>
                <p className="display-l text-ink">Everything looks fine.</p>
                <p className="display-m text-ink">Until you look closer.</p>
                <p className="display-s text-ink">Know exactly what to fix.</p>
              </div>
            </Sub>
            <Sub title="Luminous ink" note=".ink-lumen (light travels across, every 7 s; still under reduced motion) · .ink-aurora (the field caught in the letters). One phrase per view, marketing only.">
              <p className="display-l text-ink"><span className="ink-lumen">Stay ahead</span> of the <span className="ink-aurora">next problem.</span></p>
            </Sub>
            <Sub title="Reading">
              <div className="grid gap-8 md:grid-cols-2">
                <p className="lede">{BRAND.name} explores your website like a real customer, discovers what goes wrong, and shows you exactly where to fix it.</p>
                <p className="body-lg">Body text stays calm: Instrument Sans at 16 to 18 px, 1.6 line height, 60 to 72 characters per line. Drama belongs to a few headlines at key moments, never to paragraphs.</p>
              </div>
            </Sub>
            <Sub title="Diagnostics (mono)" note="URLs, selectors, HTTP statuses, timestamps, measurements.">
              <p className="mono text-md text-ink">GET /contact → 404 · a.btn-book · 6.8 s · 2026-12-10 14:02</p>
            </Sub>
            <Sub title="Product scale (fixed, dense)" note="App and report. Page titles use .title (Mona Sans 106 %).">
              <div className="flex flex-col gap-2">{TYPE_SCALE.map(([n, px, c]) => (<div key={n} className="flex items-baseline gap-4"><span className="diag w-16 shrink-0">{n} · {px}</span><span className={`${c} truncate text-ink`}>Pages visited on a phone</span></div>))}</div>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ MATERIALS */}
          <Section id="materials" title="Materials" aurora="evidence" intro="Five Liquid Glass materials. This is their CSS tier (every browser): light enters from the top edge, the rim catches the key light, the body has thickness, the edge reflects, and the shadow is coloured by the environment. The Liquid Glass engine adds refraction and dynamic light per component. Move the pointer over them: the specular follows.">
            <GlassSpecular className="relative isolate overflow-hidden rounded-3xl p-6 md:p-10">
              <div aria-hidden="true" className="absolute inset-0 -z-10">
                <div className="absolute left-[8%] top-[12%] h-40 w-40 rounded-full" style={{ background: 'var(--aurora-a)', filter: 'blur(2px)', opacity: 0.85 }} />
                <div className="absolute right-[12%] top-[30%] h-24 w-72 rotate-12 rounded-full" style={{ background: 'var(--aurora-c)', opacity: 0.8 }} />
                <div className="absolute bottom-[10%] left-[35%] h-28 w-28" style={{ background: 'var(--aurora-b)', opacity: 0.85 }} />
                <p className="display-l absolute left-[30%] top-[64%] text-ink opacity-50">Refraction</p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {MATERIALS.map((m) => (
                  <div key={m.name} className={`${m.cls} flex min-h-44 flex-col justify-between p-5`}>
                    {m.text === 'none' ? <span className="sr-only">{m.name}: lens material, never carries text</span> : (
                      <>
                        <p className="text-md font-semibold">{m.name}</p>
                        {/* Clear glass carries short labels only: body text over a rich backdrop would fail contrast */}
                        {m.text === 'full' && <div><p className="diag" style={{ color: 'inherit' }}>{m.cls}</p><p className="mt-1 text-sm">{m.use}</p></div>}
                      </>
                    )}
                  </div>
                ))}
                <div className="lg lg-frost lg-capsule flex h-12 items-center justify-center gap-2 self-center px-6 text-sm font-semibold text-ink">Capsule · .lg-capsule</div>
              </div>
            </GlassSpecular>
            <Sub title="Recipes" note="Exact layers: docs/LIQUID_AURORA.md section 5. Fallbacks: no backdrop-filter, reduced transparency, more contrast, forced colours.">
              <dl className="grid gap-x-6 gap-y-3 text-sm md:grid-cols-[10rem_1fr_1fr]">
                {MATERIALS.map((m) => (<div key={m.name} className="contents"><dt className="font-semibold text-ink">{m.name}</dt><dd className="mono text-ink-2">{m.recipe}</dd><dd className="text-ink-2">{m.use}</dd></div>))}
              </dl>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ STAGE */}
          <Section id="stage" title="Stage & light" aurora="scan" intro="One fixed WebGL2 canvas behind every page (src/components/stage). Layers register with it and share one context, one input bus, one glow pass and one quality governor. Behind it, a server-rendered poster: no page is ever flat black, with or without WebGL.">
            <Sub title="Live stage" note="Events here are for the style guide only. Product code emits them from real scanner progress.">
              <StageLab />
            </Sub>
            <Sub title="Quality tiers" note="Chosen from GPU, memory, cores, screen and data saver; a governor drops a tier on sustained slow frames. ?quality=… overrides.">
              <div className="overflow-x-auto relative">
                <table className="tbl">
                  <thead><tr><th>Tier</th><th>DPR cap</th><th>Field scale</th><th>Octaves</th><th>Particle budget</th><th>Glow</th><th>FPS cap</th></tr></thead>
                  <tbody>
                    {Object.values(TIERS).map((t) => (
                      <tr key={t.name}><td className="font-[560] text-ink">{t.name}</td><td className="tabular">{t.dprCap}</td><td className="tabular">{t.renderScale}</td><td className="tabular">{t.octaves}</td><td className="tabular">{t.particles.toLocaleString('en-US')}</td><td>{t.glow === false ? 'off' : `${t.glow}x`}</td><td className="tabular">{t.fpsCap || 'display'}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Sub>
            <Sub title="Static poster (no WebGL, static tier, print of the page background)" note="Same palette variables; rays from stretched fractal noise.">
              <div className="relative h-64 overflow-hidden rounded-3xl" style={{ boxShadow: 'inset 0 0 0 1px var(--lg-hairline)' }}>
                <StagePoster className="stage-poster absolute inset-0" />
                <div className="stage-grain absolute inset-0" />
              </div>
            </Sub>
            <Sub title="Illumination behind content" note=".aurora-glow (two per viewport at most) · .rule-light · .grain on opaque surfaces">
              <div className="grid items-center gap-8 md:grid-cols-2">
                <div className="aurora-glow py-10"><div className="lg lg-frost p-6"><p className="display-s text-ink">A lit surface.</p><p className="mt-2 text-sm text-ink-2">Light gathers behind what matters, not behind everything.</p></div></div>
                <div className="flex flex-col gap-6"><hr className="rule-light" /><p className="text-sm text-ink-2">A rule made of light: brightest where the key light falls.</p><hr className="rule-light" /></div>
              </div>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ MOTION */}
          <Section id="motion" title="Motion" intro="Light flows: slow, continuous, never bouncy. Glass responds: fast springs with a trace of overshoot, like a physical surface. Data never overshoots. Nothing fades up on scroll by default; every loop pauses off-screen and honours reduced motion.">
            <Sub title="Durations" note="CSS: var(--dur-*). JS: DURATION in src/lib/motion.ts">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-8">
                {(Object.entries(DURATION) as Array<[string, number]>).map(([n, ms]) => (
                  <div key={n} className="lg lg-frost p-3"><p className="text-sm font-[560] text-ink">{n}</p><p className="diag">{ms} ms</p></div>
                ))}
              </div>
            </Sub>
            <Sub title="Easings"><EasingDemo /></Sub>
            <Sub title="Springs" note="Dependency-free solver (semi-implicit Euler, 240 Hz sub-steps). Move the pointer over the glass.">
              <SpringDemo />
              <p className="diag mt-3">{(Object.keys(SPRING) as Array<keyof typeof SPRING>).map((k) => `${k} ζ ${dampingRatio(SPRING[k]).toFixed(2)}`).join(' · ')}</p>
            </Sub>
            <Sub title="AnimatedNumber + score instrument" note="Numbers use the over-damped numeric spring: they never show a value the data does not have."><NumberDemo /></Sub>
            <Sub title="TextReveal" note="Masked line/word reveal. Never on the LCP headline; once per scene; never in the app."><RevealDemo /></Sub>
            <Sub title="Magnetic"><MagneticDemo /></Sub>
            <Sub title="Live and loading" note="The only loops allowed in product UI: live scan activity and skeletons.">
              <div className="flex flex-wrap items-center gap-8">
                <span className="inline-flex items-center gap-2 text-sm text-ink-2"><span className="live-dot" aria-hidden="true" />Scanning /contact</span>
                <div className="w-56"><div className="beam-track" /></div>
                <div className="flex w-56 flex-col gap-2"><div className="skeleton h-3 w-3/4" /><div className="skeleton h-3 w-1/2" /></div>
              </div>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ ICONS */}
          <Section id="icons" title="Icons" intro="One grid (24), one stroke (1.5, square caps, mitre joins), straight segments and 45-degree angles. The fault motif appears only where it means something: a broken link, information that disagrees, a fracture.">
            <Sub title="The eight categories">
              <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                {(Object.keys(CATEGORY_ICON) as Category[]).map((c) => { const I = CATEGORY_ICON[c]; return (
                  <div key={c} className="flex items-center gap-3 border-t border-line pt-4"><I size={24} className="text-ink" /><span className="text-sm text-ink">{CATEGORY_LABELS[c]}</span></div>
                ); })}
              </div>
            </Sub>
            <Sub title="Evidence kinds and severity">
              <div className="flex flex-wrap gap-x-8 gap-y-5">
                {Object.entries(EVIDENCE_ICON).map(([k, I]) => <div key={k} className="flex items-center gap-2"><I size={20} className="text-ink" /><span className="diag">{k}</span></div>)}
                {(['low', 'medium', 'high', 'critical'] as const).map((s) => <div key={s} className="flex items-center gap-2"><SeverityGlyph severity={s} size={20} className={SEV_TEXT[s]} /><span className="diag">{s}</span></div>)}
              </div>
            </Sub>
            <Sub title={`All ${Object.keys(ALL_ICONS).length} icons`} note="Sizes 16 (1 px stroke), 20, 24. Colour from text.">
              <div className="grid grid-cols-3 gap-px bg-line sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">
                {Object.entries(ALL_ICONS).map(([name, I]) => (
                  <div key={name} className="flex flex-col items-center gap-3 bg-bg px-2 py-5">
                    <div className="flex items-end gap-3 text-ink"><I size={16} /><I size={20} /><I size={24} /></div>
                    <span className="diag max-w-full truncate text-[10px]">{name.replace('Icon', '')}</span>
                  </div>
                ))}
              </div>
            </Sub>
          </Section>


          <Section id="controls" title="Controls" intro="The current primitives (src/components/ui), restyled by tokens only. The Liquid Glass engine replaces their surfaces with GlassButton and glass inputs (docs/LIQUID_AURORA.md section 9); until then they keep their behaviour and accessibility.">
            <Sub title="Buttons" note="primary · accent (one per view) · secondary · ghost · danger; sm 28 · md 32 · lg 40 · xl 52">
              <div className="flex flex-col gap-5">
                {(['primary', 'accent', 'secondary', 'ghost', 'danger'] as const).map((v) => (
                  <div key={v} className="flex flex-wrap items-center gap-3">
                    <span className="diag w-20">{v}</span>
                    <Button variant={v} size="sm">Re-scan</Button>
                    <Button variant={v} size="md" icon={<IconScan size={16} />}>Scan site</Button>
                    <Button variant={v} size="lg" iconRight={<IconArrowRight size={16} />}>Open report</Button>
                    <Button variant={v} size="md" loading>Starting</Button>
                    <Button variant={v} size="md" disabled>Disabled</Button>
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-3"><span className="diag w-20">link</span><ButtonLink href="#controls" variant="secondary" icon={<IconShare size={16} />}>Share report</ButtonLink><ButtonLink href="#controls" variant="ghost" icon={<IconExport size={16} />}>Export PDF</ButtonLink><a href="#controls" className="link text-sm">Read how the scanner behaves</a></div>
              </div>
            </Sub>
            <Sub title="Scan form (marketing size)" note="inputClassLg (52 px, 16 px text) + accent xl. Works without JavaScript.">
              <form className="flex max-w-2xl flex-col gap-2 sm:flex-row" action="#controls">
                <label htmlFor="sg-url" className="sr-only">Your website address</label>
                <input id="sg-url" className={`${inputClassLg} mono`} placeholder="yourbusiness.com" inputMode="url" autoCapitalize="none" spellCheck={false} />
                <Button variant="accent" size="xl" type="button" iconRight={<IconArrowRight size={18} />} className="w-full sm:w-auto">Crash-test my site</Button>
              </form>
              <p className="mt-3 text-sm text-ink-2">Free. Read-only: it never submits forms, logs in or buys.</p>
            </Sub>
            <Sub title="Fields">
              <div className="grid max-w-3xl gap-6 md:grid-cols-2">
                <Field label="Site name" htmlFor="sg-1" hint="Shown on reports."><Input id="sg-1" placeholder="Northquay Physio" /></Field>
                <Field label="Website address" htmlFor="sg-2" error="Enter a website address, for example example.com"><Input id="sg-2" defaultValue="northquay" aria-invalid /></Field>
                <Field label="Schedule" htmlFor="sg-3"><Select id="sg-3" defaultValue="weekly"><option value="manual">Manual</option><option value="weekly">Weekly</option><option value="daily">Daily</option></Select></Field>
                <Field label="Note for your web person" htmlFor="sg-4"><Textarea id="sg-4" rows={3} placeholder="Optional" /></Field>
              </div>
              <p className="mt-5 text-sm text-ink-2">Keyboard: <Kbd>⌘</Kbd> <Kbd>K</Kbd> opens search · <Kbd>J</Kbd> <Kbd>K</Kbd> move between issues</p>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ STATUS */}
          <Section id="status" title="Status" intro="Severity is colour, amplitude glyph and word. Certainty is solid (confirmed) or dashed (suspected, not tested), so it survives greyscale printing. Not tested is never a pass and never a fail.">
            <Sub title="Severity and certainty">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-2"><SeverityBadge severity="critical" /><SeverityBadge severity="high" /><SeverityBadge severity="medium" /><SeverityBadge severity="low" /></div>
                <div className="flex flex-wrap gap-4"><SeverityBadge severity="critical" quiet /><SeverityBadge severity="high" quiet /><SeverityBadge severity="medium" quiet /><SeverityBadge severity="low" quiet /><span className="diag self-center">quiet (dense tables)</span></div>
                <div className="flex flex-wrap gap-2"><ConfidenceBadge confidence="confirmed" /><ConfidenceBadge confidence="suspected" /></div>
                <div className="flex flex-wrap gap-2"><CheckStatusBadge status="passed" /><CheckStatusBadge status="failed" /><CheckStatusBadge status="suspected" /><CheckStatusBadge status="untested" /><CheckStatusBadge status="not_applicable" /></div>
                <div className="flex flex-wrap gap-2">{(['neutral', 'outline', 'accent', 'critical', 'high', 'medium', 'low', 'pass', 'untested'] as const).map((t) => <Badge key={t} tone={t}>{t}</Badge>)}</div>
              </div>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ INSTRUMENTS */}
          <Section id="instruments" title="Instruments" intro="Scores are readings on a scale, not decorations. Band thresholds (50, 70, 85) are marked on every instrument because they are the words: failing customers, at risk, needs attention, healthy.">
            <Sub title="Score dial">
              <div className="flex flex-wrap items-end gap-10">
                {[null, 34, 61, 78, 92].map((s) => <div key={String(s)} className="flex flex-col items-center gap-2"><ScoreDial score={s} size={s === 61 ? 168 : 128} showWord /><span className="diag">score={String(s)}</span></div>)}
                <div className="flex flex-col items-center gap-2"><ScoreDial score={61} size={64} /><span className="diag">64 px</span></div>
              </div>
            </Sub>
            <Sub title="Category meters and trends">
              <div className="grid gap-10 md:grid-cols-2">
                <div>
                  {(Object.keys(CATEGORY_LABELS) as Category[]).map((c, i) => { const I = CATEGORY_ICON[c]; const s = [100, 68, 40, 52, 55, 70, null, 74][i]; return <ScoreMeter key={c} label={CATEGORY_LABELS[c]} score={s} icon={<I size={16} />} />; })}
                </div>
                <div className="flex flex-col gap-4">
                  {[[72, 74, 71, null, 61, 64], [88, 90, 90, 91, 92, 92], [45, 52, 58, 61, 70, 78]].map((v, i) => (
                    <div key={i} className="flex items-center justify-between border-b border-line pb-3"><span className="text-sm text-ink-2">Example trend {i + 1}{i === 0 ? ' (gap = scan missing)' : ''}</span><Sparkline values={v} width={140} height={32} /></div>
                  ))}
                </div>
              </div>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ SURFACES */}
          <Section id="surfaces" title="Surfaces" intro="Boxes only for real containers: a table, an evidence frame, a form. In the app and the report surfaces stay opaque and calm; glass is for interactive layers above them.">
            <Sub title="Panel variants and headers">
              <div className="grid gap-6 lg:grid-cols-2">
                <Panel>
                  <PanelHeader title="Pages visited" description="Example · northquay-physio.example" actions={<Button variant="ghost" size="sm" icon={<IconExport size={14} />}>Export</Button>} />
                  <table className="tbl">
                    <thead><tr><th>Page</th><th>Status</th><th className="text-right">Time</th></tr></thead>
                    <tbody>
                      {[['/', 200, '1.2 s'], ['/services', 200, '0.9 s'], ['/contact', 200, '1.4 s'], ['/treatments', 404, '0.3 s']].map(([p, s, t]) => (
                        <tr key={String(p)}><td className="mono text-ink">{p}</td><td className={`mono ${s === 404 ? 'text-critical-ink' : 'text-ink-2'}`}>{s}</td><td className="tabular text-right text-ink-2">{t}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </Panel>
                <Panel variant="rule" className="pt-4">
                  <PageHeader eyebrow="Northquay Physio / Settings" title="Schedule" description="How often this site is scanned." actions={<Button size="md">Save</Button>} />
                  <Callout tone="note" title="Limitations">Automated accessibility checks cover only part of the criteria.</Callout>
                  <Callout tone="accent" className="mt-3">A scan is running. Results appear as pages are checked.</Callout>
                  <Callout tone="critical" className="mt-3">The site could not be reached: the server answered 503 twice.</Callout>
                  <Callout tone="pass" className="mt-3">No changes since the last scan.</Callout>
                </Panel>
              </div>
            </Sub>
            <Sub title="Empty state">
              <Panel><EmptyState icon={<IconPage size={20} />} title="No scans yet" action={<Button variant="accent" icon={<IconScan size={16} />}>Scan this site</Button>}>The first scan visits up to 25 pages on a phone and a desktop. It takes a few minutes.</EmptyState></Panel>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ PATTERNS */}
          <Section id="patterns" title="Patterns" intro="Issue rows and the evidence frame: the two patterns that carry the product. Example content uses a fictional business and is labelled.">
            <Sub title="Issue rows" note="Example · fictional business">
              <ol className="border-y border-line">
                {EXAMPLE_ISSUES.map((it, i) => { const I = CATEGORY_ICON[it.cat]; return (
                  <li key={it.title} className="border-b border-line last:border-b-0">
                    <a href="#patterns" className="group grid grid-cols-[1.75rem_1fr_auto] items-center gap-x-3 gap-y-1 px-1 py-3 transition-colors hover:bg-surface-2 sm:grid-cols-[1.75rem_6.5rem_1fr_auto_auto]">
                      <span className="diag text-ink-3">{String(i + 1).padStart(2, '0')}</span>
                      <span className="hidden sm:block"><SeverityBadge severity={it.sev} quiet /></span>
                      <span className="min-w-0"><span className="block truncate text-sm font-[560] text-ink">{it.title}</span><span className="mt-0.5 flex items-center gap-2 text-ink-3"><I size={14} /><span className="mono text-2xs">{it.path}</span><span className="sm:hidden"><SeverityBadge severity={it.sev} quiet /></span></span></span>
                      <span className="hidden sm:block"><ConfidenceBadge confidence={it.conf} /></span>
                      <IconArrowRight size={16} className="text-ink-3 transition-transform group-hover:translate-x-0.5" />
                    </a>
                  </li>
                ); })}
              </ol>
            </Sub>
            <Sub title="Evidence frame" note="Screenshot in a neutral frame; the highlighted region in critical, 2 px. Captions in mono.">
              <figure className="grid gap-6 md:grid-cols-[minmax(0,20rem)_1fr]">
                <div className="border border-line bg-surface-2 p-4">
                  <div className="mb-3 flex items-center gap-2 text-ink-2"><EVIDENCE_ICON.screenshot size={14} /><span className="diag">phone 390×844 · /contact · Example</span></div>
                  <svg viewBox="0 0 200 300" className="w-full" role="img" aria-label="Example screenshot: a cookie banner covering the Book now button">
                    <rect x="0.5" y="0.5" width="199" height="299" fill="var(--surface)" stroke="var(--border)" />
                    <rect x="14" y="16" width="70" height="7" fill="var(--text)" opacity=".85" /><rect x="14" y="34" width="150" height="4" fill="var(--border-strong)" /><rect x="14" y="44" width="120" height="4" fill="var(--border-strong)" />
                    <rect x="14" y="66" width="172" height="60" fill="var(--surface-2)" />
                    <rect x="0.5" y="170" width="199" height="129" fill="var(--surface-3)" stroke="var(--border-strong)" />
                    <rect x="14" y="184" width="90" height="6" fill="var(--text)" opacity=".7" /><rect x="14" y="198" width="160" height="4" fill="var(--border-strong)" />
                    <rect x="14" y="252" width="80" height="22" fill="none" stroke="var(--border-strong)" /><rect x="106" y="252" width="80" height="22" fill="var(--text)" opacity=".8" />
                    <rect x="12" y="210" width="176" height="34" fill="none" stroke="var(--critical)" strokeWidth="2" />
                  </svg>
                </div>
                <figcaption className="flex flex-col gap-4 text-sm">
                  <div className="flex flex-wrap gap-2"><SeverityBadge severity="critical" /><ConfidenceBadge confidence="confirmed" /><Badge tone="outline"><CATEGORY_ICON.journeys size={12} />Customer journeys</Badge></div>
                  <p className="display-s max-w-[22ch] text-ink">&ldquo;Book now&rdquo; cannot be tapped on a phone</p>
                  <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-1.5">
                    <dt className="diag text-ink-3">element</dt><dd className="mono text-ink">a.btn-book &ldquo;Book now&rdquo;</dd>
                    <dt className="diag text-ink-3">covered by</dt><dd className="mono text-ink">div#cookie-banner</dd>
                    <dt className="diag text-ink-3">tap test</dt><dd className="mono text-ink">5 of 5 points blocked</dd>
                  </dl>
                  <div className="grid gap-6 border-t border-line pt-4 sm:grid-cols-2">
                    <div><p className="text-xs font-[560] text-ink-3">What a customer experiences</p><p className="mt-1 text-ink-2">A visitor on a phone taps &ldquo;Book now&rdquo;. The cookie banner sits on top of it, so nothing happens.</p></div>
                    <div><p className="text-xs font-[560] text-ink-3">What to do</p><p className="mt-1 text-ink-2">Move the banner clear of the button, or make it shorter on small screens.</p></div>
                  </div>
                </figcaption>
              </figure>
            </Sub>
          </Section>


          {/* ------------------------------------------------------------ BOTH THEMES */}
          <Section id="themes" title="Both themes" intro="Nocturne and Pearl are designed separately. Any element can carry data-theme to set its own theme; scoped blocks are opaque and carry their own static glow.">
            <div className="grid gap-px overflow-hidden rounded-3xl md:grid-cols-2" style={{ boxShadow: 'var(--lg-drop)' }}>
              <div data-theme="light"><ThemeSample /></div>
              <div data-theme="dark"><ThemeSample /></div>
            </div>
          </Section>
        </main>
      </div>
    </div>
  );
}
