'use client';
/**
 * Command palette (Cmd/Ctrl+K, or "/"): jump to pages, sites and open issues, start a scan, switch theme or
 * organization. Keyboard shortcuts: "g" then o/s/i/c/, to navigate, "?" for the list. A native <dialog>
 * (focus trapped, Escape closes); combobox + listbox semantics with aria-activedescendant.
 */
import { useRouter } from 'next/navigation';
import { startTransition, useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentType } from 'react';
import { signOutAction } from '@/app/(auth)/actions';
import { startScanFor, switchOrgAction } from '@/app/app/actions';
import { IconArrowRight, IconFracture, IconGlobe, IconMonitor, IconMoon, IconPlus, IconScan, IconSearch, IconSettings, IconSeverity, IconSun, type IconProps } from '@/components/icons';
import { setTheme } from '@/components/theme';
import type { Severity } from '@/engine/types';
import { cn } from '@/lib/cn';
import type { ShellData } from './nav';

export interface PaletteSite { id: string; name: string; hostname: string; clientName: string | null; running: boolean }
export interface PaletteIssue { id: string; title: string; severity: Severity; siteName: string }

/** What choosing an item does. Data only: the palette performs it in an event handler (runItem). */
type Act = { t: 'go'; href: string } | { t: 'theme' } | { t: 'org'; orgId: string } | { t: 'signout' } | { t: 'scan'; siteId: string; name: string };
type Item = {
  id: string; group: string; label: string; hint?: string; keywords?: string;
  /** The hint is an address (rendered in the diagnostic face). */
  hintMono?: boolean;
  icon?: ComponentType<IconProps> | null; severity?: Severity;
  act: Act;
};

const SHORTCUTS: Array<[string, string]> = [
  ['⌘K / Ctrl K', 'Open or close this palette'],
  ['/', 'Open the palette'],
  ['g then o', 'Overview'], ['g then s', 'Sites'], ['g then i', 'Issues'], ['g then c', 'Scans'], ['g then ,', 'Settings'],
  ['?', 'Show these shortcuts'],
  ['Up, Down, Enter, Esc', 'Move, choose, close'],
];
const SEV_TEXT: Record<Severity, string> = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' };
const GO: Record<string, string> = { o: '/app', s: '/app/sites', i: '/app/issues', c: '/app/scans', ',': '/app/settings' };

const typing = (el: EventTarget | null) => {
  const t = el as HTMLElement | null;
  return !!t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
};

export function CommandPalette({ data, sites, issues, canScan, canManage }: { data: ShellData; sites: PaletteSite[]; issues: PaletteIssue[]; canScan: boolean; canManage: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const uid = useId();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'search' | 'help'>('search');
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState<string | null>(null);

  const open = useCallback((m: 'search' | 'help' = 'search') => {
    const d = ref.current;
    setMode(m); setQuery(''); setActive(0); setStatus(null);
    if (d && !d.open) d.showModal();
    requestAnimationFrame(() => input.current?.focus());
  }, []);
  const close = useCallback(() => ref.current?.close(), []);
  const go = useCallback((href: string) => { close(); router.push(href); }, [close, router]);

  // Global shortcuts.
  useEffect(() => {
    let gAt = 0;
    const onKey = (e: KeyboardEvent) => {
      const d = ref.current;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (d?.open) close(); else open();
        return;
      }
      if (d?.open || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (e.key === '/') { e.preventDefault(); open(); return; }
      if (e.key === '?') { e.preventDefault(); open('help'); return; }
      if (e.key === 'g') { gAt = Date.now(); return; }
      if (gAt && Date.now() - gAt < 1200 && GO[e.key]) { e.preventDefault(); gAt = 0; router.push(GO[e.key]); return; }
      gAt = 0;
    };
    const onOpen = (e: Event) => open(((e as CustomEvent).detail as 'search' | 'help') ?? 'search');
    window.addEventListener('keydown', onKey);
    window.addEventListener('fl-palette', onOpen);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('fl-palette', onOpen); };
  }, [open, close, router]);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [
      { id: 'nav-o', group: 'Go to', label: 'Overview', icon: IconMonitor, act: { t: 'go', href: '/app' } },
      { id: 'nav-s', group: 'Go to', label: 'Sites', icon: IconGlobe, act: { t: 'go', href: '/app/sites' } },
      { id: 'nav-i', group: 'Go to', label: 'Issues', hint: 'open', icon: IconFracture, act: { t: 'go', href: '/app/issues' } },
      { id: 'nav-c', group: 'Go to', label: 'Scans', icon: IconScan, act: { t: 'go', href: '/app/scans' } },
      { id: 'nav-set', group: 'Go to', label: 'Settings', icon: IconSettings, keywords: 'profile password organization branding', act: { t: 'go', href: '/app/settings' } },
      { id: 'nav-mem', group: 'Go to', label: 'Members', icon: IconSettings, keywords: 'invite team people', act: { t: 'go', href: '/app/settings/members' } },
      { id: 'nav-plan', group: 'Go to', label: 'Plan and usage', icon: IconSettings, keywords: 'billing limits upgrade', act: { t: 'go', href: '/app/settings/plan' } },
    ];
    if (canManage) out.push({ id: 'add-site', group: 'Actions', label: 'Add a site', icon: IconPlus, keywords: 'new website', act: { t: 'go', href: '/app/sites/new' } });
    out.push({ id: 'theme', group: 'Actions', label: 'Switch theme', hint: 'light / dark', icon: IconMoon, keywords: 'dark light mode', act: { t: 'theme' } });
    for (const o of data.orgs) {
      if (o.id === data.org.id) continue;
      out.push({ id: `org-${o.id}`, group: 'Actions', label: `Switch to ${o.name}`, hint: o.planName, icon: IconArrowRight, keywords: 'organization workspace', act: { t: 'org', orgId: o.id } });
    }
    out.push({ id: 'signout', group: 'Actions', label: 'Sign out', icon: IconArrowRight, keywords: 'log out', act: { t: 'signout' } });
    for (const s of sites) {
      out.push({ id: `site-${s.id}`, group: 'Sites', label: s.name, hint: s.hostname, hintMono: true, keywords: s.clientName ?? '', icon: IconGlobe, act: { t: 'go', href: `/app/sites/${s.id}` } });
      if (canScan) out.push({ id: `scan-${s.id}`, group: 'Sites', label: s.running ? `Scan running: ${s.name}` : `Scan ${s.name}`, hint: s.hostname, hintMono: true, keywords: 'start run scan', icon: IconScan, act: { t: 'scan', siteId: s.id, name: s.name } });
    }
    for (const i of issues) out.push({ id: `issue-${i.id}`, group: 'Issues', label: i.title, hint: i.siteName, severity: i.severity, act: { t: 'go', href: `/app/issues/${i.id}` } });
    return out;
  }, [data, sites, issues, canScan, canManage]);

  const runItem = async (it: Item | undefined) => {
    if (!it) return;
    const a = it.act;
    if (a.t === 'go') { go(a.href); return; }
    if (a.t === 'theme') { setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); close(); return; }
    if (a.t === 'org') { const fd = new FormData(); fd.set('orgId', a.orgId); close(); startTransition(() => { void switchOrgAction(fd); }); return; }
    if (a.t === 'signout') { close(); startTransition(() => { void signOutAction(); }); return; }
    setStatus(`Starting a scan of ${a.name}…`);
    const res = await startScanFor(a.siteId);
    if (res && res.ok && res.data) go(`/app/scans/${res.data.scanId}`);
    else setStatus(res && !res.ok ? res.error : 'The scan could not be started.');
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.filter((i) => i.group !== 'Issues' && !i.id.startsWith('scan-')).slice(0, 14).concat(items.filter((i) => i.group === 'Issues').slice(0, 5));
    const words = q.split(/\s+/);
    return items
      .map((i) => {
        const hay = `${i.label} ${i.hint ?? ''} ${i.keywords ?? ''} ${i.group}`.toLowerCase();
        if (!words.every((w) => hay.includes(w))) return null;
        const l = i.label.toLowerCase();
        return { i, score: (l.startsWith(q) ? 0 : l.includes(q) ? 1 : 2) + (i.group === 'Issues' ? 0.5 : 0) };
      })
      .filter((x): x is { i: Item; score: number } => !!x)
      .sort((a, b) => a.score - b.score)
      .slice(0, 40)
      .map((x) => x.i);
  }, [items, query]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); void runItem(results[active]); }
  };

  return (
    <dialog ref={ref} className="app-dialog app-palette" aria-label="Search and commands" onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div className="flex items-center gap-2.5 border-b border-line px-4">
        <IconSearch size={16} className="text-ink-3" />
        <input
          ref={input} value={query} onChange={(e) => { setQuery(e.target.value); setMode('search'); setActive(0); }} onKeyDown={onInputKey}
          placeholder="Search sites, issues and commands" aria-label="Search sites, issues and commands"
          role="combobox" aria-expanded="true" aria-controls={`${uid}-list`} aria-autocomplete="list"
          aria-activedescendant={results[active] ? `${uid}-${results[active].id}` : undefined}
          className="h-13 min-w-0 flex-1 bg-transparent text-md text-ink outline-none placeholder:text-ink-3"
        />
        <button type="button" onClick={close} className="mono rounded-xs border border-line-strong border-b-2 px-1.5 text-[10px] leading-5 text-ink-3 hover:text-ink">Esc</button>
      </div>
      {mode === 'help' ? (
        <div className="max-h-[60vh] overflow-auto p-4">
          <p className="mb-3 text-sm font-[600] text-ink">Keyboard shortcuts</p>
          <dl className="divide-y divide-line text-sm">
            {SHORTCUTS.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 py-2"><dt className="text-ink-2">{v}</dt><dd className="mono text-xs text-ink">{k}</dd></div>
            ))}
          </dl>
        </div>
      ) : (
        <div ref={listRef} id={`${uid}-list`} role="listbox" aria-label="Results" className="max-h-[min(60vh,480px)] overflow-auto p-1.5">
          {results.length === 0 && <p className="px-3 py-8 text-center text-sm text-ink-3">Nothing matches “{query}”.</p>}
          {results.map((it, idx) => {
            const header = idx === 0 || results[idx - 1].group !== it.group ? it.group : null;
            const Icon = it.icon;
            return (
              <div key={it.id} role="presentation">
                {header && <div role="presentation" className="px-2.5 pt-2.5 pb-1 text-2xs font-[560] text-ink-3">{header}</div>}
                <div
                  id={`${uid}-${it.id}`} role="option" aria-selected={idx === active} data-index={idx}
                  onMouseMove={() => setActive(idx)} onClick={() => void runItem(it)}
                  className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 text-sm lg:min-h-9', idx === active ? 'bg-accent-soft text-ink' : 'text-ink-2')}
                >
                  {it.severity ? <IconSeverity severity={it.severity} size={14} className={cn('shrink-0', SEV_TEXT[it.severity])} /> : Icon ? <Icon size={15} className="shrink-0 text-ink-3" /> : null}
                  <span className="min-w-0 flex-1 truncate">{it.label}</span>
                  {it.hint && <span className={cn('max-w-[40%] shrink-0 truncate text-ink-3', it.hintMono ? 'mono text-2xs' : 'text-xs')}>{it.hint}</span>}
                  {it.id === 'theme' && <IconSun size={14} className="hidden text-ink-3 [[data-theme=dark]_&]:block" />}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2 text-2xs text-ink-3">
        <span aria-live="polite">{status ?? 'Enter to choose, arrow keys to move'}</span>
        <button type="button" className="hover:text-ink" onClick={() => setMode(mode === 'help' ? 'search' : 'help')}>{mode === 'help' ? 'Back to search' : 'Shortcuts ?'}</button>
      </div>
    </dialog>
  );
}
