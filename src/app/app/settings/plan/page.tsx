import Link from 'next/link';
import type { Metadata } from 'next';
import { UsageMeter } from '@/components/app/overview/parts';
import { SettingsSection } from '@/components/app/settings/block';
import { SCHEDULE_LABEL } from '@/components/app/format';
import { IconCheck } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { PLAN_ORDER, PLANNED_FEATURES, PLANS } from '@/lib/plans';
import { hasRole, requireOrg } from '@/server/auth';
import { getOrgSettings } from '@/server/queries/org';

export const metadata: Metadata = { title: 'Plan and usage' };

const yes = (v: boolean) => (v ? 'Included' : '—');

export default async function PlanPage() {
  const s = await requireOrg('viewer');
  const o = await getOrgSettings({ orgId: s.org.id, userId: s.user.id });
  if (!o) return null;
  const plan = PLANS[o.org.plan];
  const isOwner = hasRole(s.org.role, 'owner');
  const rows: Array<[string, (p: (typeof PLANS)[keyof typeof PLANS]) => string]> = [
    ['Price', (p) => (p.priceEur ? `€${p.priceEur} / month` : 'Free')],
    ['Monitored sites', (p) => String(p.maxSites)],
    ['Scans per month', (p) => String(p.scansPerMonth)],
    ['Pages per scan', (p) => `up to ${p.scan.maxPages}`],
    ['Automatic scans', (p) => p.schedules.filter((x) => x !== 'manual').map((x) => SCHEDULE_LABEL[x].toLowerCase()).join(', ') || 'manual only'],
    ['History kept', (p) => `${p.historyDays} days`],
    ['Seats', (p) => String(p.seats)],
    ['White-label reports', (p) => yes(p.whiteLabelReports)],
    ['PDF download', (p) => yes(p.pdfExport)],
  ];
  return (
    <>
      <SettingsSection id="cur-h" title="Current plan" note="Prices are introductory and exclude VAT.">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="title text-2xl text-ink">{plan.name}</p>
          <p className="text-sm text-ink-2">{plan.priceEur ? `€${plan.priceEur} per month` : 'Free'} · {plan.audience}</p>
        </div>
        <div className="mt-5 max-w-xl border-t border-line">
          <UsageMeter label="Scans this month" used={o.usage.scansThisMonth} limit={plan.scansPerMonth} hint="Resets on the first day of each month. Failed and canceled scans do not count." />
          <UsageMeter label="Monitored sites" used={o.usage.activeSites} limit={plan.maxSites} hint={o.usage.archivedSites ? `${o.usage.archivedSites} archived, not counted.` : undefined} />
          <UsageMeter label="Seats" used={o.usage.seatsUsed + o.usage.pendingInvites} limit={plan.seats} hint={o.usage.pendingInvites ? 'Pending invitations hold a seat.' : undefined} />
          {plan.prospectScansPerMonth > 0 && <UsageMeter label="Prospect scans this month" used={o.usage.prospectScansThisMonth} limit={plan.prospectScansPerMonth} />}
        </div>
      </SettingsSection>

      <SettingsSection id="cmp-h" title="Change plan" note={<>Online checkout is not available yet. During early access we activate paid plans by hand: send a request and we reply within one working day. Nothing is charged automatically.</>}>
        <div className="relative overflow-x-auto">
          <table className="tbl app-table min-w-[44rem]">
            <caption className="sr-only">Plans compared</caption>
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Feature</span></th>
                {PLAN_ORDER.map((id) => <th key={id} scope="col" className={cn(id === o.org.plan && 'text-ink')}>{PLANS[id].name}{id === o.org.plan && <Badge tone="accent" className="ml-1.5">Current</Badge>}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, f]) => (
                <tr key={label}>
                  <th scope="row" className="text-left text-xs font-[560] text-ink-3">{label}</th>
                  {PLAN_ORDER.map((id) => <td key={id} className={cn('tabular', id === o.org.plan ? 'bg-accent-soft/40 font-[560] text-ink' : 'text-ink-2')}>{f(PLANS[id])}</td>)}
                </tr>
              ))}
              <tr>
                <th scope="row"><span className="sr-only">Request</span></th>
                {PLAN_ORDER.map((id) => (
                  <td key={id}>
                    {id === o.org.plan ? <span className="inline-flex items-center gap-1 text-xs text-ink-3"><IconCheck size={12} />Your plan</span>
                      : id === 'free' ? null
                      : isOwner ? <Link href={`/contact?kind=demo&plan=${id}`} className={buttonClass('secondary', 'sm', 'max-lg:h-11')}>Request {PLANS[id].name}</Link>
                      : null}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        {!isOwner && <p className="mt-3 text-xs text-ink-3">Only an owner can request a plan change.</p>}
        <div className="mt-8">
          <h3 className="text-xs font-[600] text-ink-2">Planned, not available yet</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-2">
            {PLANNED_FEATURES.map((f) => <li key={f} className="flex items-start gap-2"><Badge tone="untested">Planned</Badge><span>{f}</span></li>)}
          </ul>
        </div>
      </SettingsSection>
    </>
  );
}
