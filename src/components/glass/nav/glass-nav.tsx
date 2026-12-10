'use client';
/**
 * Floating Liquid Glass navigation (docs/LIQUID_AURORA.md section 11).
 *
 * Desktop: a capsule of clear glass floating 12 px below the top. It refracts what scrolls behind it (tier B),
 * turns frosted when page content (not just the field) is behind it, takes the colour of the aurora section
 * behind in its drop light, and shrinks from 60 to 52 px after 80 px of scroll (returns on the way up). A frosted
 * indicator capsule stretches between links (hover/focus) and rests on the current page.
 * Phones/tablets: the capsule spans the width minus 12 px; the menu button stretches the glass into a
 * full-height frosted sheet (morph from the button, links stagger in after 160 ms), focus is trapped, Escape and
 * navigation close it, page scroll is locked and the page is inert. Targets >= 48 px.
 * Without JavaScript every link is a link; the sheet is unavailable (the footer lists all routes).
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { IconArrowRight } from '@/components/icons';
import { ThemeToggle } from '@/components/theme';
import { useReducedMotion } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { GlassButton } from '../button';
import { useGlass, useIsoLayoutEffect, useLiquidIndicator } from '../hooks';
import { morphFrom } from '../panel';

export interface GlassNavLink { href: string; label: string }

export interface GlassNavProps {
  links: readonly GlassNavLink[];
  /** Extra links shown in the phone sheet only. */
  secondary?: readonly GlassNavLink[];
  /** The brand lockup (e.g. <Logo/>); rendered inside a link to `brandHref`. */
  brand: ReactNode;
  brandLabel: string;
  brandHref?: string;
  signIn?: GlassNavLink;
  cta?: GlassNavLink;
  /** A line under the sheet's actions (e.g. what the free scan does). */
  sheetNote?: ReactNode;
  /** Render a spacer in the flow so content starts below the floating capsule (default true). */
  reserve?: boolean;
  /** Elements made inert while the sheet is open (default: #main and [data-site-footer]). */
  inertSelector?: string;
}

const isActive = (pathname: string, href: string) => href !== '/' && (pathname === href || pathname.startsWith(`${href}/`));
type SheetState = 'closed' | 'open' | 'closing';

export function GlassNav({ links, secondary = [], brand, brandLabel, brandHref = '/', signIn, cta, sheetNote, reserve = true, inertSelector = '#main, [data-site-footer]' }: GlassNavProps) {
  const pathname = usePathname() ?? '/';
  const reduced = useReducedMotion();
  const capsule = useRef<HTMLElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const sheetContent = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const [state, setState] = useState<SheetState>('closed');
  const [routeAtOpen, setRouteAtOpen] = useState(pathname);
  useGlass(capsule, { track: { radius: 140, rest: { x: 22, y: -60 } }, refract: { priority: 10, bezel: 20, magnify: 0.025, dispersion: 0.1, profile: 2.4 }, adapt: true });

  // A navigation closes the sheet (state adjusted during render).
  if (state !== 'closed' && routeAtOpen !== pathname) { setState('closed'); setRouteAtOpen(pathname); }

  /* Shrink after 80 px of scroll down; expand on the way up (Apple tab bar behaviour). */
  useEffect(() => {
    let last = window.scrollY; let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        if (y < 80) setCompact(false);
        else if (y > last + 6) setCompact(true);
        else if (y < last - 6) setCompact(false);
        if (Math.abs(y - last) > 6) last = y;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);

  const close = useCallback((returnFocus = true) => {
    if (state !== 'open') return;
    const s = sheet.current, b = menuBtn.current;
    setState('closing');
    const done = () => { setState('closed'); if (returnFocus) b?.focus({ preventScroll: true }); };
    if (s && b && !reduced) morphFrom(s, null, b.getBoundingClientRect(), { reverse: true, radiusFrom: 9999, radiusTo: 30 }).then(done);
    else done();
  }, [state, reduced]);

  const toggle = () => {
    if (state === 'open') close(false);
    else if (state === 'closed') { setRouteAtOpen(pathname); setState('open'); }
  };

  /* Open: morph out of the menu button (before paint), lock scroll, make the page inert, focus the first link. */
  useIsoLayoutEffect(() => {
    if (state !== 'open') return;
    const s = sheet.current, b = menuBtn.current;
    if (s && b) morphFrom(s, null, b.getBoundingClientRect(), { radiusFrom: 9999, radiusTo: 30 });
  }, [state]);
  useEffect(() => {
    if (state !== 'open') return;
    const root = document.documentElement;
    const gap = window.innerWidth - root.clientWidth;
    const prev = { overflow: root.style.overflow, pad: document.body.style.paddingRight };
    root.style.overflow = 'hidden';
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    const outside = Array.from(document.querySelectorAll<HTMLElement>(inertSelector));
    outside.forEach((el) => el.setAttribute('inert', ''));
    const t = window.setTimeout(() => sheet.current?.querySelector<HTMLElement>('[data-sheet-link]')?.focus({ preventScroll: true }), reduced ? 0 : 200);
    const mq = window.matchMedia('(min-width: 1024px)');
    const onMq = () => { if (mq.matches) setState('closed'); };
    mq.addEventListener('change', onMq);
    return () => {
      window.clearTimeout(t);
      root.style.overflow = prev.overflow;
      document.body.style.paddingRight = prev.pad;
      outside.forEach((el) => el.removeAttribute('inert'));
      mq.removeEventListener('change', onMq);
    };
  }, [state, reduced, inertSelector]);

  /* Escape closes; Tab cycles between the menu button and the sheet. */
  useEffect(() => {
    if (state !== 'open') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const focusables = [menuBtn.current, ...Array.from(sheet.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])]
        .filter((el): el is HTMLElement => !!el && el.getClientRects().length > 0);
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [state, close]);

  return (
    <>
      <noscript><style>{'[data-needs-js]{display:none!important}'}</style></noscript>
      <div className="gnav-wrap">
        <nav
          ref={capsule}
          aria-label="Main"
          className="gnav lg lg-clear lg-capsule"
          data-lg-live=""
          data-lg-adapt=""
          data-compact={compact && state === 'closed' ? '' : undefined}
        >
          <Link href={brandHref} aria-label={brandLabel} className="group -ml-1.5 inline-flex min-h-11 shrink-0 items-center rounded-full px-1.5 focus-visible:outline-2 focus-visible:outline-offset-2">
            {brand}
          </Link>
          <NavLinks links={links} pathname={pathname} reduced={reduced} />
          <div className="gnav-actions">
            {signIn && <Link href={signIn.href} className="gnav-signin gnav-link">{signIn.label}</Link>}
            <span data-needs-js className="contents"><ThemeToggle /></span>
            {cta && (
              <span className="gnav-cta">
                <GlassButton href={cta.href} variant="primary" size="md" iconRight={<IconArrowRight size={16} />}>{cta.label}</GlassButton>
              </span>
            )}
            <span className="gnav-menu" data-needs-js>
              <GlassButton
                ref={menuBtn}
                variant="secondary" size="md" iconOnly refract={false} magnetic={false}
                aria-expanded={state === 'open'} aria-controls="gnav-sheet"
                aria-label={state === 'open' ? 'Close menu' : 'Menu'}
                onClick={toggle}
              >
                <svg className="gnav-glyph" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <line className="gl-1" x1="5" y1="8.5" x2="19" y2="8.5" />
                  <line className="gl-2" x1="5" y1="15.5" x2="19" y2="15.5" />
                </svg>
              </GlassButton>
            </span>
          </div>
        </nav>
      </div>
      {reserve && <div aria-hidden="true" className="h-[84px] shrink-0" />}
      <div
        ref={sheet}
        id="gnav-sheet"
        className="gsheet lg lg-frost lg:hidden"
        data-state={state}
        hidden={state === 'closed'}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
      >
        <div ref={sheetContent} className="mx-auto flex min-h-full w-full max-w-xl flex-col">
          <ul className="flex flex-col">
            {links.map((l, i) => {
              const on = isActive(pathname, l.href);
              return (
                <li key={l.href} className="gsheet-item" style={{ ['--i' as string]: i }}>
                  <Link href={l.href} data-sheet-link aria-current={on ? 'page' : undefined} onClick={() => close(false)} className="gsheet-link">
                    {l.label}
                    {on ? <span className="text-sm font-sans font-[520] tracking-normal text-ink-3">This page</span> : <IconArrowRight size={20} className="text-ink-3" />}
                  </Link>
                </li>
              );
            })}
          </ul>
          {secondary.length > 0 && (
            <ul className="gsheet-item mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-4" style={{ ['--i' as string]: links.length }}>
              {secondary.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} onClick={() => close(false)} aria-current={isActive(pathname, l.href) ? 'page' : undefined} className="inline-flex min-h-12 items-center text-md text-ink-2 hover:text-ink aria-[current=page]:text-ink">{l.label}</Link>
                </li>
              ))}
            </ul>
          )}
          <div className="gsheet-item mt-auto grid gap-3 pt-8 sm:grid-cols-2" style={{ ['--i' as string]: links.length + 1 }}>
            {signIn && <GlassButton href={signIn.href} onClick={() => close(false)} variant="secondary" size="xl" className="w-full">{signIn.label}</GlassButton>}
            {cta && <GlassButton href={cta.href} onClick={() => close(false)} variant="activate" size="xl" className="w-full" iconRight={<IconArrowRight size={18} />}>{cta.label}</GlassButton>}
          </div>
          {sheetNote && <p className="gsheet-item mt-4 text-sm text-ink-3" style={{ ['--i' as string]: links.length + 2 }}>{sheetNote}</p>}
        </div>
      </div>
    </>
  );
}

function NavLinks({ links, pathname, reduced }: { links: readonly GlassNavLink[]; pathname: string; reduced: boolean }) {
  const list = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const active = links.find((l) => isActive(pathname, l.href))?.href ?? null;
  useLiquidIndicator(list, ind, hover ?? focus ?? active, reduced);
  return (
    <div ref={list} className="gnav-links" onPointerLeave={() => setHover(null)}>
      <span ref={ind} className="gseg-ind" aria-hidden="true" />
      <ul className="contents">
      {links.map((l) => (
        <li key={l.href} className="contents">
          <Link
            href={l.href}
            data-ind-key={l.href}
            aria-current={l.href === active ? 'page' : undefined}
            onPointerEnter={() => setHover(l.href)}
            onFocus={() => setFocus(l.href)}
            onBlur={() => setFocus(null)}
            className={cn('gnav-link')}
          >
            {l.label}
          </Link>
        </li>
      ))}
      </ul>
    </div>
  );
}
