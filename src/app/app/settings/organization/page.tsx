import Link from 'next/link';
import type { Metadata } from 'next';
import { BrandingForm, LogoForm, OrgNameForm } from '@/components/app/settings/forms';
import { SettingsSection } from '@/components/app/settings/block';
import { formatDate } from '@/components/app/format';
import { Badge } from '@/components/ui/badge';
import { PLANS } from '@/lib/plans';
import { hasRole, requireOrg } from '@/server/auth';
import { getOrgSettings } from '@/server/queries/org';
import { renameOrgAction, updateBrandingAction, uploadLogoAction } from '../actions';

export const metadata: Metadata = { title: 'Organization' };

export default async function OrgSettingsPage() {
  const s = await requireOrg('viewer');
  const o = await getOrgSettings({ orgId: s.org.id, userId: s.user.id });
  if (!o) return null;
  const plan = PLANS[o.org.plan];
  const canManage = hasRole(s.org.role, 'admin');
  const b = o.org.branding;
  return (
    <>
      <SettingsSection id="org-h" title="Organization" note={<>Created {formatDate(o.org.createdAt)} · {o.org.kind === 'agency' ? 'client websites (agency)' : 'own business'}{o.org.isDemo ? ' · demo data' : ''}</>}>
        <OrgNameForm action={renameOrgAction} name={o.org.name} disabled={!canManage} />
      </SettingsSection>
      <SettingsSection id="brand-h" title="White-label reports" note={plan.whiteLabelReports ? 'Shared reports show your name, colour, footer and logo instead of ours.' : undefined}>
        {!plan.whiteLabelReports ? (
          <div className="max-w-xl text-sm text-ink-2">
            <p><Badge tone="outline">{PLANS.studio.name} and {PLANS.agency.name}</Badge></p>
            <p className="mt-2">Send clients reports under your own name, colour, footer and logo. Included in the {PLANS.studio.name} (€{PLANS.studio.priceEur}/month) and {PLANS.agency.name} (€{PLANS.agency.priceEur}/month) plans. <Link href="/app/settings/plan" className="link">Compare plans</Link></p>
          </div>
        ) : !canManage ? (
          <dl className="max-w-md divide-y divide-line border-y border-line text-sm">
            <div className="flex justify-between gap-4 py-2.5"><dt className="text-ink-3">Name in reports</dt><dd className="text-ink">{b.displayName || o.org.name}</dd></div>
            <div className="flex justify-between gap-4 py-2.5"><dt className="text-ink-3">Accent colour</dt><dd className="mono text-ink">{b.accentColor || 'default'}</dd></div>
            <div className="flex justify-between gap-4 py-2.5"><dt className="text-ink-3">Footer</dt><dd className="text-right text-ink">{b.reportFooter || '—'}</dd></div>
            <p className="py-2.5 text-xs text-ink-3">Only admins and owners can change branding.</p>
          </dl>
        ) : (
          <div className="space-y-10">
            <BrandingForm action={updateBrandingAction} displayName={b.displayName ?? ''} accentColor={b.accentColor ?? ''} reportFooter={b.reportFooter ?? ''} orgName={o.org.name} />
            <div className="border-t border-line pt-6">
              <LogoForm action={uploadLogoAction} hasLogo={!!b.logoKey} version={b.logoKey ?? ''} />
            </div>
          </div>
        )}
      </SettingsSection>
    </>
  );
}
