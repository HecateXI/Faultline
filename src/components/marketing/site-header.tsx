'use client';
/**
 * Site header (marketing). The logo re-aligns its slipped strata on hover; a hairline indicator travels
 * between nav items on the `snappy` spring and rests under the current page; the bar hides while
 * scrolling down and returns on the way up. Phones get a full-screen sheet that opens with a slanted
 * "fault" wipe and staggered links, traps focus, closes on Escape and locks page scroll.
 * Without JavaScript every link is still a link; the sheet is simply unavailable (the footer lists all routes).
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Logo } from '@/components/brand/logo';
import { IconArrowRight } from '@/components/icons';
import { ThemeToggle } from '@/components/theme';
import { ButtonLink } from '@/components/ui/button';
import { Magnetic, useReducedMotion } from '@/components/ui/motion';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import { createSpring, SPRING } from '@/lib/motion';
import { NAV_PRIMARY, NAV_SECONDARY, SCAN_HREF, SIGN_IN_HREF } from './site';
import s from './site-header.module.css';

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

type SheetState = 'closed' | 'open' | 'closing';

export function SiteHeader() {
  const pathname = usePathname() ?? '/';
  const reduced = useReducedMotion();
  const headerRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [sheet, setSheet] = useState<SheetState>('closed');
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [routeAtOpen, setRouteAtOpen] = useState(pathname);
  const open = sheet === 'open';

  const close = useCallback((returnFocus = true) => {
    setSheet((st) => (st === 'open' ? (reduced ? 'closed' : 'closing') : st));
    if (returnFocus) requestAnimationFrame(() => toggleRef.current?.focus());
  }, [reduced]);

  // A navigation closes the sheet (adjusting state during render, not in an effect).
  if (sheet !== 'closed' && routeAtOpen !== pathname) { setSheet('closed'); setRouteAtOpen(pathname); }

  /* Hide on scroll down, show on scroll up; hairline once the page has moved. */
  useEffect(() => {
    let last = window.scrollY; let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        setScrolled(y > 4);
        // Stay visible while a keyboard user is in it (a mouse click that left focus here does not count).
        const focusInside = !!headerRef.current?.querySelector(':focus-visible');
        if (y < 96 || focusInside) setHidden(false);
        else if (y > last + 8) setHidden(true);
        else if (y < last - 8) setHidden(false);
        if (Math.abs(y - last) > 8 || y < 96) last = y;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);

  /* Sheet open: lock scroll, make the page inert, focus the first link, close on Escape / desktop width. */
  useEffect(() => {
    if (sheet === 'closed') return;
    const root = document.documentElement;
    const gap = window.innerWidth - root.clientWidth;
    const prev = { overflow: root.style.overflow, pad: document.body.style.paddingRight };
    root.style.overflow = 'hidden';
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    const outside = [document.getElementById('main'), document.querySelector<HTMLElement>('[data-site-footer]')].filter((el): el is HTMLElement => !!el);
    outside.forEach((el) => el.setAttribute('inert', ''));
    const mq = window.matchMedia('(min-width: 1024px)');
    const onMq = () => { if (mq.matches) setSheet('closed'); };
    mq.addEventListener('change', onMq);
    return () => {
      root.style.overflow = prev.overflow;
      document.body.style.paddingRight = prev.pad;
      outside.forEach((el) => el.removeAttribute('inert'));
      mq.removeEventListener('change', onMq);
    };
  }, [sheet]);

  useEffect(() => {
    if (!open) return;
    const first = headerRef.current?.querySelector<HTMLElement>('[data-sheet-link]');
    const t = window.setTimeout(() => first?.focus({ preventScroll: true }), reduced ? 0 : 160);
    return () => window.clearTimeout(t);
  }, [open, reduced]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const focusables = Array.from(headerRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])
      .filter((el) => el.getClientRects().length > 0 && !el.closest('[inert]'));
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const toggle = () => {
    if (sheet === 'open') close(false);
    else { setRouteAtOpen(pathname); setSheet('open'); setHidden(false); }
  };

  const showBar = !hidden || sheet !== 'closed';
  return (
    <>
    {/* Controls that only work with JavaScript (menu, theme, replay, pause, view switches) are hidden without it;
        the content they switch between is server-rendered in a sensible default state. */}
    <noscript><style>{'[data-needs-js]{display:none!important}'}</style></noscript>
    <header
      ref={headerRef}
      onKeyDown={onKeyDown}
      onFocus={() => setHidden(false)}
      data-hidden={!showBar || undefined}
      data-scrolled={scrolled || undefined}
      className={cn(s.header, 'sticky top-0 z-50')}
    >
      <div className={cn(s.bar, 'relative z-10 bg-bg')}>
        <div className="mx-auto flex h-14 w-full max-w-page items-center gap-6 px-gutter md:h-16 lg:gap-10">
          <Link href="/" aria-label={`${BRAND.name}, home`} className="group -mx-1.5 inline-flex min-h-11 items-center rounded-sm px-1.5">
            <Logo size={22} />
          </Link>
          <NavRail pathname={pathname} reduced={reduced} />
          <div className="ml-auto flex items-center gap-1 md:gap-2">
            <Link
              href={SIGN_IN_HREF}
              className="hidden h-10 items-center rounded-md px-3 text-base font-[520] text-ink-2 transition-colors duration-(--dur-quick) hover:bg-surface-2 hover:text-ink lg:inline-flex"
            >
              Sign in
            </Link>
            <span data-needs-js className="contents"><ThemeToggle /></span>
            <span className="ml-1 hidden sm:block">
              <Magnetic>
                <ButtonLink href={SCAN_HREF} variant="primary" size="lg">Scan your site</ButtonLink>
              </Magnetic>
            </span>
            <button
              ref={toggleRef}
              type="button"
              aria-expanded={open}
              aria-controls="site-menu"
              onClick={toggle}
              data-needs-js
              className="-mr-2 inline-flex size-11 items-center justify-center rounded-md text-ink transition-colors duration-(--dur-quick) hover:bg-surface-2 lg:hidden"
            >
              <span className="sr-only">{open ? 'Close menu' : 'Menu'}</span>
              <MenuGlyph open={open} />
            </button>
          </div>
        </div>
      </div>
      <MobileSheet state={sheet} pathname={pathname} onClose={() => close()} onDone={() => setSheet('closed')} />
    </header>
    </>
  );
}

/* ------------------------------------------------------------------ desktop nav with spring indicator */

function NavRail({ pathname, reduced }: { pathname: string; reduced: boolean }) {
  const listRef = useRef<HTMLUListElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const items = useRef<Array<HTMLAnchorElement | null>>([]);
  const springs = useRef<{ x: ReturnType<typeof createSpring>; w: ReturnType<typeof createSpring>; placed: boolean } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [focusIdx, setFocusIdx] = useState<number | null>(null);
  const active = NAV_PRIMARY.findIndex((l) => isActive(pathname, l.href));
  const target = hover ?? focusIdx ?? (active >= 0 ? active : null);

  useIsoLayoutEffect(() => {
    if (!springs.current) springs.current = { x: createSpring(0, SPRING.snappy), w: createSpring(0, SPRING.snappy), placed: false };
    const sp = springs.current;
    const bar = barRef.current;
    if (!bar) return;
    const apply = () => { bar.style.transform = `translate3d(${sp.x.value.toFixed(2)}px,0,0) scaleX(${Math.max(0, sp.w.value).toFixed(2)})`; };
    const measure = () => {
      if (target === null) return null;
      const el = items.current[target];
      if (!el) return null;
      const inset = 12;
      return { x: el.offsetLeft + inset, w: Math.max(0, el.offsetWidth - inset * 2) };
    };
    const m = measure();
    if (!m) { bar.style.opacity = '0'; return; }
    bar.style.opacity = '1';
    if (!sp.placed || reduced) { sp.x.snap(m.x); sp.w.snap(m.w); sp.placed = true; apply(); return; }
    sp.x.target = m.x; sp.w.target = m.w;
    let raf = 0; let last = 0;
    const loop = (t: number) => {
      const dt = last ? (t - last) / 1000 : 1 / 60; last = t;
      const a = sp.x.step(dt), b = sp.w.step(dt);
      apply();
      if (!(a && b)) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);

  // Fonts and resizes change item widths: re-place the indicator without animating.
  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const sp = springs.current; const bar = barRef.current;
      if (!sp || !bar || target === null) return;
      const el = items.current[target]; if (!el) return;
      sp.x.snap(el.offsetLeft + 12); sp.w.snap(Math.max(0, el.offsetWidth - 24));
      bar.style.transform = `translate3d(${sp.x.value}px,0,0) scaleX(${sp.w.value})`;
    });
    ro.observe(list);
    return () => ro.disconnect();
  }, [target]);

  return (
    <nav aria-label="Main" className="hidden lg:block">
      <ul ref={listRef} className="relative flex items-center" onPointerLeave={() => setHover(null)}>
        {NAV_PRIMARY.map((l, i) => {
          const on = i === active;
          return (
            <li key={l.href}>
              <Link
                ref={(el) => { items.current[i] = el; }}
                href={l.href}
                aria-current={on ? 'page' : undefined}
                onPointerEnter={() => setHover(i)}
                onFocus={() => setFocusIdx(i)}
                onBlur={() => setFocusIdx(null)}
                className={cn(
                  'relative inline-flex h-10 items-center rounded-md px-3 text-base font-[520] transition-colors duration-(--dur-quick)',
                  on ? 'text-ink' : 'text-ink-2 hover:text-ink',
                )}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
        <span ref={barRef} aria-hidden="true" className={cn(s.indicator, 'pointer-events-none absolute bottom-0.5 left-0 h-[1.5px] w-px origin-left bg-ink opacity-0')} />
      </ul>
    </nav>
  );
}

/* ------------------------------------------------------------------ menu glyph: strata that become an X */

function MenuGlyph({ open }: { open: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" className={s.glyph} data-open={open || undefined}>
      <rect className={s.g1} x="3" y="5" width="16" height="1.5" fill="currentColor" />
      <rect className={s.g2} x="3" y="10.25" width="11" height="1.5" fill="currentColor" />
      <rect className={s.g3} x="3" y="15.5" width="16" height="1.5" fill="currentColor" />
    </svg>
  );
}

/* ------------------------------------------------------------------ mobile sheet */

function MobileSheet({ state, pathname, onClose, onDone }: { state: SheetState; pathname: string; onClose: () => void; onDone: () => void }) {
  return (
    <div
      id="site-menu"
      data-state={state}
      onAnimationEnd={(e) => { if (e.target === e.currentTarget && state === 'closing') onDone(); }}
      className={cn(s.sheet, 'fixed inset-0 z-0 overflow-y-auto bg-bg pt-14 md:pt-16 lg:hidden')}
      aria-hidden={state === 'closed' || undefined}
    >
      <nav aria-label="Menu" className="mx-auto flex min-h-full w-full max-w-page flex-col px-gutter pb-8 pt-4">
        <ul className="border-t border-line">
          {NAV_PRIMARY.map((l, i) => {
            const on = isActive(pathname, l.href);
            return (
              <li key={l.href} className={s.item} style={{ ['--i' as string]: i }}>
                <Link
                  href={l.href}
                  data-sheet-link
                  aria-current={on ? 'page' : undefined}
                  onClick={onClose}
                  tabIndex={state === 'open' ? undefined : -1}
                  className="group flex min-h-16 items-center justify-between gap-4 border-b border-line py-3"
                >
                  <span className="display-s text-ink">{l.label}</span>
                  {on
                    ? <span className="flex items-center gap-2 text-sm text-ink-3"><span aria-hidden="true" className="h-px w-6 bg-accent-ink" />This page</span>
                    : <IconArrowRight size={20} className="text-ink-3 transition-transform duration-(--dur-base) group-hover:translate-x-1 group-hover:text-ink" />}
                </Link>
              </li>
            );
          })}
        </ul>
        <ul className={cn(s.item, 'mt-6 grid grid-cols-1 gap-x-6 sm:grid-cols-3')} style={{ ['--i' as string]: NAV_PRIMARY.length }}>
          {NAV_SECONDARY.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                onClick={onClose}
                tabIndex={state === 'open' ? undefined : -1}
                aria-current={isActive(pathname, l.href) ? 'page' : undefined}
                className="flex min-h-11 items-center text-md text-ink-2 hover:text-ink aria-[current=page]:text-ink"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className={cn(s.item, 'mt-auto grid gap-3 pt-10 sm:grid-cols-2')} style={{ ['--i' as string]: NAV_PRIMARY.length + 1 }}>
          <ButtonLink href={SIGN_IN_HREF} onClick={onClose} tabIndex={state === 'open' ? undefined : -1} variant="secondary" size="xl" className="w-full">Sign in</ButtonLink>
          <ButtonLink href={SCAN_HREF} onClick={onClose} tabIndex={state === 'open' ? undefined : -1} variant="accent" size="xl" className="w-full" iconRight={<IconArrowRight size={18} />}>Scan your site</ButtonLink>
        </div>
        <p className={cn(s.item, 'mt-5 text-sm text-ink-3')} style={{ ['--i' as string]: NAV_PRIMARY.length + 2 }}>
          Free, read-only scan. It never submits forms, logs in or buys.
        </p>
      </nav>
    </div>
  );
}
