import type { ReactNode } from 'react';
import { PathSubNav } from '@/components/app/path-subnav';
import { PageTitle } from '@/components/app/section';
import { requireOrg } from '@/server/auth';

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const s = await requireOrg('viewer');
  return (
    <>
      <PageTitle crumbs={[{ label: 'Settings' }]} title="Settings" sub={<>Signed in as {s.user.email} · {s.org.name}, {s.org.role}</>} className="mb-6" />
      <PathSubNav label="Settings sections" items={[
        { href: '/app/settings', label: 'Profile', exact: true },
        { href: '/app/settings/organization', label: 'Organization' },
        { href: '/app/settings/members', label: 'Members' },
        { href: '/app/settings/plan', label: 'Plan and usage' },
        { href: '/app/settings/data', label: 'Data and privacy' },
      ]} />
      {children}
    </>
  );
}
