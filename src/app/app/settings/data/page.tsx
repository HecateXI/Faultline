import type { Metadata } from 'next';
import { DangerForm } from '@/components/app/settings/forms';
import { SettingsSection } from '@/components/app/settings/block';
import { IconExport } from '@/components/icons';
import { buttonClass } from '@/components/ui/button';
import { BRAND } from '@/lib/brand';
import { hasRole, requireOrg } from '@/server/auth';
import { deleteAccountAction, deleteOrgAction } from '../actions';

export const metadata: Metadata = { title: 'Data and privacy' };

export default async function DataPage() {
  const s = await requireOrg('viewer');
  const isOwner = hasRole(s.org.role, 'owner');
  const soleOrgs = s.orgs.filter((o) => o.role === 'owner');
  return (
    <>
      <SettingsSection id="exp-h" title="Export" note="Everything stored for this organization as one JSON file: sites, scans, pages, checks, findings, issues, members, audit log. Screenshots are listed by reference.">
        {isOwner ? (
          <a href="/api/app/export" download className={buttonClass('secondary', 'md', 'max-lg:h-11')}><IconExport size={14} />Download export (JSON)</a>
        ) : <p className="text-sm text-ink-3">Only an owner can export the organization&apos;s data.</p>}
      </SettingsSection>

      {isOwner && (
        <SettingsSection id="delorg-h" title="Delete the organization" tone="danger"
          note="Permanent. Every site, scan, report, screenshot, issue, share link and membership of this organization is deleted. Share links stop working at once. This cannot be undone.">
          <DangerForm action={deleteOrgAction} phrase={s.org.name} exact prompt={`Type the organization's name (${s.org.name}) to confirm`} button="Delete organization" />
        </SettingsSection>
      )}

      <SettingsSection id="delacc-h" title="Delete your account" tone="danger"
        note={<>Removes your sign-in and your memberships. Organizations where you are the only member are deleted with it{soleOrgs.length ? ` (you own ${soleOrgs.length})` : ''}. If you are the only owner of an organization that has other members, make someone else an owner first.</>}>
        <DangerForm action={deleteAccountAction} phrase="delete my account" prompt="Type “delete my account” to confirm" button="Delete my account" password>
          <p className="text-sm text-ink-2">Signed in as <span className="font-[560] text-ink">{s.user.email}</span>. {BRAND.name} keeps no copy after deletion, except the anonymous record that a deletion happened.</p>
        </DangerForm>
      </SettingsSection>
    </>
  );
}
