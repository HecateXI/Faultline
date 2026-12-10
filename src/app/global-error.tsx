'use client';

import { themeScript } from '@/components/theme';
import { BRAND } from '@/lib/brand';

/*
 * Last-resort boundary: it replaces the root layout, so globals.css, the fonts and the theme attribute are
 * all missing. Everything it needs is inline: the stored theme via the same script as the root layout,
 * the palette as a few custom properties, system fonts. The surface mends on hover or while retrying.
 * Static strings only; the error message is never rendered (only the server digest, as text).
 */
const CSS = `
:root{--bg:#f2efe9;--surface:#faf8f4;--s3:#e0dbd1;--line:#beb7aa;--text:#131416;--text2:#44464b;--focus:#00687a}
[data-theme=dark]{--bg:#0e0f11;--surface:#141518;--s3:#232529;--line:#3a3d44;--text:#edeae3;--text2:#aaa7a0;--focus:#2ee6f3}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;background:var(--bg);color:var(--text);font:16px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.w{max-width:1100px;margin:0 auto;padding:clamp(24px,5vw,64px) clamp(20px,4vw,48px);display:grid;gap:40px}
@media(min-width:900px){.w{grid-template-columns:5fr 7fr;align-items:center;min-height:100dvh}}
.k{font-size:14px;font-weight:600;color:var(--text2);margin:0}
h1{font-size:clamp(40px,6vw,64px);line-height:1;letter-spacing:-.035em;font-weight:760;margin:12px 0 0;text-wrap:balance}
p.l{font-size:19px;color:var(--text2);max-width:34rem;margin:20px 0 0}
.a{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;margin-top:28px}
button,a.b{min-height:48px;padding:0 20px;border-radius:4px;font:inherit;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;text-decoration:none}
button{background:var(--text);color:var(--bg);border:1px solid var(--text)}
a.b{color:var(--text);border:1px solid var(--line)}
button:focus-visible,a.b:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
code{font:13px ui-monospace,Menlo,monospace;color:var(--text2)}
.s{position:relative;aspect-ratio:16/10;background:var(--s3);border-radius:4px}
.s>div{position:absolute;inset:0;background:var(--surface);border:1px solid var(--line);border-radius:4px;display:grid;place-items:center;font-weight:800;font-size:clamp(72px,16vw,180px);letter-spacing:-.05em;transition:transform .42s cubic-bezier(.5,0,.75,0)}
.s>div:nth-child(1){clip-path:polygon(0 0,36% 0,33% 40%,39% 58%,41% 100%,0 100%);transform:translate(-8px,4px) rotate(-.9deg)}
.s>div:nth-child(2){clip-path:polygon(36% 0,100% 0,100% 54%,58% 57%,39% 58%,33% 40%);transform:translate(6px,-8px) rotate(.5deg)}
.s>div:nth-child(3){clip-path:polygon(39% 58%,58% 57%,100% 54%,100% 100%,41% 100%);transform:translate(14px,18px) rotate(1.5deg)}
.w:has(button:hover,button:focus-visible,a:hover,a:focus-visible) .s>div,.s:hover>div,.s[data-m]>div{transform:none;transition:transform .9s cubic-bezier(.16,1,.3,1)}
@media(prefers-reduced-motion:reduce){.s>div{transition:none!important}}
`;

export default function GlobalError({ error, retry, reset }: { error: Error & { digest?: string }; retry?: () => void; reset?: () => void }) {
  const again = retry ?? reset ?? (() => window.location.reload());
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>{`Something failed · ${BRAND.name}`}</title>
        <meta name="robots" content="noindex" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        <main id="main" className="w">
          <div>
            <p className="k">{BRAND.name}</p>
            <h1>This page has a fault.</h1>
            <p className="l">The site failed before it could finish loading. Trying again usually works; if it keeps happening, write to us.</p>
            <div className="a">
              <button type="button" onClick={() => again()}>Try again</button>
              {/* A plain link on purpose: the root layout failed, so load a fresh document instead of navigating client-side. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a className="b" href="/">Home page</a>
              {error.digest ? <code>Reference: {error.digest}</code> : null}
            </div>
          </div>
          <div className="s" aria-hidden="true"><div>500</div><div>500</div><div>500</div></div>
        </main>
      </body>
    </html>
  );
}
