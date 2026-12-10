import Link from 'next/link';
import { IconArrowRight } from '@/components/icons';
import { cn } from '@/lib/cn';
import s from './fault.module.css';

export interface Road { href: string; title: string; note: string }

export const ROADS: Road[] = [
  { href: '/', title: 'Scan a site', note: 'The free scan starts on the home page.' },
  { href: '/product', title: 'What a report contains', note: 'Evidence, certainty and how the score is made.' },
  { href: '/pricing', title: 'Pricing', note: 'Five plans, with their limits.' },
  { href: '/use-cases', title: 'Use cases', note: 'The journeys we check, by industry.' },
  { href: '/contact', title: 'Tell us about it', note: 'If a link on our site sent you here, we would like to fix it.' },
];

/** Ways out of a dead end, as a ruled list. Hovering or focusing one mends the surface (see faultZone). */
export function Roads({ roads = ROADS, label = 'Where to go instead', className }: { roads?: Road[]; label?: string; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className={cn(s.roads)}>
        {roads.map((r) => (
          <li key={r.href}>
            <Link href={r.href} className={s.road}>
              <span><span className={s.roadTitle}>{r.title}</span><span className={s.roadNote}>{r.note}</span></span>
              <IconArrowRight size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
