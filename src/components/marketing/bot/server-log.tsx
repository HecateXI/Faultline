'use client';

import { useRef, useState, type CSSProperties } from 'react';
import { useInView } from '@/components/ui/motion';
import s from './bot.module.css';

/**
 * What one small scan looks like in a web server's access log, for a fictional site. Illustrative: real scans
 * visit more or fewer addresses, but in this order (robots.txt first) and with this identification. Switch the
 * robots.txt to see the scan stop after the first request.
 */
type Mode = 'allow' | 'deny';
interface Row { t: string; m: string; path: string; st: number }

const ALLOW: Row[] = [
  { t: '10:42:07.112', m: 'GET', path: '/robots.txt', st: 200 },
  { t: '10:42:07.583', m: 'GET', path: '/', st: 200 },
  { t: '10:42:08.006', m: 'GET', path: '/assets/site.css', st: 200 },
  { t: '10:42:08.441', m: 'GET', path: '/images/team.jpg', st: 200 },
  { t: '10:42:09.870', m: 'GET', path: '/treatments', st: 200 },
  { t: '10:42:11.214', m: 'GET', path: '/contact', st: 200 },
  { t: '10:42:12.630', m: 'HEAD', path: '/files/price-list-2023.pdf', st: 404 },
  { t: '10:42:13.052', m: 'HEAD', path: '/about', st: 200 },
];

export function ServerLog({ userAgent }: { userAgent: string }) {
  const [mode, setMode] = useState<Mode>('allow');
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, threshold: 0.2 });
  const rows = mode === 'allow' ? ALLOW : ALLOW.slice(0, 1);
  return (
    <div ref={ref} className={s.log}>
      <div className={s.logHead}>
        <span className="text-xs text-ink-3">access.log · example-clinic.example · illustrative</span>
        <div className={s.switch} role="group" aria-label="robots.txt of the example site" data-needs-js>
          <button type="button" aria-pressed={mode === 'allow'} onClick={() => setMode('allow')}>no rules for it</button>
          <button type="button" aria-pressed={mode === 'deny'} onClick={() => setMode('deny')}>Disallow: /</button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{mode === 'deny' ? 'With Disallow: / the scan reads robots.txt and stops.' : 'With no rules for the bot, the scan reads robots.txt, then a few pages, files and links.'}</p>
      <div className={s.body} tabIndex={0} role="region" aria-label="Example log lines">
        {(
          <div key={`${mode}-${seen ? 1 : 0}`}>
            {rows.map((r, i) => (
              <div key={r.t} className={s.line} data-kind={r.path === '/robots.txt' ? 'robots' : undefined} style={{ '--i': i } as CSSProperties}>
                <span>{r.t}</span><span>{r.m}</span><span>{r.path}</span><span className={s.status} data-bad={r.st >= 400 ? '' : undefined}>{r.st}</span>
              </div>
            ))}
            {mode === 'deny' && (
              <div className={s.line} data-kind="stop" style={{ '--i': 1 } as CSSProperties}>
                <span>10:42:07.120</span>
                <span>robots.txt asks this bot to stay out. Nothing else is requested; the report says the site was not scanned.</span>
              </div>
            )}
            <p className={s.ua} style={{ '--i': rows.length + 1 } as CSSProperties}>User-Agent on every line: …{userAgent}</p>
          </div>
        )}
      </div>
    </div>
  );
}
