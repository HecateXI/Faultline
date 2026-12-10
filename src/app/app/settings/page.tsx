import type { Metadata } from 'next';
import { PasswordForm, ProfileForm } from '@/components/app/settings/forms';
import { SettingsSection } from '@/components/app/settings/block';
import { ThemeToggle } from '@/components/theme';
import { requireOrg } from '@/server/auth';
import { otherSessionCount } from '@/server/queries/account';
import { changePasswordAction, updateProfileAction } from './actions';

export const metadata: Metadata = { title: 'Profile' };

export default async function ProfileSettingsPage() {
  const s = await requireOrg('viewer');
  const others = await otherSessionCount(s.user.id, s.sessionId);
  return (
    <>
      <SettingsSection id="profile-h" title="Profile" note="Your name is shown to the people in your organizations, for example next to scans you start.">
        <ProfileForm action={updateProfileAction} name={s.user.name} email={s.user.email} />
      </SettingsSection>
      <SettingsSection id="pw-h" title="Password" note="Forgot it? Password reset by email is not available yet: write to us through the contact page and we reset it by hand.">
        <PasswordForm action={changePasswordAction} others={others} />
      </SettingsSection>
      <SettingsSection id="theme-h" title="Appearance" note="Follows your device until you choose. Shortcut: open the command palette and type “theme”.">
        <div className="flex items-center gap-3 text-sm text-ink-2"><ThemeToggle /><span>Light or dark theme</span></div>
      </SettingsSection>
    </>
  );
}
