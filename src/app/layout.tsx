import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { Stage } from '@/components/stage/stage';
import { themeScript } from '@/components/theme';
import { BRAND } from '@/lib/brand';
import './globals.css';

/*
 * Fonts: OFL files from npm @fontsource-variable, self-hosted through next/font/local so the display and
 * text faces are preloaded and get metric-adjusted fallbacks (less layout shift). Latin subset only.
 * Axes are declared so font-stretch works: Mona Sans 75-125 % (display, luminous light weights),
 * Instrument Sans 75-100 % (reading and UI), Martian Mono 75-112.5 % (diagnostics only, loaded on demand).
 */
const monaSans = localFont({
  src: '../../node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2',
  variable: '--font-mona', weight: '200 900', display: 'swap', adjustFontFallback: 'Arial',
  declarations: [{ prop: 'font-stretch', value: '75% 125%' }],
});
const instrumentSans = localFont({
  src: '../../node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wdth-normal.woff2',
  variable: '--font-instrument', weight: '400 700', display: 'swap', adjustFontFallback: 'Arial',
  declarations: [{ prop: 'font-stretch', value: '75% 100%' }],
});
const martianMono = localFont({
  src: '../../node_modules/@fontsource-variable/martian-mono/files/martian-mono-latin-wdth-normal.woff2',
  variable: '--font-martian', weight: '100 800', display: 'swap', preload: false, adjustFontFallback: false,
  declarations: [{ prop: 'font-stretch', value: '75% 112.5%' }],
});

const description = `${BRAND.name} visits your website the way a customer would, on a phone and on a desktop, shows evidence of what is broken or contradictory, and tells you what to fix first.`;

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? 'http://localhost:3000'),
  title: { default: `${BRAND.name}: ${BRAND.tagline}`, template: `%s · ${BRAND.name}` },
  description,
  applicationName: BRAND.name,
  openGraph: { type: 'website', siteName: BRAND.name, title: `${BRAND.name}: ${BRAND.tagline}`, description },
  twitter: { card: 'summary_large_image' },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  // Pearl and Nocturne page colours (browser chrome tint)
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f3f6f6' }, { media: '(prefers-color-scheme: dark)', color: '#05080b' }],
  colorScheme: 'light dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${monaSans.variable} ${instrumentSans.variable} ${martianMono.variable}`}>
      <head>
        {/* Theme before first paint (no flash). Static string, no user input. */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        {/* The Liquid Aurora stage: one fixed WebGL layer behind all content (poster first, engine on idle). */}
        <Stage />
        {/* One skip link for every route. Each layout must render <main id="main" tabIndex={-1}>. */}
        <a href="#main" className="skip-link">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
