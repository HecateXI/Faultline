'use client';
/**
 * App navigation: the desktop rail (links, org switcher, search, user menu) and the phone tab bar.
 * Active state follows the current path. Counts come from the server render (open issues, scans running).
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { signOutAction } from '@/app/(auth)/actions';
import { switchOrgAction } from '@/app/app/actions';
import { IconCheck, IconChevronDown, IconFracture, IconGlobe, IconMonitor, IconMoon, IconPlus, IconScan, IconSearch, IconSettings, IconSun } from '@/components/icons';
import { setTheme, type Theme } from '@/components/theme';
import { cn } from '@/lib/cn';
import { initials } from '../format';
import { Menu, MenuLabel, MenuSeparator, menuItemClass } from './menu';

export interface ShellData {
  user: { name: string; email: string };
  org: { id: string; name: string; planName: string; role: string; kind: 'business' | 'agency' };
  orgs: Array<{ id: string; name: string; planName: string; role: string }>;
  counts: { openIssues: number; running: number };
  isDemo: boolean;
}

const NAV = [
  { href: '/app', label: 'Overview', icon: IconMonitor, key: 'o', exact: true },
  { href: '/app/sites', label: 'Sites', icon: IconGlobe, key: 's' },
  { href: '/app/issues', label: 'Issues', icon: IconFracture, key: 'i' },
  { href: '/app/scans', label: 'Scans', icon: IconScan, key: 'c' },
  { href: '/app/settings', label: 'Settings', icon: IconSettings, key: ',' },
] as const;

const isActive = (path: string, href: string, exact?: boolean) => (exact ? path === href : path === href || path.startsWith(`${href}/`));
const noSubscribe = () => () => {};
export const openPalette = (mode: 'search' | 'help' = 'search') => window.dispatchEvent(new CustomEvent('fl-palette', { detail: mode }));

export function SideNav({ data }: { data: ShellData }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5 px-3">
      {NAV.map((n) => {
        const Icon = n.icon;
        const active = isActive(path, n.href, 'exact' in n ? n.exact : false);
        return (
          <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined}
            className="app-nav-link relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm font-[530] text-ink-2 transition-colors duration-(--dur-quick) hover:bg-surface-2 hover:text-ink">
            <Icon size={16} />
            <span className="flex-1">{n.label}</span>
            {n.href === '/app/issues' && data.counts.openIssues > 0 && <span className="tabular text-xs text-ink-3">{data.counts.openIssues}<span className="sr-only"> open</span></span>}
            {n.href === '/app/scans' && data.counts.running > 0 && <span className="flex items-center gap-1.5 text-xs text-ink-3"><span className="live-dot" aria-hidden="true" /><span className="tabular">{data.counts.running}</span><span className="sr-only"> running</span></span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ data }: { data: ShellData }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
      <ul className="app-bottombar mx-auto grid max-w-xl grid-cols-5 rounded-2xl">
        {NAV.map((n) => {
          const Icon = n.icon;
          const active = isActive(path, n.href, 'exact' in n ? n.exact : false);
          return (
            <li key={n.href}>
              <Link href={n.href} aria-current={active ? 'page' : undefined}
                className="app-tab relative flex h-14 flex-col items-center justify-center gap-1 rounded-2xl text-2xs font-[560] text-ink-3 transition-colors duration-(--dur-quick) active:bg-surface-2">
                <span className="relative">
                  <Icon size={20} />
                  {n.href === '/app/scans' && data.counts.running > 0 && <span className="live-dot absolute -top-0.5 -right-1.5" aria-hidden="true" />}
                </span>
                {n.label}
                {n.href === '/app/issues' && data.counts.openIssues > 0 && <span className="sr-only">, {data.counts.openIssues} open</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function OrgSwitcher({ data, compact = false }: { data: ShellData; compact?: boolean }) {
  return (
    <Menu
      triggerLabel={`Organization: ${data.org.name}, ${data.org.planName} plan. Switch organization`}
      buttonClassName={cn('group flex w-full min-w-0 items-center gap-2 rounded-md text-left transition-colors duration-(--dur-quick) hover:bg-surface-2',
        compact ? 'h-11 max-w-[56vw] px-2' : 'h-11 px-2.5')}
      panelClassName="w-72"
      trigger={<>
        <span className="flex size-6 shrink-0 items-center justify-center rounded-sm bg-inverse text-2xs font-[650] text-inverse-ink" aria-hidden="true">{initials(data.org.name)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-[600] text-ink">{data.org.name}</span>
          {!compact && <span className="block truncate text-2xs text-ink-3">{data.org.planName} plan{data.isDemo ? ' · demo data' : ''}</span>}
        </span>
        <IconChevronDown size={14} className="shrink-0 text-ink-3" />
      </>}
    >
      <MenuLabel>Organizations</MenuLabel>
      {data.orgs.map((o) => (
        <form key={o.id} action={switchOrgAction}>
          <input type="hidden" name="orgId" value={o.id} />
          <button type="submit" data-menu-item className={menuItemClass} aria-current={o.id === data.org.id ? 'true' : undefined}>
            <span className="min-w-0 flex-1"><span className="block truncate text-ink">{o.name}</span><span className="block text-2xs text-ink-3">{o.planName} · {o.role}</span></span>
            {o.id === data.org.id && <IconCheck size={14} className="text-accent-ink" />}
          </button>
        </form>
      ))}
      <MenuSeparator />
      <Link href="/onboarding?new=1" data-menu-item data-close className={menuItemClass}><IconPlus size={14} />New organization</Link>
    </Menu>
  );
}

export function UserMenu({ data, side = 'top', align = 'start', compact = false }: { data: ShellData; side?: 'top' | 'bottom'; align?: 'start' | 'end'; compact?: boolean }) {
  const [theme, setThemeState] = useState<Theme>('light');
  useEffect(() => {
    const read = () => setThemeState((document.documentElement.dataset.theme as Theme) || 'light');
    read();
    window.addEventListener('fl-theme', read);
    return () => window.removeEventListener('fl-theme', read);
  }, []);
  return (
    <Menu
      side={side} align={align} triggerLabel={`Account: ${data.user.name}`} panelClassName="w-64"
      buttonClassName={cn('flex min-w-0 items-center gap-2.5 rounded-md text-left transition-colors duration-(--dur-quick) hover:bg-surface-2', compact ? 'size-11 justify-center' : 'h-11 w-full px-2.5')}
      trigger={<>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-2xs font-[650] text-ink-2" aria-hidden="true">{initials(data.user.name)}</span>
        {!compact && <span className="min-w-0 flex-1"><span className="block truncate text-sm font-[560] text-ink">{data.user.name}</span><span className="block truncate text-2xs text-ink-3">{data.user.email}</span></span>}
      </>}
    >
      <div className="px-2.5 pt-2 pb-2 text-xs text-ink-3"><span className="block truncate font-[560] text-ink">{data.user.name}</span><span className="block truncate">{data.user.email}</span></div>
      <MenuSeparator />
      <Link href="/app/settings" data-menu-item data-close className={menuItemClass}><IconSettings size={14} />Settings</Link>
      <button type="button" data-menu-item className={menuItemClass} onClick={() => { const t: Theme = theme === 'dark' ? 'light' : 'dark'; setTheme(t); setThemeState(t); }}>
        {theme === 'dark' ? <IconSun size={14} /> : <IconMoon size={14} />}{theme === 'dark' ? 'Light theme' : 'Dark theme'}
      </button>
      <button type="button" data-menu-item data-close className={menuItemClass} onClick={() => openPalette('help')}>
        <IconSearch size={14} />Keyboard shortcuts
      </button>
      <MenuSeparator />
      <form action={signOutAction}><button type="submit" data-menu-item className={menuItemClass}>Sign out</button></form>
    </Menu>
  );
}

export function SearchButton({ compact = false }: { compact?: boolean }) {
  // Apple keyboards show the Command key; read once on the client (the server renders "Ctrl").
  const mac = useSyncExternalStore(noSubscribe, () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), () => false);
  if (compact) {
    return (
      <button type="button" onClick={() => openPalette()} aria-label="Search and commands" className="inline-flex size-11 items-center justify-center rounded-md text-ink-2 hover:bg-surface-2 hover:text-ink">
        <IconSearch size={18} />
      </button>
    );
  }
  return (
    <button type="button" onClick={() => openPalette()} aria-keyshortcuts="Control+K Meta+K"
      className="flex h-8 w-full items-center gap-2 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink-3 transition-colors duration-(--dur-quick) hover:border-ink-3 hover:text-ink-2">
      <IconSearch size={14} />
      <span className="flex-1 text-left">Search or jump to</span>
      <kbd className="mono rounded-xs border border-line-strong border-b-2 px-1 text-[10px] leading-4 text-ink-3">{mac ? '⌘' : 'Ctrl'} K</kbd>
    </button>
  );
}
