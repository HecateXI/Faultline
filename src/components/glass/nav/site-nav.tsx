'use client';
/**
 * The marketing site's floating glass navigation, wired to the marketing site map (read-only import of
 * src/components/marketing/site.ts). Drop-in replacement for <SiteHeader/> in src/app/(marketing)/layout.tsx:
 *   import { GlassSiteNav } from '@/components/glass/nav';   ...   <GlassSiteNav />
 * Pass reserve={false} on pages whose hero should run underneath the floating capsule.
 */
import { Logo } from '@/components/brand/logo';
import { NAV_PRIMARY, NAV_SECONDARY, SCAN_HREF, SIGN_IN_HREF } from '@/components/marketing/site';
import { BRAND } from '@/lib/brand';
import { GlassNav } from './glass-nav';

export function GlassSiteNav({ reserve = true }: { reserve?: boolean }) {
  return (
    <GlassNav
      links={NAV_PRIMARY}
      secondary={NAV_SECONDARY}
      brand={<Logo size={22} />}
      brandLabel={`${BRAND.name}, home`}
      signIn={{ href: SIGN_IN_HREF, label: 'Sign in' }}
      cta={{ href: SCAN_HREF, label: 'Scan your site' }}
      sheetNote="Free, read-only scan. It never submits forms, logs in or buys."
      reserve={reserve}
    />
  );
}
