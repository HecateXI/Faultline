/**
 * Minimal 5-field cron (minute hour day-of-month month day-of-week) evaluated in an IANA time zone.
 * Supports '*', numbers, ranges 'a-b', steps '*\/n' and 'a-b/n', and comma lists. Day-of-week 0 and 7 are Sunday.
 * Standard semantics: when both day-of-month and day-of-week are restricted, either may match.
 */

export interface CronSpec {
  minute: ReadonlySet<number>; hour: ReadonlySet<number>; dom: ReadonlySet<number>; month: ReadonlySet<number>; dow: ReadonlySet<number>;
  domRestricted: boolean; dowRestricted: boolean; source: string;
}

function field(text: string, min: number, max: number, name: string): Set<number> {
  const out = new Set<number>();
  for (const part of text.split(',')) {
    const m = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(part.trim());
    if (!m) throw new Error(`cron: invalid ${name} field "${text}"`);
    const step = m[2] ? Number(m[2]) : 1;
    if (step < 1) throw new Error(`cron: invalid step in ${name} field "${text}"`);
    let lo = min, hi = max;
    if (m[1] !== '*') {
      const [a, b] = m[1].split('-').map(Number);
      lo = a; hi = b ?? (m[2] ? max : a);
    }
    if (lo < min || hi > max || lo > hi) throw new Error(`cron: ${name} out of range in "${text}"`);
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return out;
}

export function parseCron(expr: string): CronSpec {
  const f = expr.trim().split(/\s+/);
  if (f.length !== 5) throw new Error(`cron: expected 5 fields, got "${expr}"`);
  const dow = field(f[4], 0, 7, 'day-of-week');
  if (dow.has(7)) { dow.delete(7); dow.add(0); }
  return {
    minute: field(f[0], 0, 59, 'minute'), hour: field(f[1], 0, 23, 'hour'), dom: field(f[2], 1, 31, 'day-of-month'),
    month: field(f[3], 1, 12, 'month'), dow, domRestricted: f[2] !== '*', dowRestricted: f[4] !== '*', source: expr.trim(),
  };
}

const fmt = new Map<string, Intl.DateTimeFormat>();
export interface LocalParts { year: number; month: number; day: number; hour: number; minute: number; weekday: number /* 0 = Sunday */ }
export function localParts(d: Date, tz: string): LocalParts {
  let f = fmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'short', hourCycle: 'h23' });
    fmt.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year), month: Number(p.month), day: Number(p.day), hour: Number(p.hour) % 24, minute: Number(p.minute),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday),
  };
}
export const localLabel = (p: LocalParts): string =>
  `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}T${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;

export function cronMatches(spec: CronSpec, d: Date, tz: string): boolean {
  const p = localParts(d, tz);
  if (!spec.minute.has(p.minute) || !spec.hour.has(p.hour) || !spec.month.has(p.month)) return false;
  const domOk = spec.dom.has(p.day), dowOk = spec.dow.has(p.weekday);
  if (spec.domRestricted && spec.dowRestricted) return domOk || dowOk;
  return domOk && dowOk;
}

/**
 * The most recent minute in (now - lookback, now] that matches, with its local label (used as the idempotency key,
 * so a local time that occurs twice on a DST change is still enqueued once). Null when none.
 */
export function latestSlot(spec: CronSpec, now: Date, tz: string, lookbackMinutes = 10): { at: Date; local: string } | null {
  const start = Math.floor(now.getTime() / 60_000) * 60_000;
  for (let i = 0; i < lookbackMinutes; i++) {
    const d = new Date(start - i * 60_000);
    if (cronMatches(spec, d, tz)) return { at: d, local: localLabel(localParts(d, tz)) };
  }
  return null;
}
