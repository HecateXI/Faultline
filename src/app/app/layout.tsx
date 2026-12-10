import Link from 'next/link';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { LogoMark, Logo } from '@/components/brand/logo';
import { BottomNav, OrgSwitcher, SearchButton, SideNav, UserMenu, type ShellData } from '@/components/app/shell/nav';
import { CommandPalette } from '@/components/app/shell/palette';
import { BRAND } from '@/lib/brand';
import { PLANS } from '@/lib/plans';
import { hasRole, requireOrg } from '@/server/auth';
import { getPaletteData } from '@/server/queries/account';
import { isDemoOrg } from '@/server/queries/common';
import '@/components/app/app.css';
import '@/components/report/report.css';

export const metadata: Metadata = { title: { default: 'Workspace', template: `%s · ${BRAND.name}` }, robots: { index: false, follow: false } };

/**
 * Signed-in shell. Desktop: a quiet rail (organization, navigation, search, account). Phones: a top bar with the
 * organization and search, and a tab bar at the bottom. Every page below starts with requireOrg as well.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const s = await requireOrg('viewer');
  const ctx = { orgId: s.org.id, userId: s.user.id };
  const [palette, demo] = await Promise.all([getPaletteData(ctx), isDemoOrg(ctx)]);
  const data: ShellData = {
    user: { name: s.user.name, email: s.user.email },
    org: { id: s.org.id, name: s.org.name, planName: PLANS[s.org.plan].name, role: s.org.role, kind: s.org.kind },
    orgs: s.orgs.map((o) => ({ id: o.id, name: o.name, planName: PLANS[o.plan].name, role: o.role })),
    counts: palette.counts,
    isDemo: demo,
  };
  return (
    <div className="app-shell min-h-dvh lg:grid lg:grid-cols-[236px_minmax(0,1fr)]">
      <aside className="app-rail sticky top-0 hidden h-dvh flex-col border-r border-line lg:flex" aria-label="Workspace">
        <div className="flex h-14 items-center px-5">
          <Link href="/app" className="group -mx-1.5 inline-flex min-h-9 items-center rounded-sm px-1.5" aria-label={`${BRAND.name}, overview`}><Logo size={20} /></Link>
        </div>
        <div className="px-3 pb-3"><OrgSwitcher data={data} /></div>
        <div className="px-3 pb-4"><SearchButton /></div>
        <SideNav data={data} />
        <div className="mt-auto border-t border-line p-3"><UserMenu data={data} /></div>
      </aside>

      <div className="min-w-0">
        <header className="app-topbar sticky top-0 z-30 flex h-14 items-center gap-1 px-2 lg:hidden">
          <Link href="/app" className="group inline-flex size-11 shrink-0 items-center justify-center rounded-md" aria-label={`${BRAND.name}, overview`}><LogoMark size={22} /></Link>
          <div className="min-w-0 flex-1"><OrgSwitcher data={data} compact /></div>
          <SearchButton compact />
          <UserMenu data={data} side="bottom" align="end" compact />
        </header>
        {demo && (
          <div className="border-b border-line bg-medium-soft px-5 py-2 text-xs text-medium-ink lg:px-10">
            Demo workspace: the sites here are test fixtures, not real businesses.
          </div>
        )}
        <main id="main" tabIndex={-1} className="px-4 pt-6 pb-32 outline-none sm:px-6 md:px-8 lg:px-10 lg:pt-8 lg:pb-16">
          <div className="mx-auto max-w-content">{children}</div>
        </main>
      </div>
      <BottomNav data={data} />
      <CommandPalette data={data} sites={palette.sites} issues={palette.issues} canScan={hasRole(s.org.role, 'member')} canManage={hasRole(s.org.role, 'admin')} />
    </div>
  );
}
