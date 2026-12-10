'use client';
/**
 * Compact glass navigation for the app shell and the report on phones: a floating capsule tab bar at the bottom
 * (safe-area aware) with a frosted indicator that stretches between tabs (liquid spring) and rests on the
 * current section. Icons + short labels, >= 52 px targets, aria-current on the active tab. Frosted (it sits over
 * dense content), refraction at priority 9. Hidden from 1024 px (the desktop rail takes over) unless `always`.
 *
 *   <GlassTabBar items={[{ href: '/app', label: 'Overview', icon: <IconMonitor size={20}/>, exact: true }, ...]} />
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, type ReactNode } from 'react';
import { useReducedMotion } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { useGlass, useLiquidIndicator } from '../hooks';

export interface TabBarItem { href: string; label: string; icon: ReactNode; exact?: boolean; badge?: ReactNode }

export function GlassTabBar({ items, label = 'Sections', always = false, className }: { items: TabBarItem[]; label?: string; always?: boolean; className?: string }) {
  const path = usePathname() ?? '/';
  const reduced = useReducedMotion();
  const bar = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const active = items.find((i) => (i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`)))?.href ?? null;
  useLiquidIndicator(list, ind, active, reduced);
  useGlass(bar, { track: { radius: 80, rest: { x: 30, y: -50 } }, refract: { priority: 9, bezel: 18, magnify: 0.02, dispersion: 0.08 } });
  return (
    <div className={cn('gtabbar-wrap', !always && 'lg:hidden', className)}>
      <nav ref={bar} aria-label={label} className="gtabbar lg lg-frost lg-capsule" data-lg-live="">
        <div ref={list} className="relative flex flex-1 items-stretch gap-0.5">
          <span ref={ind} className="gseg-ind" aria-hidden="true" />
          {items.map((it) => (
            <Link key={it.href} href={it.href} data-ind-key={it.href} aria-current={it.href === active ? 'page' : undefined} className="gtabbar-item">
              <span className="relative inline-flex">{it.icon}{it.badge && <span className="absolute -top-1 -right-2.5">{it.badge}</span>}</span>
              <span>{it.label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
