import type { Metadata } from 'next';
import { InviteForm, RemoveMemberButton, RevokeInviteButton, RoleSelect } from '@/components/app/settings/forms';
import { SettingsSection } from '@/components/app/settings/block';
import { formatDate, initials, ROLE_HINT, ROLE_LABEL } from '@/components/app/format';
import { Badge } from '@/components/ui/badge';
import { PLANS } from '@/lib/plans';
import { hasRole, requireOrg } from '@/server/auth';
import { getOrgSettings } from '@/server/queries/org';
import { changeRoleAction, createInviteAction, removeMemberAction, revokeInviteAction } from '../actions';

export const metadata: Metadata = { title: 'Members' };

export default async function MembersPage() {
  const s = await requireOrg('viewer');
  const o = await getOrgSettings({ orgId: s.org.id, userId: s.user.id });
  if (!o) return null;
  const plan = PLANS[o.org.plan];
  const isOwner = hasRole(s.org.role, 'owner');
  const used = o.usage.seatsUsed + o.usage.pendingInvites;
  const full = used >= plan.seats;
  return (
    <>
      <SettingsSection id="mem-h" title="Members" note={`${o.usage.seatsUsed} of ${plan.seats} ${plan.seats === 1 ? 'seat' : 'seats'} in use on the ${plan.name} plan${o.usage.pendingInvites ? `, plus ${o.usage.pendingInvites} pending ${o.usage.pendingInvites === 1 ? 'invitation' : 'invitations'}` : ''}.`}>
        <ul className="divide-y divide-line border-y border-line">
          {o.members.map((m) => {
            const me = m.userId === s.user.id;
            return (
              <li key={m.userId} className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 py-3 sm:grid-cols-[2rem_minmax(0,1fr)_auto_auto]">
                <span className="flex size-8 items-center justify-center rounded-full border border-line-strong bg-surface text-2xs font-[650] text-ink-2" aria-hidden="true">{initials(m.name)}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-[600] text-ink">{m.name}{me && <span className="font-normal text-ink-3"> (you)</span>}</span>
                  <span className="block truncate text-xs text-ink-3">{m.email} · joined {formatDate(m.joinedAt)}</span>
                </span>
                <span className="col-start-2 sm:col-start-auto" title={ROLE_HINT[m.role]}>
                  {isOwner ? <RoleSelect action={changeRoleAction} memberId={m.userId} role={m.role} name={m.name} /> : <Badge tone={m.role === 'owner' ? 'accent' : 'neutral'}>{ROLE_LABEL[m.role]}</Badge>}
                </span>
                <span className="col-start-2 sm:col-start-auto">
                  {me ? <RemoveMemberButton action={removeMemberAction} memberId={m.userId} label="Leave" confirmText={`Leave ${o.org.name}?`} />
                    : isOwner ? <RemoveMemberButton action={removeMemberAction} memberId={m.userId} label="Remove" confirmText={`Remove ${m.name}?`} /> : null}
                </span>
              </li>
            );
          })}
        </ul>
        <dl className="mt-5 grid gap-x-8 gap-y-2 text-xs sm:grid-cols-2">
          {(['owner', 'admin', 'member', 'viewer'] as const).map((r) => (
            <div key={r}><dt className="inline font-[600] text-ink-2">{ROLE_LABEL[r]}: </dt><dd className="inline text-ink-3">{ROLE_HINT[r]}</dd></div>
          ))}
        </dl>
      </SettingsSection>

      <SettingsSection id="inv-h" title="Invite people" note="Invitations are links you send yourself; nothing is emailed. Each link works once and expires after 7 days.">
        {isOwner ? (
          <>
            <InviteForm action={createInviteAction} disabled={full}
              seatsNote={full ? `All ${plan.seats} seats of the ${plan.name} plan are in use (pending invitations hold a seat). Remove someone, revoke an invitation or change plan.` : `${plan.seats - used} ${plan.seats - used === 1 ? 'seat' : 'seats'} left.`} />
            {o.invitations.length > 0 && (
              <div className="mt-8">
                <h3 className="text-xs font-[600] text-ink-2">Pending invitations</h3>
                <ul className="mt-2 divide-y divide-line border-y border-line">
                  {o.invitations.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                      <span className="min-w-0 text-sm">
                        <span className="text-ink">{i.note || 'Invitation link'}</span>
                        <span className="block text-xs text-ink-3">{ROLE_LABEL[i.role]} · created {formatDate(i.createdAt)}{i.createdByName ? ` by ${i.createdByName}` : ''} · expires {formatDate(i.expiresAt)}</span>
                      </span>
                      <RevokeInviteButton action={revokeInviteAction} invitationId={i.id} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : <p className="text-sm text-ink-3">Only an owner can invite people or change roles.</p>}
      </SettingsSection>
    </>
  );
}
