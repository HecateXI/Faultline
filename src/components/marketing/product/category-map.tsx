'use client';

import { useState, type CSSProperties } from 'react';
import { CATEGORY_ICON, IconChevronDown } from '@/components/icons';
import type { Category } from '@/engine/types';
import type { MapCategory } from './data';
import s from './product.module.css';

/**
 * The eight report categories as a stratigraphic section: each band is as thick as its weight in the overall
 * score, with one tick per check (tick height = the check's weight inside its category). Choosing a band opens
 * its checks: what each one looks at, how it is tested and where it stops. Disclosure buttons, one open at a
 * time; on wide screens the open panel sits beside the section, on narrow screens directly under its band.
 * Without JavaScript every panel is shown (see the noscript rule in the page).
 */
export function CategoryMap({ categories }: { categories: MapCategory[] }) {
  const [open, setOpen] = useState<Category>(categories[0].id);
  return (
    <div className={s.map} data-catmap="">
      {categories.map((c, i) => {
        const Icon = CATEGORY_ICON[c.id];
        const isOpen = open === c.id;
        return (
          <div key={c.id} className="contents">
            <div className={s.band} data-last={i === categories.length - 1 ? '' : undefined}>
              <button
                type="button"
                id={`cat-${c.id}`}
                className={s.bandBtn}
                aria-expanded={isOpen}
                aria-controls={`cat-${c.id}-panel`}
                onClick={() => setOpen(c.id)}
                style={{ '--w': c.weight } as CSSProperties}
              >
                <span className="flex min-w-0 items-start gap-2.5">
                  {Icon && <Icon size={18} className="mt-0.5 shrink-0 opacity-70" />}
                  <span className="min-w-0">
                    <span className={s.bandLabel}>{c.label}</span>
                    <span className={`${s.bandMeta} block`}>{c.checks.length} checks</span>
                  </span>
                </span>
                <span className="text-right">
                  <span className={s.bandWeight}>{c.weight}</span>
                  <span className="sr-only"> of 100 in the overall score</span>
                </span>
                <span className={s.ticks} aria-hidden="true">
                  {c.checks.map((k) => <span key={k.key} className={s.tick} style={{ '--cw': k.weight } as CSSProperties} />)}
                </span>
              </button>
            </div>
            <section
              id={`cat-${c.id}-panel`}
              aria-labelledby={`cat-${c.id}-title`}
              className={s.panel}
              hidden={!isOpen}
              data-catpanel=""
            >
              <div key={isOpen ? 'on' : 'off'} className={isOpen ? s.panelIn : undefined}>
                <p className="text-sm text-ink-3">Weight {c.weight} of 100 · {c.checks.length} checks</p>
                <h3 id={`cat-${c.id}-title`} className="display-s mt-2 text-ink">{c.label}</h3>
                {c.question && <p className="lede mt-3">{c.question}</p>}
                <ul className="mt-6 border-b border-line">
                  {c.checks.map((k) => (
                    <li key={k.key}>
                      <details className={s.check}>
                        <summary className={s.checkSum}>
                          <span className="min-w-0">
                            <span className="block text-md font-[600] text-ink">{k.title}</span>
                            <span className="mt-1 block text-sm leading-6 text-ink-2">{k.description}</span>
                          </span>
                          <span className="text-right">
                            <span className={s.pips} aria-hidden="true">
                              {[1, 2, 3, 4, 5].map((n) => <span key={n} className={s.pip} data-on={n <= k.weight ? '' : undefined} />)}
                            </span>
                            <span className="sr-only">Weight {k.weight} of 5. </span>
                          </span>
                          <IconChevronDown size={16} className={s.checkChevron} aria-hidden="true" />
                        </summary>
                        <div className="grid grid-cols-1 gap-x-6 gap-y-3 pb-5 sm:grid-cols-2">
                          <div>
                            <h4 className="label">How it is tested</h4>
                            <p className="mt-1 text-sm leading-6 text-ink-2">{k.howTested}</p>
                          </div>
                          <div>
                            <h4 className="label">Where it stops</h4>
                            <p className="mt-1 text-sm leading-6 text-ink-2">{k.limitations}</p>
                          </div>
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        );
      })}
    </div>
  );
}
