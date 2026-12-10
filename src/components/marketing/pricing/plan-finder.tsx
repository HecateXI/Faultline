'use client';
/**
 * Plan finder: three plain questions (who you look after, how many sites, how often) recommend the
 * cheapest plan whose real limits cover the answers. The readout animates what changed: the plan name
 * slides in along a slanted mask, the price counts on the numeric spring (never overshoots), and every
 * limit that changed is inspected by a short beam. All five plans stay selectable on the scale below.
 * Server-rendered with the default answers, so the page is complete without JavaScript.
 */
import Link from 'next/link';
import { useId, useMemo, useRef, useState } from 'react';
import { IconArrowRight, IconCheck } from '@/components/icons';
import { ButtonLink } from '@/components/ui/button';
import { AnimatedNumber, useInView } from '@/components/ui/motion';
import { PLANS, PLAN_ORDER, type PlanId } from '@/lib/plans';
import { cn } from '@/lib/cn';
import { SCAN_HREF, SIGN_UP_HREF, earlyAccessHref } from '../site';
import { AUDIENCES, CADENCES, DIMENSIONS, MAX_SITES_INPUT, recommend, type Audience, type Cadence } from './data';
import s from './pricing.module.css';

const READOUT_DIMS = ['sites', 'scans', 'pages', 'schedule', 'prospect', 'history', 'seats', 'pdf', 'whitelabel'];

export function PlanFinder() {
  const id = useId();
  const [audience, setAudience] = useState<Audience>('own');
  const [sites, setSites] = useState(1);
  const [cadence, setCadence] = useState<Cadence>('weekly');
  const [picked, setPicked] = useState<PlanId | null>(null);
  const rec = useMemo(() => recommend(audience, sites, cadence), [audience, sites, cadence]);
  const shown: PlanId = picked ?? rec.id;
  const plan = PLANS[shown];
  const readoutRef = useRef<HTMLDivElement>(null);
  const readoutVisible = useInView(readoutRef, { threshold: 0.15 });

  const answer = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPicked(null); };
  const chooseAudience = (a: Audience) => {
    setAudience(a);
    setSites(AUDIENCES.find((x) => x.id === a)!.defaultSites);
    setPicked(null);
  };
  const clampSites = (n: number) => Math.max(1, Math.min(MAX_SITES_INPUT, Math.round(n) || 1));

  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-12">
      {/* ------------------------------------------------ questions */}
      <form className="flex flex-col gap-10 lg:col-span-5" onSubmit={(e) => e.preventDefault()} aria-describedby={`${id}-note`}>
        <fieldset className="min-w-0">
          <legend className="text-md font-[600] text-ink">I look after</legend>
          <div className="mt-3 grid gap-2">
            {AUDIENCES.map((a) => (
              <Option key={a.id} name={`${id}-aud`} checked={audience === a.id} onChange={() => chooseAudience(a.id)} label={a.label} hint={a.hint} />
            ))}
          </div>
        </fieldset>

        <fieldset className="min-w-0">
          <legend className="text-md font-[600] text-ink">How many websites?</legend>
          <div className="mt-3 flex items-center gap-3">
            <button type="button" onClick={() => answer(setSites)(clampSites(sites - 1))} disabled={sites <= 1} aria-label="One website fewer" className={s.step}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" stroke="currentColor" strokeWidth="1.5" /></svg>
            </button>
            <output htmlFor={`${id}-sites`} aria-live="off" className="numeral w-[3ch] text-center text-[2.75rem] leading-none text-ink">{sites}</output>
            <button type="button" onClick={() => answer(setSites)(clampSites(sites + 1))} disabled={sites >= MAX_SITES_INPUT} aria-label="One website more" className={s.step}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M8 3v10" stroke="currentColor" strokeWidth="1.5" /></svg>
            </button>
            <label htmlFor={`${id}-sites`} className="sr-only">Number of websites</label>
            <input
              id={`${id}-sites`} type="range" min={1} max={MAX_SITES_INPUT} step={1} value={sites}
              onChange={(e) => answer(setSites)(clampSites(Number(e.target.value)))}
              aria-valuetext={`${sites} ${sites === 1 ? 'website' : 'websites'}`}
              className={cn(s.range, 'ml-2 min-w-0 flex-1')}
              style={{ ['--fill' as string]: `${((sites - 1) / (MAX_SITES_INPUT - 1)) * 100}%` }}
            />
          </div>
        </fieldset>

        <fieldset className="min-w-0">
          <legend className="text-md font-[600] text-ink">How often should it look?</legend>
          <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {CADENCES.map((c) => (
              <Option key={c.id} name={`${id}-cad`} checked={cadence === c.id} onChange={() => answer(setCadence)(c.id)} label={c.label} hint={c.hint} compact />
            ))}
          </div>
        </fieldset>
        <p id={`${id}-note`} className="text-sm leading-6 text-ink-3">
          The suggestion is the cheapest plan whose limits cover your answers. Every limit is enforced by the product exactly as listed.
        </p>
      </form>

      {/* Phones: the suggestion follows the questions while the readout is out of view. */}
      <div aria-hidden={readoutVisible || undefined} className={cn(s.peek, 'sticky bottom-3 z-10 -my-6 lg:hidden')} data-hidden={readoutVisible || undefined}>
        <a href={`#${id}-readout`} tabIndex={readoutVisible ? -1 : undefined} className="flex min-h-14 items-center justify-between gap-4 rounded-md bg-inverse px-4 text-inverse-ink shadow-md">
          <span className="text-sm">Suggested: <strong className="font-[600]">{PLANS[rec.id].name}</strong>, €{PLANS[rec.id].priceEur}{PLANS[rec.id].priceEur > 0 ? ' a month' : ''}</span>
          <span className="flex items-center gap-1.5 text-sm font-[560]">Details<IconArrowRight size={16} /></span>
        </a>
      </div>

      {/* ------------------------------------------------ readout */}
      <div className="scroll-mt-24 lg:col-span-7" id={`${id}-readout`} ref={readoutRef}>
        <div className={cn(s.readout, 'rounded-lg border border-line-strong bg-bg')}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 md:px-7">
            <p className="label">{picked && picked !== rec.id ? 'Your choice' : 'Suggested for your answers'}</p>
            <p className="sr-only" aria-live="polite">{`${picked ? 'Showing' : 'Suggested plan:'} ${plan.name}, ${plan.priceEur === 0 ? 'free' : `€${plan.priceEur} a month excluding VAT`}.`}</p>
            {picked && picked !== rec.id && (
              <button type="button" onClick={() => setPicked(null)} className="inline-flex min-h-11 items-center text-sm font-[560] text-accent-ink underline-offset-4 hover:underline md:min-h-0">
                Back to the suggestion ({PLANS[rec.id].name})
              </button>
            )}
          </div>

          <div className="px-5 pb-6 pt-6 md:px-7 md:pb-8">
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
              <div className="min-w-0">
                <h3 className={cn(s.nameMask, 'display-m text-ink')}>
                  <span key={shown} className={s.nameIn}>{plan.name}</span>
                </h3>
                <p className="mt-2 text-md text-ink-2">{plan.audience}</p>
              </div>
              <p className="flex items-baseline gap-2">
                <span className="numeral text-[3.5rem] leading-none text-ink md:text-[4.25rem]">
                  €<AnimatedNumber value={plan.priceEur} />
                </span>
                <span className="text-sm leading-5 text-ink-3">{plan.priceEur === 0 ? <>no card,<br />no invoice</> : <>per month,<br />excl. VAT</>}</span>
              </p>
            </div>

            <ul className="mt-6 space-y-2.5">
              {(picked && picked !== rec.id ? [`You picked ${plan.name}. For your answers we would suggest ${PLANS[rec.id].name}.`] : rec.reasons).map((r) => (
                <li key={r} className="flex gap-3 text-md leading-6 text-ink-2"><IconCheck size={18} className="mt-[3px] text-ink" />{r}</li>
              ))}
            </ul>

            <dl className="mt-8 grid grid-cols-2 border-t border-line sm:grid-cols-3">
              {READOUT_DIMS.map((dimId) => {
                const d = DIMENSIONS.find((x) => x.id === dimId)!;
                const v = d.get(plan);
                return (
                  <div key={dimId} className="relative overflow-hidden border-b border-line py-3 pr-3">
                    <dt className="text-xs text-ink-3">{d.label}</dt>
                    <dd className={cn('mt-1 text-md font-[560]', v.on === false || v.n === 0 ? 'text-ink-3' : 'text-ink')}>
                      {d.kind === 'number' && v.n !== undefined && v.n > 0 && /^\d+$/.test(v.text) ? <AnimatedNumber value={v.n} /> : v.text}
                    </dd>
                    <span key={`${shown}-${v.text}`} aria-hidden="true" className={s.beam} />
                  </div>
                );
              })}
            </dl>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              {shown === 'free' ? (
                <>
                  <ButtonLink href={SCAN_HREF} variant="accent" size="xl" iconRight={<IconArrowRight size={18} />}>Scan your site now</ButtonLink>
                  <Link href={SIGN_UP_HREF} className="inline-flex min-h-11 items-center px-1 text-md font-[560] text-ink underline-offset-4 hover:underline">or create a free account</Link>
                </>
              ) : (
                <>
                  <ButtonLink href={earlyAccessHref(shown)} variant="primary" size="xl" iconRight={<IconArrowRight size={18} />}>Request early access to {plan.name}</ButtonLink>
                  <p className="text-sm leading-5 text-ink-3 sm:max-w-[16rem]">We reply personally and switch the plan on by hand.</p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ------------------------------------------------ all five plans */}
        <fieldset className="mt-8 min-w-0">
          <legend className="label">All plans</legend>
          <div className={cn(s.scale, 'mt-3')} style={{ ['--sel' as string]: PLAN_ORDER.indexOf(shown) }}>
            <span aria-hidden="true" className={s.scaleMarker} />
            {PLAN_ORDER.map((pid) => {
              const p = PLANS[pid];
              const on = pid === shown;
              return (
                <label key={pid} data-on={on || undefined} className={s.stop}>
                  <input type="radio" name={`${id}-plan`} value={pid} checked={on} onChange={() => setPicked(pid)} className="sr-only" />
                  <span className="block text-md font-[600] text-ink">{p.name}</span>
                  <span className="tabular block text-sm text-ink-2">€{p.priceEur}{p.priceEur > 0 ? ' / month' : ''}</span>
                  {pid === rec.id && <span className="mt-1 inline-flex items-center gap-1.5 text-xs font-[560] text-accent-ink"><span aria-hidden="true" className="size-1.5 bg-accent" />Suggested</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>
    </div>
  );
}

function Option({ name, checked, onChange, label, hint, compact }: { name: string; checked: boolean; onChange: () => void; label: string; hint: string; compact?: boolean }) {
  return (
    <label data-on={checked || undefined} className={cn(s.option, compact ? 'min-h-14 px-4 py-2.5' : 'min-h-16 px-4 py-3')}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      <span aria-hidden="true" className={s.optionMark} />
      <span className="min-w-0">
        <span className="block text-md font-[560] text-ink">{label}</span>
        <span className="block text-sm text-ink-3">{hint}</span>
      </span>
    </label>
  );
}
