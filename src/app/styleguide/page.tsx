import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Logo, LogoMark } from '@/components/brand/logo';
import { ALL_ICONS, CATEGORY_ICON, EVIDENCE_ICON, IconArrowRight, IconExport, IconScan, IconSeverity, IconShare, IconPage } from '@/components/icons';
import { ThemeToggle } from '@/components/theme';
import { Badge, CheckStatusBadge, ConfidenceBadge, SeverityBadge, SeverityGlyph } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { FractureDivider } from '@/components/ui/fracture-divider';
import { Field, Input, inputClassLg, Select, Textarea } from '@/components/ui/form';
import { Callout, EmptyState, Kbd, PageHeader, Panel, PanelHeader, Skeleton } from '@/components/ui/panel';
import { ScoreDial, ScoreMeter, Sparkline } from '@/components/ui/score';
import { CATEGORY_LABELS, type Category } from '@/engine/types';
import { BRAND } from '@/lib/brand';
import { DURATION, SPRING, dampingRatio } from '@/lib/motion';
import { EasingDemo, LogoCycle, MagneticDemo, NumberDemo, RevealDemo, SpringDemo, TokenValue } from './demos';

export const metadata: Metadata = {
  title: 'Style guide',
  robots: { index: false, follow: false, nocache: true },
};

const NAV = [
  ['idea', 'Idea'], ['logo', 'Logo'], ['colour', 'Colour'], ['type', 'Type'], ['icons', 'Icons'],
  ['motion', 'Motion'], ['controls', 'Controls'], ['status', 'Status'], ['instruments', 'Instruments'],
  ['surfaces', 'Surfaces'], ['patterns', 'Patterns'], ['themes', 'Both themes'],
] as const;

function Section({ id, title, intro, children }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-8 pt-20 first:pt-6">
      <h2 id={`${id}-h`} className="display-m text-ink">{title}</h2>
      {intro && <p className="body-lg mt-4 max-w-[60ch]">{intro}</p>}
      <div className="mt-10">{children}</div>
    </section>
  );
}

function Sub({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="border-t border-line pt-5 pb-10">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="text-md font-semibold text-ink">{title}</h3>
        {note && <p className="text-xs text-ink-3">{note}</p>}
      </div>
      {children}
    </div>
  );
}

function Swatch({ v, label, util, ring }: { v: string; label: string; util: string; ring?: boolean }) {
  return (
    <div className="min-w-0">
      <div className={`h-16 border ${ring ? 'border-line-strong' : 'border-transparent'}`} style={{ background: `var(${v})` }} />
      <p className="mt-2 truncate text-sm font-[560] text-ink">{label}</p>
      <p className="diag truncate">{util}</p>
      <TokenValue name={v} />
    </div>
  );
}

const NEUTRALS: Array<[string, string, string, boolean?]> = [
  ['--bg', 'Paper / page', 'bg-bg', true], ['--surface', 'Surface', 'bg-surface', true], ['--surface-2', 'Surface 2', 'bg-surface-2'],
  ['--surface-3', 'Surface 3', 'bg-surface-3'], ['--border', 'Line', 'border-line'], ['--border-strong', 'Line strong', 'border-line-strong'],
  ['--text', 'Ink (graphite)', 'text-ink'], ['--text-2', 'Ink 2', 'text-ink-2'], ['--text-3', 'Ink 3', 'text-ink-3'],
];
const BEAM: Array<[string, string, string, boolean?]> = [
  ['--accent', 'Beam', 'bg-accent'], ['--accent-soft', 'Beam soft', 'bg-accent-soft'], ['--accent-text', 'Beam ink', 'text-accent-ink'],
  ['--accent-on', 'On beam', 'text-accent-on'], ['--focus', 'Focus ring', 'outline-focus'],
];
const STEEL: Array<[string, string, string, boolean?]> = [['--steel', 'Steel', 'bg-steel'], ['--steel-2', 'Steel 2', 'bg-steel-2'], ['--steel-3', 'Steel 3', 'bg-steel-3']];
const SEVERITY = ['critical', 'high', 'medium', 'low', 'pass'] as const;
const SEV_ICON = { critical: 'critical', high: 'high', medium: 'medium', low: 'low' } as const;

const TYPE_SCALE: Array<[string, number, string]> = [['2xs', 11, 'text-2xs'], ['xs', 12, 'text-xs'], ['sm', 13, 'text-sm'], ['base', 14, 'text-base'], ['md', 16, 'text-md'], ['lg', 20, 'text-lg'], ['xl', 24, 'text-xl'], ['2xl', 32, 'text-2xl'], ['3xl', 44, 'text-3xl'], ['4xl', 60, 'text-4xl']];
const SEV_TEXT = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' } as const;

const EXAMPLE_ISSUES: Array<{ title: string; sev: 'critical' | 'high' | 'medium' | 'low'; conf: 'confirmed' | 'suspected'; path: string; cat: Category }> = [
  { title: '"Book now" cannot be tapped on a phone', sev: 'critical', conf: 'confirmed', path: '/contact', cat: 'mobile' },
  { title: '"Treatments & prices" leads to a missing page', sev: 'high', conf: 'confirmed', path: '/', cat: 'navigation' },
  { title: 'Two different prices for a first appointment', sev: 'high', conf: 'suspected', path: '/prices', cat: 'consistency' },
  { title: 'The home page takes 6.8 seconds to show on a phone', sev: 'medium', conf: 'confirmed', path: '/', cat: 'performance' },
  { title: 'The footer "Instagram" link goes nowhere', sev: 'low', conf: 'confirmed', path: '/ (footer)', cat: 'navigation' },
];

function ThemeSample() {
  return (
    <div className="flex flex-col gap-5 p-6">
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
      <FractureDivider at={0.58} slip={4} />
      <Callout tone="note" title="Not tested">Forms deliver messages: a public scan never submits a form.</Callout>
    </div>
  );
}

export default function StyleGuidePage() {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-page items-center justify-between gap-4 px-gutter">
          <a href="#idea" className="group inline-flex items-center"><Logo size={22} /></a>
          <p className="hidden text-xs text-ink-3 md:block">Design system · Controlled Fracture · internal, not linked, not indexed</p>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto grid max-w-page grid-cols-1 gap-x-12 px-gutter pb-32 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <nav aria-label="Style guide sections" className="hidden lg:block">
          <ol className="sticky top-20 mt-8 flex flex-col gap-0.5 text-sm">
            {NAV.map(([id, label], i) => (
              <li key={id}><a href={`#${id}`} className="flex items-baseline gap-3 py-1 text-ink-2 transition-colors hover:text-ink"><span className="diag w-5 text-ink-3">{String(i + 1).padStart(2, '0')}</span>{label}</a></li>
            ))}
          </ol>
        </nav>

        <main id="main" tabIndex={-1} className="min-w-0 outline-none">
          {/* ------------------------------------------------------------ IDEA */}
          <section id="idea" aria-labelledby="idea-h" className="pt-16">
            <h1 id="idea-h" className="display-xl max-w-[11ch] text-ink">Controlled Fracture.</h1>
            <div className="mt-10 grid gap-10 md:grid-cols-12">
              <p className="lede md:col-span-7">
                {BRAND.name} reveals invisible faults. A surface that looks whole is inspected by a beam; hairline fractures appear,
                displace, break apart, and are reconstructed into order: a ranked, evidenced list of what to fix.
              </p>
              <ol className="flex flex-col gap-3 text-sm text-ink-2 md:col-span-4 md:col-start-9">
                {[['Whole', 'paper, graphite, calm'], ['Inspected', 'the Beam: focus, hover, the scan'], ['Fractured', 'only where a fault exists'], ['Displaced', 'the slip: logo, press'], ['Reconstructed', 'order: the report, the app']].map(([a, b], i) => (
                  <li key={a} className="flex items-baseline gap-3 border-t border-line pt-3"><span className="diag w-5 shrink-0 text-ink-3">{i + 1}</span><span><span className="font-semibold text-ink">{a}</span> · {b}</span></li>
                ))}
              </ol>
            </div>
            <FractureDivider className="mt-16" at={0.64} slip={6} tone="strong" animate />
          </section>

          {/* ------------------------------------------------------------ LOGO */}
          <Section id="logo" title="Logo" intro="Three strata cut by one fault; the right side has slipped. Lines of a page, layers of rock, one break. The mark animates by state; it is monochrome, and only the beam and the crack use the accent.">
            <Sub title="States" note="LogoMark state = idle | aligned | scanning | found. Hovering a .group parent re-aligns an idle mark.">
              <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
                {(['idle', 'aligned', 'scanning', 'found'] as const).map((s) => (
                  <div key={s} className="flex flex-col items-start gap-3 border-l border-line pl-4">
                    <LogoMark size={64} state={s} className="text-ink" />
                    <p className="diag">{s}</p>
                  </div>
                ))}
              </div>
              <div className="mt-10"><LogoCycle /></div>
            </Sub>
            <Sub title="Lockups and app icon" note="Wordmark: Archivo 118 % width, 650 weight. Name from BRAND.name.">
              <div className="flex flex-wrap items-end gap-10">
                <a href="#logo" className="group"><Logo size={20} /></a>
                <a href="#logo" className="group"><Logo size={28} /></a>
                <a href="#logo" className="group"><Logo size={40} /></a>
                <span className="inline-flex bg-inverse p-4 text-inverse-ink"><Logo size={28} className="text-inverse-ink" /></span>
                <span className="inline-flex items-end gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icon.svg" alt="App icon" width={64} height={64} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icon.svg" alt="" width={32} height={32} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icon.svg" alt="" width={16} height={16} />
                </span>
              </div>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ COLOUR */}
          <Section id="colour" title="Colour" intro="Paper and graphite carry almost every screen. Steel appears sparingly. Beam cyan marks inspection: the one primary action, focus, live state. Severity colours belong to findings only. Spectral colours exist only inside diagnostic animations.">
            <Sub title="Paper and graphite"><div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-5">{NEUTRALS.map(([v, l, u, r]) => <Swatch key={v} v={v} label={l} util={u} ring={r} />)}</div></Sub>
            <Sub title="Beam" note="Fill always carries graphite text (accent-on). Links and focus use the deep Beam ink in light mode.">
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-5">{BEAM.map(([v, l, u, r]) => <Swatch key={v} v={v} label={l} util={u} ring={r} />)}</div>
            </Sub>
            <Sub title="Steel and sheen" note="Instrument chrome only: rules, the app icon plate, the score bezel. Never a large fill.">
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
                {STEEL.map(([v, l, u]) => <Swatch key={v} v={v} label={l} util={u} />)}
                <div><div className="sheen h-16" /><p className="mt-2 text-sm font-[560] text-ink">Sheen</p><p className="diag">.sheen</p></div>
              </div>
            </Sub>
            <Sub title="Severity" note="Glyph colour / soft background / text on soft. Always with the amplitude glyph and a word.">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {SEVERITY.map((s) => (
                  <div key={s} className="min-w-0">
                    <div className="flex h-16 items-end justify-between p-2" style={{ background: `var(--${s}-soft)` }}>
                      <span className="text-sm font-[560]" style={{ color: `var(--${s}-text)` }}>{s === 'pass' ? 'Pass' : s[0].toUpperCase() + s.slice(1)}</span>
                      {s !== 'pass' ? <IconSeverity severity={SEV_ICON[s]} size={18} className={SEV_TEXT[SEV_ICON[s]]} /> : <span className="size-3" style={{ background: 'var(--pass)' }} />}
                    </div>
                    <p className="diag mt-2">{s} · {s}-soft · {s}-ink</p>
                    <TokenValue name={`--${s}`} />
                  </div>
                ))}
                <div className="min-w-0">
                  <div className="flex h-16 items-end border border-dashed border-line-strong p-2" style={{ background: 'var(--untested-soft)' }}><span className="text-sm font-[560] text-ink-3">Not tested</span></div>
                  <p className="diag mt-2">untested · untested-soft</p>
                  <TokenValue name="--untested" />
                </div>
              </div>
            </Sub>
            <Sub title="Spectral (diagnostics only)" note="Beam dispersion and fracture edges inside canvas/SVG scenes. Never on UI chrome, text or backgrounds.">
              <div className="h-2 w-full" style={{ background: 'var(--spectral)' }} />
              <div className="mt-3 grid grid-cols-5 gap-2">{[1, 2, 3, 4, 5].map((n) => <div key={n}><div className="h-6" style={{ background: `var(--spectral-${n})` }} /><p className="diag mt-1">spectral-{n}</p></div>)}</div>
              <svg viewBox="0 0 600 60" className="mt-6 h-14 w-full" aria-hidden="true">
                <defs><linearGradient id="sg-sp" x1="0" x2="1"><stop offset="0" stopColor="var(--spectral-1)" /><stop offset=".3" stopColor="var(--spectral-2)" /><stop offset=".55" stopColor="var(--spectral-3)" /><stop offset=".75" stopColor="var(--spectral-4)" /><stop offset="1" stopColor="var(--spectral-5)" /></linearGradient></defs>
                <path d="M0 30 H250 L262 22 L270 40 L281 26 L292 34 L300 30 H600" fill="none" stroke="var(--text)" strokeWidth="1" />
                <path d="M250 31.5 L262 23.5 L270 41.5 L281 27.5 L292 35.5 L300 31.5" fill="none" stroke="url(#sg-sp)" strokeWidth="1" opacity=".8" transform="translate(1.5 1)" />
              </svg>
              <p className="text-xs text-ink-3">Example: a fracture edge. Graphite core, spectral dispersion offset by 1.5 px, under 1 px wide.</p>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ TYPE */}
          <Section id="type" title="Type" intro="Archivo Expanded for headlines: wide, engineered, stamped on the instrument. Instrument Sans for reading and UI. Martian Mono only for what the scanner measured. All three are OFL, self-hosted from npm.">
            <Sub title="Display (fluid)" note="clamp() from 360 px to 1600 px. Left-aligned, balanced, never all caps.">
              <div className="flex flex-col gap-8">
                <div><p className="display-xl text-ink">Everything looks fine.</p><p className="diag mt-2">.display-xl · 48 → 132 px · wdth 125 · wght 660 · -0.045em</p></div>
                <div><p className="display-l text-ink">Until you look closer.</p><p className="diag mt-2">.display-l · 40 → 92 px · wdth 125 · wght 640</p></div>
                <div><p className="display-m text-ink">Know exactly what to fix.</p><p className="diag mt-2">.display-m · 32 → 60 px · wdth 118 · wght 620</p></div>
                <div><p className="display-s text-ink">Stay ahead of the next problem.</p><p className="diag mt-2">.display-s · 24 → 38 px · wdth 112 · wght 600</p></div>
              </div>
            </Sub>
            <Sub title="Reading">
              <div className="grid gap-10 md:grid-cols-2">
                <div>
                  <p className="lede max-w-[34ch]">{BRAND.name} visits your website the way a customer would, on a phone and a desktop, and shows you what is quietly broken.</p>
                  <p className="diag mt-2">.lede · 18 → 24 px · Instrument Sans 400 · ink-2</p>
                </div>
                <div>
                  <p className="body-lg max-w-[52ch]">A visitor on a phone opens the contact page and taps &ldquo;Book now&rdquo;. The cookie banner sits on top of it, so nothing happens. Move the banner clear of the button, or make it shorter on small screens.</p>
                  <p className="diag mt-2">.body-lg · 16 → 18 px · line-height 1.6</p>
                </div>
              </div>
            </Sub>
            <Sub title="Diagnostics (mono)" note="URLs, selectors, HTTP statuses, timestamps, measurements. Never as a label above a heading.">
              <div className="flex flex-col gap-2 text-sm">
                <p><span className="mono text-ink">GET /contact</span> <span className="mono text-critical-ink">404</span> <span className="diag">· 390×844 · 6.8 s · 09 Dec 2026 14:02</span></p>
                <p className="mono text-ink-2">a.btn-book covered by div#cookie-banner</p>
                <p className="diag">.mono · .diag (11 px) · Martian Mono, wdth 87.5, wght 420, slashed zero</p>
              </div>
            </Sub>
            <Sub title="Product scale (fixed, dense)" note="App and report. Instrument Sans; page titles use .title (Archivo 112 %).">
              <div className="flex flex-col">
                {TYPE_SCALE.map(([n, px, cls]) => (
                  <div key={n} className="grid grid-cols-[7.5rem_1fr] items-baseline gap-4 border-b border-line py-2">
                    <span className="diag">text-{n} · {px}</span>
                    <span className={`${cls} truncate text-ink`}>Visitors on phones cannot tap &ldquo;Book now&rdquo;</span>
                  </div>
                ))}
                <div className="grid grid-cols-[7.5rem_1fr] items-baseline gap-4 py-3"><span className="diag">.title</span><span className="title text-xl text-ink">Northquay Physio · Issues</span></div>
                <div className="grid grid-cols-[7.5rem_1fr] items-baseline gap-4 py-3"><span className="diag">.numeral</span><span className="numeral text-4xl text-ink">61 <span className="text-2xl text-ink-3">/100</span></span></div>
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

          {/* ------------------------------------------------------------ MOTION */}
          <Section id="motion" title="Motion" intro="Motion explains: inspection, fracture, slip, reconstruction. Nothing fades up on scroll by default; nothing loops unless something live is happening. Every primitive pauses off-screen and honours reduced motion.">
            <Sub title="Durations" note="CSS: var(--dur-*). JS: DURATION in src/lib/motion.ts">
              <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3 lg:grid-cols-6">
                {Object.entries(DURATION).map(([k, v]) => (
                  <div key={k} className="bg-bg p-4"><p className="numeral text-2xl text-ink">{v}<span className="text-sm text-ink-3"> ms</span></p><p className="mt-1 text-sm font-[560] text-ink">{k}</p></div>
                ))}
              </div>
            </Sub>
            <Sub title="Easings"><EasingDemo /></Sub>
            <Sub title="Springs" note="Dependency-free solver (semi-implicit Euler, 240 Hz sub-steps). Move the pointer over the field.">
              <SpringDemo />
              <p className="diag mt-3">damping ratio · snappy {dampingRatio(SPRING.snappy).toFixed(2)} · gentle {dampingRatio(SPRING.gentle).toFixed(2)} · heavy {dampingRatio(SPRING.heavy).toFixed(2)} · numeric {dampingRatio(SPRING.numeric).toFixed(2)}</p>
            </Sub>
            <Sub title="AnimatedNumber + score instrument" note="Numbers use the over-damped numeric spring: they never show a value the data does not have."><NumberDemo /></Sub>
            <Sub title="TextReveal" note="SplitText line/word mask. Never on the LCP headline; once per act; never in the app."><RevealDemo /></Sub>
            <Sub title="Magnetic"><MagneticDemo /></Sub>
            <Sub title="Fracture divider" note="Zero JS. With animate, the crack draws as it enters the viewport (scroll-driven CSS).">
              <div className="flex flex-col gap-8">
                <FractureDivider at={0.3} slip={3} />
                <FractureDivider at={0.62} slip={6} tone="strong" animate />
                <FractureDivider at={0.8} slip={4} tone="accent" />
                <FractureDivider at={0.5} slip={8} tone="critical" />
              </div>
            </Sub>
            <Sub title="Live and loading" note="The only loops allowed: live scan activity and skeletons.">
              <div className="grid gap-8 md:grid-cols-3">
                <div className="flex flex-col gap-3"><span className="inline-flex items-center gap-2 text-sm text-ink"><span className="live-dot" aria-hidden="true" />Scanning northquay-physio.example</span><span className="diag">.live-dot</span></div>
                <div className="flex flex-col gap-3"><div className="beam-track w-full" /><span className="diag">.beam-track · indeterminate, never a fake percentage</span></div>
                <div className="flex flex-col gap-2"><Skeleton className="w-3/4" /><Skeleton className="w-1/2" /><Skeleton className="h-16 w-full" /><span className="diag">Skeleton</span></div>
              </div>
            </Sub>
          </Section>

          {/* ------------------------------------------------------------ CONTROLS */}
          <Section id="controls" title="Controls" intro="Crisp 4 px corners, no pills. The primary button is the signature: a beam inspects its lower edge on hover; press it and a hairline fault appears with a 1 px slip.">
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
          <Section id="surfaces" title="Surfaces" intro="Boxes only for real containers: a table, an evidence frame, a form. Everything else is grouped by rules, alignment and type. Hairlines, not shadows.">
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
          <Section id="themes" title="Both themes" intro="Paper and Graphite are designed separately. Any element can carry data-theme to set its own theme (for example a Graphite act inside a Paper page).">
            <div className="grid gap-px bg-line md:grid-cols-2">
              <div data-theme="light"><ThemeSample /></div>
              <div data-theme="dark"><ThemeSample /></div>
            </div>
          </Section>
        </main>
      </div>
    </div>
  );
}
