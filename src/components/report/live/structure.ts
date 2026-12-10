/**
 * Builds the live "site structure" from real progress data only: the page events the engine emits
 * ("Opened /contact on a desktop screen", "... (error 404)", "Could not open /x (timeout)") and `currentUrl`.
 * Nothing is inferred beyond what those say. Pure and deterministic, so the server render (no JavaScript) and
 * the client agree. If the engine's wording changes, unknown events still reach the log; they just add no node.
 */
import type { ProgressEvent, ScanProgress } from '@/engine/types';

export type LiveEvent = ProgressEvent & { key: string };

export interface PageNode {
  path: string;
  desktop: boolean;
  mobile: boolean;
  /** HTTP status the event reported (only errors are reported, e.g. 404). */
  errorStatus: number | null;
  /** "Could not open ..." */
  failed: boolean;
  /** Order of discovery (first event or currentUrl sighting). */
  order: number;
  depth: number;
}

const OPENED = /^Opened (\S+) on (a desktop screen|a phone-sized screen)(?: \(error (\d{3})\))?$/;
const FAILED = /^Could not open (\S+)/;

export const eventKey = (e: ProgressEvent) => `${e.at}|${e.kind}|${e.text}`;

/** Merge newly polled events into the known list (the server keeps only the newest ~30, and clears them while saving). */
export function mergeEvents(known: LiveEvent[], incoming: ProgressEvent[] | undefined, cap = 80): LiveEvent[] {
  if (!incoming?.length) return known;
  const seen = new Set(known.map((e) => e.key));
  const add: LiveEvent[] = [];
  for (const e of incoming) {
    if (!e || typeof e.text !== 'string' || typeof e.at !== 'string') continue;
    const key = eventKey(e);
    if (seen.has(key)) continue;
    seen.add(key);
    add.push({ at: e.at, kind: e.kind, text: e.text, key });
  }
  if (!add.length) return known;
  return [...known, ...add].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(-cap);
}

export function pathOf(url: string | undefined | null, host: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.host.toLowerCase() !== host.toLowerCase()) return null;
    const p = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') : '/';
    return `${p}${u.search}`;
  } catch { return null; }
}

const norm = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);
const segments = (p: string) => p.split('?')[0].split('/').filter(Boolean);

export function buildStructure(events: LiveEvent[], progress: Partial<ScanProgress>, host: string): { nodes: PageNode[]; current: string | null } {
  const map = new Map<string, PageNode>();
  let order = 0;
  const touch = (raw: string): PageNode => {
    const path = norm(raw);
    let n = map.get(path);
    if (!n) { n = { path, desktop: false, mobile: false, errorStatus: null, failed: false, order: order++, depth: 0 }; map.set(path, n); }
    return n;
  };
  for (const e of events) {
    if (e.kind === 'page') {
      const m = OPENED.exec(e.text);
      if (!m) continue;
      const n = touch(m[1]);
      if (m[2] === 'a desktop screen') n.desktop = true; else n.mobile = true;
      if (m[3]) n.errorStatus = Number(m[3]);
    } else if (e.kind === 'warning') {
      const m = FAILED.exec(e.text);
      if (m) touch(m[1]).failed = true;
    }
  }
  const active = progress.phase === 'crawling' ? pathOf(progress.currentUrl, host) : null;
  if (active) touch(active);

  // Tree: each node hangs under the known node with the longest matching path prefix ("/" is the root).
  const nodes = [...map.values()].sort((a, b) => a.order - b.order);
  for (const n of nodes) {
    const segs = segments(n.path);
    let depth = n.path === '/' ? 0 : 1;
    for (let k = segs.length - 1; k >= 1; k--) {
      const parent = `/${segs.slice(0, k).join('/')}`;
      if (map.has(parent)) { depth = Math.min(3, (map.get(parent)!.depth) + 1); break; }
    }
    n.depth = depth;
  }
  // Display order: depth-first by path so children sit under their parent, root first.
  const sorted = [...nodes].sort((a, b) => {
    if (a.path === '/') return -1;
    if (b.path === '/') return 1;
    return a.path.localeCompare(b.path);
  });
  return { nodes: sorted, current: active ? norm(active) : null };
}

export const PHASES = [
  { id: 'queued', label: 'In the queue' },
  { id: 'preflight', label: 'Checking the address' },
  { id: 'crawling', label: 'Visiting pages' },
  { id: 'checking_links', label: 'Checking links' },
  { id: 'analyzing', label: 'Analysing' },
  { id: 'saving', label: 'Writing the report' },
] as const;
export type LivePhase = (typeof PHASES)[number]['id'] | 'done';

export function phaseIndex(phase: string | undefined): number {
  const i = PHASES.findIndex((p) => p.id === phase);
  if (phase === 'done') return PHASES.length;
  return i < 0 ? 0 : i;
}

/** Headline per phase: what is really happening now. */
export const PHASE_HEADLINE: Record<string, string> = {
  queued: 'Waiting for a scanner.',
  preflight: 'Checking the address.',
  crawling: 'Visiting your pages.',
  checking_links: 'Following every link.',
  analyzing: 'Reading the evidence.',
  saving: 'Writing the report.',
  done: 'Scan complete.',
};
