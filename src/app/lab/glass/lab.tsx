'use client';
/**
 * Client demos for /lab/glass. Everything here is a lab fixture: no scan runs, no data is fetched or stored.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Accordion, Checkbox, Dialog, GlassButton, GlassInput, GlassSelect, GlassSurface, Menu, Popover, RadioGroup,
  SegmentedControl, Slider, Tabs, Toaster, Toggle, Tooltip, glass, toast, useGlassTier,
  type GlassButtonStatus, type GlassMaterial,
} from '@/components/glass';
import { useStageStatus } from '@/components/stage/hooks';
import {
  IconArrowRight, IconCheck, IconDesktop, IconExport, IconFilter, IconGlobe, IconInfo, IconPhone, IconRescan,
  IconScan, IconSettings, IconShare,
} from '@/components/icons';
import { SeverityBadge, ConfidenceBadge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';

/* ------------------------------------------------------------------------------------------------ backdrops */

const LINES = [
  'GET /            200  412 ms   html 38 kB', 'GET /pricing     200  388 ms   4 images', 'GET /book-online 404  —        link from 3 pages',
  'console  TypeError: cart is undefined  (checkout.js:118)', 'GET /contact     200  1.9 s    form found, not submitted',
  'phone  "+1 (555) 010-2040" on /contact  vs  "+1 (555) 010-2400" in footer', 'mobile 390×844  tap target 28 px  #book-btn',
  'GET /menu.pdf    200  6.4 MB', 'robots.txt  allowed  crawl-delay none', 'GET /gallery     200  layout shift 0.31',
];

/** A wall of diagnostic text and light stripes: busy content for the glass to bend. Labelled example data. */
export function Wall({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none select-none overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]', className)}>
      <div className="absolute inset-0 opacity-70 [background:repeating-linear-gradient(115deg,transparent_0_46px,color-mix(in_oklab,var(--aurora-a)_14%,transparent)_46px_48px,transparent_48px_92px,color-mix(in_oklab,var(--aurora-c)_12%,transparent)_92px_93px)]" />
      <div className="absolute inset-0 [background-image:radial-gradient(color-mix(in_oklab,var(--text)_16%,transparent)_1px,transparent_1.4px)] [background-size:22px_22px]" />
      <div className="mono absolute inset-x-0 top-3 flex flex-col gap-1.5 px-gutter text-[13px] leading-5 text-ink-3/80">
        {Array.from({ length: 1 }).flatMap((_, k) => LINES.map((l, i) => (
          <span key={`${k}-${i}`} className="whitespace-nowrap" style={{ paddingLeft: `${((i * 7 + k * 13) % 9) * 18}px` }}>{l}</span>
        )))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ scan field */

export function ScanFieldDemo() {
  const [value, setValue] = useState('');
  const [status, setStatus] = useState<GlassButtonStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const valid = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(value.trim());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) { setError('Enter a website address, like yourbusiness.com'); setStatus('error'); window.setTimeout(() => setStatus('idle'), 1400); return; }
    setError(null); setStatus('loading');
    window.setTimeout(() => setStatus('success'), 2200);
    window.setTimeout(() => setStatus('idle'), 3600);
  };
  return (
    <form onSubmit={submit} noValidate className="relative max-w-2xl md:ml-[8%]" aria-describedby="scan-lab-note">
      <label htmlFor="scan-lab" className="sr-only">Website address</label>
      <GlassInput
        id="scan-lab" size="xl" inputMode="url" autoComplete="url" spellCheck={false} placeholder="yourbusiness.com"
        value={value} onChange={(e) => { setValue(e.target.value); if (error) setError(null); }}
        invalid={!!error} valid={valid && status !== 'error'}
        aria-describedby={error ? 'scan-lab-err' : undefined}
        leading={<IconGlobe size={20} />}
        trailing={<GlassButton type="submit" variant="activate" size="lg" status={status} statusText={status === 'success' ? 'Lab demo finished. No scan was run.' : error ?? undefined} iconRight={<IconArrowRight size={18} />}>Scan</GlassButton>}
      />
      {error ? <p id="scan-lab-err" role="alert" className="mt-2 pl-5 text-sm text-critical-ink">{error}</p>
        : <p id="scan-lab-note" className="mt-3 inline-block rounded-full bg-bg/70 px-3 py-1 text-sm text-ink-2">Lab demo: the button shows its loading and success states; nothing is scanned.</p>}
    </form>
  );
}

/* ------------------------------------------------------------------------------------------------ materials */

const MATERIALS: Array<{ m: GlassMaterial; name: string; use: string }> = [
  { m: 'clear', name: 'Clear liquid', use: 'Controls over the field' },
  { m: 'frost', name: 'Frosted liquid', use: 'Menus, cards, text' },
  { m: 'smoke', name: 'Dark smoked', use: 'Toasts, console' },
  { m: 'iris', name: 'Iridescent', use: 'The one selection' },
  { m: 'optical', name: 'Optical', use: 'Lenses, never text' },
];

export function MaterialsDemo() {
  return (
    <div className="relative mt-8 overflow-hidden rounded-[30px] px-4 py-10 md:px-10">
      <div aria-hidden="true" className="absolute inset-0">
        <div className="absolute inset-0 [background:repeating-linear-gradient(90deg,color-mix(in_oklab,var(--text)_22%,transparent)_0_2px,transparent_2px_24px)]" />
        <div className="display-l absolute top-[30%] left-4 whitespace-nowrap text-ink/45 select-none md:left-10">Aa Bb 0123 Refraction 404</div>
        <div className="display-m absolute bottom-[12%] right-4 whitespace-nowrap text-ink/30 select-none">GET /book-online 404</div>
        <div className="absolute top-1/2 left-[8%] h-28 w-[40%] -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--aurora-a)_55%,transparent),transparent)]" />
        <div className="absolute top-1/2 right-[6%] h-32 w-[36%] -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--aurora-c)_50%,transparent),transparent)]" />
      </div>
      <ul className="relative grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {MATERIALS.map(({ m, name, use }) => (
          <li key={m} className="flex flex-col items-center gap-3">
            <GlassSurface material={m} shape="round" interactive refract={{ priority: 5, bezel: 30, strength: 1.3, magnify: m === 'optical' ? 0.1 : 0.05, dispersion: m === 'optical' ? 0.14 : 0.1 }}
              className={cn('flex aspect-[4/3] w-full flex-col justify-end p-4', m === 'smoke' && 'text-lg-ink-smoke')}>
              {m !== 'optical' && (
                <>
                  <span className="text-[15px] font-[580]">{name}</span>
                  <span className={cn('text-xs', m === 'smoke' ? 'text-lg-ink-smoke/80' : 'text-ink-2')}>{use}</span>
                </>
              )}
            </GlassSurface>
            {m === 'optical' ? <span className="text-center text-sm"><span className="font-[580] text-ink">{name}</span><span className="block text-xs text-ink-2">{use}</span></span> : <span className="sr-only">{name}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ lens */

export function LensDemo() {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0.3, y: 0.33 });
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const move = (cx: number, cy: number) => {
    const b = box.current?.getBoundingClientRect();
    if (!b || !drag.current) return;
    setPos({ x: Math.min(1, Math.max(0, (cx - drag.current.dx - b.left) / b.width)), y: Math.min(1, Math.max(0, (cy - drag.current.dy - b.top) / b.height)) });
  };
  return (
    <div ref={box} className="relative mt-8 h-[420px] touch-none overflow-hidden rounded-[30px] border border-line bg-surface/60 md:h-[380px]">
      <div aria-hidden="true" className="absolute inset-0 grid grid-cols-1 gap-6 p-6 md:grid-cols-[1.2fr_1fr] md:p-8">
        <div className="flex flex-col gap-3">
          <p className="label">Example report fragment (fictional)</p>
          {[
            { s: 'critical' as const, c: 'confirmed' as const, t: 'The booking page returns "Not found"', d: 'Linked from the home page, the menu and the footer. A customer who taps "Book a table" sees an error.' },
            { s: 'high' as const, c: 'confirmed' as const, t: 'Two different phone numbers', d: 'The contact page and the footer disagree on the last four digits.' },
            { s: 'medium' as const, c: 'suspected' as const, t: 'Menu PDF is 6.4 MB', d: 'On a phone connection this can take a long time to open.' },
          ].map((f) => (
            <div key={f.t} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2"><SeverityBadge severity={f.s} /><ConfidenceBadge confidence={f.c} /></div>
              <p className="mt-2 text-md font-[580] text-ink">{f.t}</p>
              <p className="mt-1 text-sm text-ink-2">{f.d}</p>
            </div>
          ))}
        </div>
        <div className="hidden flex-col gap-2 rounded-2xl border border-line bg-surface-2 p-4 md:flex">
          <div className="h-3 w-24 rounded-full bg-ink/20" />
          <div className="mt-2 h-24 rounded-xl bg-[linear-gradient(120deg,color-mix(in_oklab,var(--aurora-a)_45%,var(--surface-3)),color-mix(in_oklab,var(--aurora-c)_40%,var(--surface-3)))]" />
          <div className="mt-2 grid grid-cols-3 gap-2">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-lg bg-surface-3" />)}</div>
          <p className="mono mt-auto text-[11px] text-ink-3">GET /book-online → 404 · captured 390×844</p>
        </div>
      </div>
      <GlassSurface
        material="optical" shape="capsule" interactive
        refract={{ priority: 9, bezel: 46, magnify: 0.16, dispersion: 0.16, profile: 2, strength: 1.2 }}
        role="slider" aria-label="Lens position" aria-valuetext={`${Math.round(pos.x * 100)}% across, ${Math.round(pos.y * 100)}% down`}
        aria-valuenow={Math.round(pos.x * 100)} aria-valuemin={0} aria-valuemax={100}
        tabIndex={0}
        className="absolute size-44 cursor-grab touch-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--focus) active:cursor-grabbing"
        style={{ left: `calc(${pos.x * 100}% - 88px)`, top: `calc(${pos.y * 100}% - 88px)` }}
        onPointerDown={(e: React.PointerEvent<HTMLElement>) => {
          const r = e.currentTarget.getBoundingClientRect();
          drag.current = { dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - (r.top + r.height / 2) };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e: React.PointerEvent<HTMLElement>) => move(e.clientX, e.clientY)}
        onPointerUp={() => { drag.current = null; }}
        onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
          const step = e.shiftKey ? 0.1 : 0.03;
          const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
          if (!d) return;
          e.preventDefault();
          setPos((p) => ({ x: Math.min(1, Math.max(0, p.x + d[0])), y: Math.min(1, Math.max(0, p.y + d[1])) }));
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ buttons */

export function ButtonsDemo() {
  const [save, setSave] = useState<GlassButtonStatus>('idle');
  const [retry, setRetry] = useState<GlassButtonStatus>('idle');
  return (
    <div className="mt-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <GlassButton variant="activate" size="xl" iconRight={<IconArrowRight size={18} />}>Scan your site</GlassButton>
        <GlassButton variant="primary" size="lg" iconRight={<IconArrowRight size={16} />}>See pricing</GlassButton>
        <GlassButton variant="secondary" size="lg" icon={<IconRescan size={16} />}>Rescan</GlassButton>
        <GlassButton variant="ghost" size="lg" icon={<IconShare size={16} />}>Share</GlassButton>
        <GlassButton variant="danger" size="lg">Delete site</GlassButton>
        <GlassButton variant="secondary" size="lg" disabled>Disabled</GlassButton>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <GlassButton variant="primary" size="md" status={save} statusText={save === 'success' ? 'Saved' : undefined}
          onClick={() => { setSave('loading'); window.setTimeout(() => setSave('success'), 1600); window.setTimeout(() => setSave('idle'), 2900); }}>
          Save changes
        </GlassButton>
        <GlassButton variant="secondary" size="md" status={retry} statusText={retry === 'error' ? 'Could not reach the site (lab demo)' : undefined}
          onClick={() => { setRetry('loading'); window.setTimeout(() => setRetry('error'), 1300); window.setTimeout(() => setRetry('idle'), 2800); }}>
          Try a failing action
        </GlassButton>
        <GlassButton variant="secondary" size="sm">Small</GlassButton>
        <Tooltip content="Settings"><GlassButton variant="secondary" size="md" iconOnly aria-label="Settings"><IconSettings size={18} /></GlassButton></Tooltip>
        <Tooltip content="Export JSON"><GlassButton variant="ghost" size="md" iconOnly aria-label="Export"><IconExport size={18} /></GlassButton></Tooltip>
        <GlassButton href="#controls" variant="secondary" size="md" iconRight={<IconArrowRight size={16} />}>A link</GlassButton>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ controls */

export function ControlsDemo() {
  const [device, setDevice] = useState('phone');
  const [alerts, setAlerts] = useState(true);
  const [pages, setPages] = useState(40);
  const [freq, setFreq] = useState('weekly');
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-2">
      <div className="flex flex-col gap-6">
        <SegmentedControl className="self-start" label="Device" value={device} onValueChange={setDevice}
          options={[{ value: 'phone', label: 'Phone', icon: <IconPhone size={16} /> }, { value: 'desktop', label: 'Desktop', icon: <IconDesktop size={16} /> }, { value: 'both', label: 'Both' }]} />
        <div className="flex flex-col gap-1">
          <Toggle label="Email me when something breaks" description="Lab only: nothing is sent." checked={alerts} onCheckedChange={setAlerts} />
          <Toggle label="Weekly digest" defaultChecked={false} />
        </div>
        <div className="flex flex-col">
          <Checkbox label="Include the phone check" defaultChecked />
          <Checkbox label="Include third-party embeds" description="Maps, booking widgets, chat." />
        </div>
        <RadioGroup legend="Report detail" name="detail" defaultValue="owner" options={[{ value: 'owner', label: 'For the owner', description: 'Plain language' }, { value: 'dev', label: 'For the developer', description: 'Selectors and requests' }]} />
        <Slider label="Pages to visit (example)" min={10} max={100} step={5} value={pages} onValueChange={setPages} format={(v) => `${v} pages`} />
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="freq" className="text-sm font-[560] text-ink">Check every</label>
          <GlassSelect id="freq" value={freq} onValueChange={setFreq} name="frequency"
            options={[{ value: 'daily', label: 'Day', hint: 'Every morning' }, { value: 'weekly', label: 'Week', hint: 'Monday morning' }, { value: 'monthly', label: 'Month' }]} />
        </div>
      </div>
      <div className="flex flex-col gap-6">
        <Tabs label="Report sections" listClassName="w-fit max-w-full" tabs={[
          { id: 'summary', label: 'Summary', panel: <p className="text-md text-ink-2">Three things to fix first, in plain language. The capsule stretches toward the tab you choose, then settles.</p> },
          { id: 'evidence', label: 'Evidence', panel: <p className="text-md text-ink-2">Screenshots, the request that failed, the exact text that disagrees.</p> },
          { id: 'history', label: 'History', panel: <p className="text-md text-ink-2">What changed since the last check.</p> },
          { id: 'untested', label: 'Not tested', panel: <p className="text-md text-ink-2">What we could not check and why. Never counted as a pass.</p> },
        ]} />
        <div className="flex flex-wrap items-center gap-3">
          <Menu label="Site actions" trigger={(p) => <GlassButton {...p} variant="secondary" size="md" iconRight={<IconArrowRight size={14} className="rotate-90" />}>Actions</GlassButton>}
            items={[
              { heading: 'This site' },
              { label: 'Rescan now', icon: <IconRescan size={16} />, onSelect: () => toast({ title: 'Lab demo', description: 'A real rescan would start here.', tone: 'info' }) },
              { label: 'Share report', icon: <IconShare size={16} />, onSelect: () => toast({ title: 'Link copied (lab demo)', tone: 'success' }) },
              { label: 'Export JSON', icon: <IconExport size={16} />, disabled: true },
              { separator: true },
              { label: 'Remove site', danger: true, onSelect: () => toast({ title: 'Nothing was removed', description: 'Lab demo.', tone: 'error' }) },
            ]} />
          <Popover label="Filters" trigger={(p) => <GlassButton {...p} variant="ghost" size="md" icon={<IconFilter size={16} />}>Filters</GlassButton>}>
            {(close) => (
              <div className="flex w-64 flex-col gap-1">
                <p className="text-sm font-[580] text-ink">Show findings</p>
                <Checkbox label="Confirmed" defaultChecked />
                <Checkbox label="Suspected" defaultChecked />
                <Checkbox label="Not tested" />
                <div className="mt-2 flex justify-end"><GlassButton variant="primary" size="sm" onClick={close}>Apply</GlassButton></div>
              </div>
            )}
          </Popover>
          <GlassButton variant="secondary" size="md" onClick={() => setDialog(true)}>Open dialog</GlassButton>
          <GlassButton variant="secondary" size="md" onClick={() => setSheet(true)}>Open sheet</GlassButton>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <GlassButton variant="ghost" size="sm" icon={<IconCheck size={14} />} onClick={() => toast({ title: 'Settings saved', description: 'Lab demo: nothing was stored.', tone: 'success' })}>Success toast</GlassButton>
          <GlassButton variant="ghost" size="sm" icon={<IconInfo size={14} />} onClick={() => toast({ title: 'Scan queued', description: 'Lab demo.', tone: 'info' })}>Info toast</GlassButton>
          <GlassButton variant="ghost" size="sm" onClick={() => toast({ title: 'Could not reach the site', description: 'Lab demo: the message is also shown in the page.', tone: 'error' })}>Error toast</GlassButton>
        </div>
        <Accordion single defaultOpen={['edges']} items={[
          { id: 'edges', title: 'Why does the edge bend the light?', content: 'The rim is curved like a lens. Where the glass slopes, the light behind it is pulled inward, so content near the edge looks compressed and slightly magnified.' },
          { id: 'colour', title: 'Where do the colours at the rim come from?', content: 'Dispersion: short wavelengths bend a little more than long ones, so red, green and blue land a pixel apart at the curved edge.' },
          { id: 'browsers', title: 'Does every browser see this?', content: 'Chromium renders the refraction. Safari and Firefox get the same material without the bending: blur, rims, thickness and highlights.' },
        ]} />
      </div>
      <Dialog open={dialog} onOpenChange={setDialog} title="Remove this site?" description="Monitoring stops and its history is deleted. This lab dialog does nothing."
        footer={<><GlassButton variant="ghost" size="md" onClick={() => setDialog(false)}>Cancel</GlassButton><GlassButton variant="danger" size="md" onClick={() => setDialog(false)}>Remove</GlassButton></>} />
      <Dialog open={sheet} onOpenChange={setSheet} side="bottom" title="Scan settings" description="A sheet rising from the bottom edge (phones)."
        footer={<GlassButton variant="primary" size="md" onClick={() => setSheet(false)}>Done</GlassButton>}>
        <Toggle label="Check the phone layout" defaultChecked />
      </Dialog>
      <Toaster />
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ readout */

export function EngineReadout() {
  const tier = useGlassTier();
  const stageStatus = useStageStatus();
  const [stats, setStats] = useState({ frameMs: 0, frames: 0, mapMs: 0, maps: 0, active: 0 });
  const [reason, setReason] = useState('');
  useEffect(() => {
    const iv = window.setInterval(() => { setStats({ ...glass.stats }); setReason(glass.capability.reason); }, 500);
    return () => window.clearInterval(iv);
  }, []);
  return (
    <GlassSurface material="frost" shape="round" className="p-6" aria-labelledby="readout-h">
      <h2 id="readout-h" className="flex items-center gap-2 text-md font-[580] text-ink"><IconScan size={18} />Engine</h2>
      <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <div><dt className="text-ink-3">Glass tier</dt><dd className="mono text-ink" data-testid="glass-tier">{tier}</dd></div>
        <div><dt className="text-ink-3">Stage tier</dt><dd className="mono text-ink">{stageStatus.info?.tier ?? stageStatus.state}</dd></div>
        <div><dt className="text-ink-3">Refracting</dt><dd className="mono text-ink" data-testid="glass-active">{stats.active}</dd></div>
        <div><dt className="text-ink-3">JS per frame</dt><dd className="mono text-ink" data-testid="glass-ms">{stats.frameMs.toFixed(3)} ms</dd></div>
        <div><dt className="text-ink-3">Last map</dt><dd className="mono text-ink">{stats.mapMs.toFixed(1)} ms ({stats.maps})</dd></div>
        <div><dt className="text-ink-3">Why</dt><dd className="text-ink-2">{reason}</dd></div>
      </dl>
      <p className="mt-4 text-sm text-ink-2">
        Compare tiers: <a className="link" href="?glass=css">CSS</a> · <a className="link" href="?glass=refract">refraction</a> · <a className="link" href="?glass=full">refraction + lighting</a> · <a className="link" href="?motion=reduce">reduced motion</a>
      </p>
    </GlassSurface>
  );
}
