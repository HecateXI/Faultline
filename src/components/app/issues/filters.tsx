'use client';
/**
 * Report filters for the issue workspace. A plain GET form (works without JavaScript, the URL is shareable); with
 * JavaScript, changing a select applies it at once and the search applies after a short pause.
 */
import { usePathname, useRouter } from 'next/navigation';
import { useRef, useTransition } from 'react';
import { IconClose, IconSearch } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { inputClass, Select } from '@/components/ui/form';
import { cn } from '@/lib/cn';

export interface FilterValues { status: string; severity: string; site: string; category: string; confidence: string; q: string; page: string }

export function IssueFilters({ values, sites, categories }: { values: FilterValues; sites: Array<{ id: string; name: string }>; categories: Array<{ id: string; label: string }> }) {
  const router = useRouter();
  const path = usePathname();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef(0);
  const [pending, start] = useTransition();
  const apply = () => {
    const fd = new FormData(form.current!);
    const qs = new URLSearchParams();
    for (const [k, v] of fd.entries()) if (typeof v === 'string' && v && !(k === 'status' && v === 'open')) qs.set(k, v);
    start(() => router.replace(`${path}${qs.size ? `?${qs}` : ''}`, { scroll: false }));
  };
  const active = values.severity || values.site || values.category || values.confidence || values.q || values.page;
  return (
    <form ref={form} method="get" action={path} role="search" aria-label="Filter issues" className="app-filters flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); apply(); }} aria-busy={pending || undefined}>
      <input type="hidden" name="status" value={values.status} />
      {values.page && <input type="hidden" name="page" value={values.page} />}
      <div className="relative min-w-0 flex-[1_1_14rem]">
        <label htmlFor="iq" className="sr-only">Search issues</label>
        <IconSearch size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" />
        <input id="iq" name="q" type="search" defaultValue={values.q} placeholder="Search titles and pages" maxLength={100}
          onChange={() => { window.clearTimeout(timer.current); timer.current = window.setTimeout(apply, 350); }}
          className={cn(inputClass, 'pl-8 max-lg:h-11 max-lg:text-md')} />
      </div>
      {sites.length > 1 && (
        <Sel name="site" label="Site" value={values.site} onChange={apply} options={[{ v: '', t: 'All sites' }, ...sites.map((x) => ({ v: x.id, t: x.name }))]} />
      )}
      <Sel name="severity" label="Severity" value={values.severity} onChange={apply} options={[{ v: '', t: 'Any severity' }, { v: 'critical', t: 'Critical' }, { v: 'high', t: 'High' }, { v: 'medium', t: 'Medium' }, { v: 'low', t: 'Low' }]} />
      <Sel name="confidence" label="Certainty" value={values.confidence} onChange={apply} options={[{ v: '', t: 'Confirmed and suspected' }, { v: 'confirmed', t: 'Confirmed' }, { v: 'suspected', t: 'Suspected' }]} />
      <Sel name="category" label="Category" value={values.category} onChange={apply} options={[{ v: '', t: 'All categories' }, ...categories.map((c) => ({ v: c.id, t: c.label }))]} />
      <noscript><Button type="submit" variant="secondary">Apply</Button></noscript>
      {active && (
        <Button type="button" variant="ghost" icon={<IconClose size={13} />} className="max-lg:h-11"
          onClick={() => {
            for (const el of Array.from(form.current?.elements ?? [])) if ((el instanceof HTMLInputElement && el.type !== 'hidden') || el instanceof HTMLSelectElement) el.value = '';
            start(() => router.replace(`${path}${values.status !== 'open' ? `?status=${values.status}` : ''}`, { scroll: false }));
          }}>Clear</Button>
      )}
    </form>
  );
}

function Sel({ name, label, value, options, onChange }: { name: string; label: string; value: string; options: Array<{ v: string; t: string }>; onChange: () => void }) {
  return (
    <div className="min-w-0 flex-[0_1_auto]">
      <label htmlFor={`f-${name}`} className="sr-only">{label}</label>
      <Select id={`f-${name}`} name={name} defaultValue={value} onChange={onChange} className={cn('max-w-[14rem] max-lg:h-11 max-lg:text-md', value && 'border-ink-3 text-ink')}>
        {options.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
      </Select>
    </div>
  );
}
