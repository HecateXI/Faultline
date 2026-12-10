import { normalizeTargetUrl } from '@/engine/safety/url';
import s from './security.module.css';

/**
 * Sample addresses run through the scanner's real address check (normalizeTargetUrl) when the page is built.
 * The verdicts are the code's; only the short explanations are written for people. Server component.
 */
const SAMPLES = [
  'https://example.com',
  'http://localhost:3000',
  'http://169.254.169.254/latest/meta-data',
  'http://10.0.0.5/',
  'http://intranet/',
  'https://printer.local',
  'https://example.com:22',
  'ftp://example.com',
  'https://www.example.org:8443',
];

function explain(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('linklocal')) return 'Link-local range, where cloud servers keep their secrets';
  if (m.includes('private')) return 'Private network range';
  if (m.includes('loopback') || m.includes('local host name') || m.includes('ipv6')) return 'This computer itself';
  if (m.includes('single-label')) return 'Not a public domain name';
  if (m.includes('.local') || m.includes('suffix')) return 'Name reserved for local networks';
  if (m.includes('port')) return 'Not a port websites use';
  if (m.includes('http and https')) return 'Only web addresses (http, https)';
  return 'Refused';
}

export function Gate() {
  const rows = SAMPLES.map((u) => {
    const r = normalizeTargetUrl(u);
    return { u, ok: r.ok, why: r.ok ? 'Public website: allowed' : explain(r.message) };
  });
  const refused = rows.filter((r) => !r.ok).length;
  return (
    <figure className={s.gate} aria-labelledby="gate-cap">
      <figcaption id="gate-cap" className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line-strong pb-3">
        <span className="text-sm font-[600] text-ink">{rows.length} addresses at the gate, {refused} refused</span>
        <span className="text-xs text-ink-3">Verdicts computed by the scanner’s own address check</span>
      </figcaption>
      <ul>
        {rows.map((r) => (
          <li key={r.u} className={s.row} data-ok={String(r.ok)}>
            <span className={s.addr}>{r.u}</span>
            <span className={s.track} aria-hidden="true"><span className={s.lineA} /><span className={s.lineB} /></span>
            <span className={s.verdict}>
              <span className={s.mark} aria-hidden="true" />
              <span className={r.ok ? 'text-ink' : 'text-ink-2'}><span className="sr-only">{r.ok ? 'Allowed: ' : 'Refused: '}</span>{r.why}</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
