'use client';

import { useState } from 'react';
import { LogoMark } from '@/components/brand/logo';
import { SeverityGlyph } from '@/components/ui/badge';
import { BRAND } from '@/lib/brand';
import s from './agencies.module.css';

/**
 * The top and bottom of a shared report, as the product shows it and as a white-label report shows it. What
 * changes is exactly what white-label changes in the report (src/server/report/brand.ts): the name in the
 * header, the accent colour and a footer line. The agency is fictional.
 */
type Mode = 'product' | 'agency';

const AGENCY = { name: 'Fieldwork Studio', initials: 'FS', footer: 'Prepared by Fieldwork Studio for Olive & Ash. Questions: hello@fieldwork-studio.example' };

export function BrandPreview() {
  const [mode, setMode] = useState<Mode>('agency');
  const isAgency = mode === 'agency';
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={s.brandSwitch} role="group" aria-label="Show the report as" data-needs-js>
          <button type="button" aria-pressed={!isAgency} onClick={() => setMode('product')}>{BRAND.name}</button>
          <button type="button" aria-pressed={isAgency} onClick={() => setMode('agency')}>Your agency</button>
        </div>
        <span className="text-xs text-ink-3">Example · fictional agency and client</span>
      </div>

      <div className={`${s.sheet} mt-4`} data-brand={mode}>
        <div className={s.sheetBar} />
        <div className="px-5 pb-5 pt-5 md:px-7 md:pt-6">
          <div key={mode} className={`${s.swap} flex items-center gap-3`}>
            {isAgency
              ? <span className={s.brandMark} aria-hidden="true">{AGENCY.initials}</span>
              : <LogoMark size={28} />}
            <span className="title text-lg text-ink">{isAgency ? AGENCY.name : BRAND.name}</span>
          </div>
          <p className="mt-6 text-xs text-ink-3">Website check · olive-and-ash.example</p>
          <p className="title mt-1 text-2xl leading-tight text-ink md:text-3xl">3 problems worth fixing first</p>
          <ul className="mt-5 border-t border-line">
            {([
              ['high', 'The phone number differs between pages'],
              ['medium', 'The menu page is slow to show on a phone'],
              ['low', 'Two images have no text description'],
            ] as const).map(([sev, t]) => (
              <li key={t} className="flex items-center gap-3 border-b border-line py-2.5 text-sm text-ink">
                <SeverityGlyph severity={sev} className="shrink-0 text-ink-2" />{t}
              </li>
            ))}
          </ul>
        </div>
        <div className="border-t border-line bg-surface px-5 py-4 md:px-7">
          <p key={mode} className={`${s.swap} text-xs leading-5 text-ink-2`}>
            {isAgency ? AGENCY.footer : `Report by ${BRAND.name}.`}
          </p>
        </div>
      </div>
    </div>
  );
}
