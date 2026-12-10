import type { OpeningHoursMention } from '../../types';
import { typesOf, walkJsonLd } from './jsonld';

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
type DayKey = (typeof DAY_KEYS)[number];

// EN, NL, FR, DE weekday names and common abbreviations (diacritics folded before matching).
const DAY_WORDS: Record<DayKey, string> = {
  mon: 'monday|mondays|mon|maandag|maandagen|ma|lundi|lun|montag|montags|mo',
  tue: 'tuesday|tuesdays|tues|tue|dinsdag|dinsdagen|di|mardi|mar|dienstag|dienstags',
  wed: 'wednesday|wednesdays|wed|woensdag|woensdagen|woe|wo|mercredi|mer|mittwoch|mittwochs|mi',
  thu: 'thursday|thursdays|thurs|thur|thu|donderdag|donderdagen|don|do|jeudi|jeu|donnerstag|donnerstags',
  fri: 'friday|fridays|fri|vrijdag|vrijdagen|vrij|vr|vendredi|ven|freitag|freitags|fr',
  sat: 'saturday|saturdays|sat|zaterdag|zaterdagen|zat|za|samedi|sam|samstag|samstags|sonnabend|sa',
  sun: 'sunday|sundays|sun|zondag|zondagen|zon|zo|dimanche|dim|sonntag|sonntags|so',
};
const ANY_DAY = Object.values(DAY_WORDS).join('|').split('|').sort((a, b) => b.length - a.length).join('|');
const DAY_RE = new RegExp(`(?<![a-z])(${ANY_DAY})\\.?(?![a-z])`, 'g');
const DAY_LOOKUP = new Map<string, DayKey>();
for (const k of DAY_KEYS) for (const word of DAY_WORDS[k].split('|')) if (!DAY_LOOKUP.has(word)) DAY_LOOKUP.set(word, k);
// "di" is Dutch Tuesday (German Dienstag too); "do" NL/DE Thursday; "mar" FR Tuesday: resolved by first-wins above.

const RANGE_SEP = /^\s*(?:-|–|—|to|till|until|through|thru|t\/m|tm|tot en met|tot|au|a|bis)\s*$/;
const LIST_SEP = /^\s*(?:,|&|\+|\/|and|en|et|und)\s*$/;
const CLOSED = /(?<![a-z])(closed|gesloten|dicht|ferme|fermee|geschlossen|ruhetag|rustdag)(?![a-z])/;
const TIME = '(\\d{1,2})(?:\\s?[:.hu]\\s?(\\d{2}))?\\s?(?:(am|pm|a\\.m\\.|p\\.m\\.)|uur|uhr|u|h)?';
const TIME_RANGE = new RegExp(`${TIME}\\s*(?:-|–|—|to|tot|till|until|a|bis)\\s*${TIME}`, 'g');
const OPEN_24 = /(?<![a-z0-9])(24\s?\/\s?7|24 ?(?:hours|uur|h|stunden)|open 24)(?![a-z0-9])/;
const EVERY_DAY = /(?<![a-z])(daily|every ?day|7 days(?: a week)?|dagelijks|elke dag|alle dagen|7 dagen|tous les jours|7j\/7|taglich|jeden tag)(?![a-z])/;
const WEEKDAYS = /(?<![a-z])(weekdays|week ?days|werkdagen|weekdagen|op weekdagen|en semaine|werktags|wochentags)(?![a-z])/;
const WEEKEND = /(?<![a-z])(weekends?|weekeinde|week-end|wochenende)(?![a-z])/;

function fold(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ /g, ' ');
}

function hhmm(h: string, m: string | undefined, ampm: string | undefined): string | null {
  let hour = Number(h); const min = m ? Number(m) : 0;
  const ap = (ampm ?? '').replace(/\./g, '');
  if (ap === 'pm' && hour < 12) hour += 12;
  if (ap === 'am' && hour === 12) hour = 0;
  if (hour > 24 || min > 59) return null;
  return `${String(hour === 24 ? 0 : hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Time ranges in a (folded) string -> "09:00-12:00, 13:00-17:00"; null when none. */
export function parseTimeRanges(folded: string): string | null {
  const ranges: string[] = [];
  for (const m of folded.matchAll(TIME_RANGE)) {
    // Bare "9 - 5" style without any minute/unit marker is too ambiguous unless am/pm is present somewhere.
    const marked = /[:.hu]|am|pm|uur|uhr/.test(m[0]);
    if (!marked) continue;
    let open = hhmm(m[1], m[2], m[3]); let close = hhmm(m[4], m[5], m[6]);
    // "9 - 5pm": opening inherits am when it would otherwise be after closing.
    if (open && close && !m[3] && m[6] && Number(m[1]) <= 12) {
      const pmOpen = hhmm(m[1], m[2], 'pm');
      open = pmOpen && pmOpen < close && Number(m[1]) < Number(m[4]) % 12 ? pmOpen : open;
    }
    if (open && close && m[3] && !m[6] && Number(m[4]) < 12 && close <= open) close = hhmm(m[4], m[5], 'pm');
    if (open && close) ranges.push(`${open}-${close}`);
  }
  return ranges.length ? ranges.join(', ') : null;
}

/** Days named in a (folded) fragment, expanding ranges ("mon - fri", "ma t/m vr") and lists. */
export function parseDays(folded: string): DayKey[] {
  if (EVERY_DAY.test(folded)) return [...DAY_KEYS];
  const found: DayKey[] = [];
  if (WEEKDAYS.test(folded)) found.push('mon', 'tue', 'wed', 'thu', 'fri');
  if (WEEKEND.test(folded)) found.push('sat', 'sun');
  const matches = [...folded.matchAll(DAY_RE)];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const day = DAY_LOOKUP.get(m[1]);
    if (!day) continue;
    const next = matches[i + 1];
    if (next) {
      const between = folded.slice((m.index ?? 0) + m[0].length, next.index ?? 0);
      const nextDay = DAY_LOOKUP.get(next[1]);
      if (nextDay && RANGE_SEP.test(between)) {
        let a = DAY_KEYS.indexOf(day); const b = DAY_KEYS.indexOf(nextDay);
        for (let guard = 0; guard < 7; guard++) { found.push(DAY_KEYS[a]); if (a === b) break; a = (a + 1) % 7; }
        i++; continue;
      }
      if (nextDay && !LIST_SEP.test(between) && between.trim() !== '') { found.push(day); continue; }
    }
    found.push(day);
  }
  return [...new Set(found)];
}

interface ParsedLine { days: DayKey[]; value: string | null }

function parseLine(line: string): ParsedLine {
  const folded = fold(line);
  // Split "days part" from "hours part" at the first digit that begins a time, so "di" inside words is not at risk.
  const firstTime = folded.search(/\d{1,2}\s?(?:[:.hu]\s?\d{2}|\s?(?:am|pm|uur|uhr|u|h)\b)|\b\d{1,2}\s*(?:-|–|—)\s*\d{1,2}/);
  const dayPart = firstTime >= 0 ? folded.slice(0, firstTime) : folded;
  const days = parseDays(dayPart);
  let value: string | null = null;
  if (OPEN_24.test(folded)) value = '00:00-24:00';
  else value = parseTimeRanges(firstTime >= 0 ? folded.slice(firstTime) : folded);
  if (!value && CLOSED.test(folded)) value = 'closed';
  return { days, value };
}

const CLOSED_ALL = new RegExp(CLOSED.source, 'g');

/**
 * One line can list several day groups: "Tue–Sat 07:00–18:00, Sun 07:00–13:00, Mon closed". A day word that
 * follows a time range or a "closed" word starts a new group. The split is only used when every piece pairs
 * days with a value; otherwise the line is parsed as a whole (as before).
 */
export function parseHoursLine(line: string): ParsedLine[] {
  const folded = fold(line);
  const valueEnds: number[] = [];
  for (const m of folded.matchAll(TIME_RANGE)) valueEnds.push((m.index ?? 0) + m[0].length);
  for (const m of folded.matchAll(CLOSED_ALL)) valueEnds.push((m.index ?? 0) + m[0].length);
  const cuts: number[] = [];
  let lastCut = 0;
  for (const m of folded.matchAll(DAY_RE)) {
    const at = m.index ?? 0;
    if (valueEnds.some((e) => e > lastCut && e <= at)) { cuts.push(at); lastCut = at; }
  }
  if (cuts.length) {
    const pieces = [0, ...cuts].map((start, i) => folded.slice(start, cuts[i] ?? folded.length));
    const parsed = pieces.map(parseLine);
    if (parsed.every((x) => x.days.length && x.value)) return parsed;
  }
  return [parseLine(line)];
}

/**
 * Opening hours in visible text. Looks for blocks of consecutive lines that pair weekday names with a
 * time range or a "closed" word. Day and hours may sit on the same line ("Mon-Fri 9:00-17:00") or on
 * alternating lines ("Monday" / "9:00 - 17:00", as rendered from tables and definition lists).
 */
export function extractOpeningHoursFromText(lines: string[]): OpeningHoursMention[] {
  const out: OpeningHoursMention[] = [];
  let current: { raw: string[]; normalized: Record<string, string>; start: number } | null = null;
  let gap = 0;
  const flush = () => {
    if (current && Object.keys(current.normalized).length) {
      const context = lines.slice(Math.max(0, current.start - 1), current.start).join(' ').slice(0, 120);
      out.push({ raw: current.raw.join(' | ').slice(0, 600), normalized: current.normalized, context, source: 'text' });
    }
    current = null; gap = 0;
  };
  for (let i = 0; i < lines.length && out.length < 8; i++) {
    const line = lines[i];
    if (line.length > 160) { flush(); continue; }
    let groups = parseHoursLine(line);
    let rawLine = line; let consumed = 0;
    if (groups.length === 1 && groups[0].days.length && !groups[0].value && i + 1 < lines.length && lines[i + 1].length <= 60) {
      const nextParsed = parseLine(lines[i + 1]);
      if (!nextParsed.days.length && nextParsed.value) { groups = [{ days: groups[0].days, value: nextParsed.value }]; rawLine = `${line} ${lines[i + 1]}`; consumed = 1; }
    }
    const usable = groups.filter((g): g is { days: DayKey[]; value: string } => g.days.length > 0 && !!g.value);
    if (usable.length) {
      // A day that the current block already covers starts a new block (a second schedule further down the
      // page, e.g. another location or a contradicting footer): merging would hide the contradiction.
      const lineDays = usable.flatMap((g) => g.days);
      if (current && lineDays.some((d) => d in current!.normalized)) flush();
      if (!current) current = { raw: [], normalized: {}, start: i };
      current.raw.push(rawLine);
      for (const g of usable) for (const d of g.days) if (!(d in current.normalized)) current.normalized[d] = g.value;
      gap = 0; i += consumed;
    } else if (current) {
      // Tolerate one unrelated line inside a block (e.g. a sub-heading), then close it.
      if (++gap > 1) flush();
    }
  }
  flush();
  return out;
}

const SCHEMA_DAY: Record<string, DayKey> = { monday: 'mon', tuesday: 'tue', wednesday: 'wed', thursday: 'thu', friday: 'fri', saturday: 'sat', sunday: 'sun', mo: 'mon', tu: 'tue', we: 'wed', th: 'thu', fr: 'fri', sa: 'sat', su: 'sun' };

function schemaDay(v: unknown): DayKey | null {
  if (typeof v !== 'string') return null;
  return SCHEMA_DAY[v.replace(/^https?:\/\/schema\.org\//, '').trim().toLowerCase()] ?? null;
}
function schemaTime(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(v.trim());
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}

/** schema.org "Mo-Fr 09:00-17:00", "Mo,Tu 10:00-18:00", "Sa 10:00-14:00" strings. */
export function parseSchemaOpeningHoursString(value: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of value.split(/[;\n]|(?<=\d)\s*,(?=\s*[A-Za-z]{2})/)) {
    const m = /^\s*([A-Za-z,\s-]+?)\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\s*$/.exec(part);
    if (!m) continue;
    const days: DayKey[] = [];
    for (const piece of m[1].split(',')) {
      const [a, b] = piece.trim().split('-').map((x) => schemaDay(x));
      if (a && b) { let i = DAY_KEYS.indexOf(a); for (let g = 0; g < 7; g++) { days.push(DAY_KEYS[i]); if (DAY_KEYS[i] === b) break; i = (i + 1) % 7; } }
      else if (a) days.push(a);
    }
    const range = `${schemaTime(m[2])}-${schemaTime(m[3])}`;
    for (const d of days) out[d] = out[d] ? `${out[d]}, ${range}` : range;
  }
  return out;
}

export function extractOpeningHoursFromJsonLd(jsonLd: unknown[]): OpeningHoursMention[] {
  const out: OpeningHoursMention[] = [];
  for (const block of jsonLd) {
    walkJsonLd(block, (node) => {
      if (out.length >= 8) return;
      const spec = node.openingHoursSpecification;
      if (spec && typeof spec === 'object') {
        const normalized: Record<string, string> = {};
        for (const s of (Array.isArray(spec) ? spec : [spec]).slice(0, 30)) {
          if (!s || typeof s !== 'object') continue;
          const o = s as Record<string, unknown>;
          if (o.validFrom || o.validThrough) continue; // seasonal / holiday overrides are not the regular hours
          const opens = schemaTime(o.opens); const closes = schemaTime(o.closes);
          const days = (Array.isArray(o.dayOfWeek) ? o.dayOfWeek : [o.dayOfWeek]).map(schemaDay).filter((d): d is DayKey => !!d);
          if (!days.length || !opens || !closes) continue;
          const range = opens === '00:00' && closes === '00:00' ? 'closed' : `${opens}-${closes}`;
          for (const d of days) normalized[d] = normalized[d] && normalized[d] !== range ? `${normalized[d]}, ${range}` : range;
        }
        const name = typeof node.name === 'string' ? node.name : typesOf(node).join(', ');
        out.push({ raw: JSON.stringify(spec).slice(0, 600), normalized: Object.keys(normalized).length ? normalized : null, context: `Structured data (${name || 'schema.org'})`.slice(0, 120), source: 'jsonld' });
      }
      const oh = node.openingHours;
      if (typeof oh === 'string' || Array.isArray(oh)) {
        const strings = (Array.isArray(oh) ? oh : [oh]).filter((x): x is string => typeof x === 'string').slice(0, 14);
        if (strings.length) {
          const normalized: Record<string, string> = {};
          for (const s of strings) Object.assign(normalized, parseSchemaOpeningHoursString(s));
          out.push({ raw: strings.join('; ').slice(0, 600), normalized: Object.keys(normalized).length ? normalized : null, context: 'Structured data (openingHours)', source: 'jsonld' });
        }
      }
    });
  }
  return out;
}
