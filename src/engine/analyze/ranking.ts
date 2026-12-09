/**
 * "What to fix first": a deterministic priority order over findings, plus stable fingerprints.
 */
import type { Confidence, Difficulty, FindingDraft, PageType, RankedFinding, Severity } from '../types';
import { CATEGORY_WEIGHTS } from './catalog';
import { cmpStr, fingerprint, parseUrl } from './util';

const SEV: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const CONF: Record<Confidence, number> = { confirmed: 0, suspected: 1 };
const DIFF: Record<Difficulty, number> = { easy: 0, moderate: 1, hard: 2 };
const PAGE_IMPORTANCE: Record<PageType, number> = { home: 0, checkout: 0, booking: 0, contact: 0, pricing: 1, services: 1, about: 2, legal: 2, other: 2 };

/** Page type from the URL alone, used when the caller cannot provide the crawled page's type. */
export function guessPageType(url: string | undefined): PageType | null {
  if (!url) return null;
  const p = parseUrl(url);
  if (!p) return null;
  const path = p.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (path === '/' || /^\/(index|home)(\.\w+)?$/.test(path) || /^\/[a-z]{2}(-[a-z]{2})?$/.test(path)) return 'home';
  if (/checkout|cart|basket|winkelwagen|panier|warenkorb|kassa|afrekenen/.test(path)) return 'checkout';
  if (/book|reserv|appointment|afspraak|rendez-vous|termin|schedule/.test(path)) return 'booking';
  if (/contact|kontakt|contacto|get-in-touch/.test(path)) return 'contact';
  if (/pric|tarie|tarif|prijs|preise|rates/.test(path)) return 'pricing';
  return 'other';
}

export interface RankOptions {
  /** Page type of a crawled URL (from the snapshot); falls back to a URL heuristic. */
  pageType?: (url: string) => PageType | null;
}

/**
 * Order: severity, then confidence (confirmed first), then category weight, then page importance
 * (home / contact / booking / checkout first), then how many places are affected, with easier fixes
 * winning ties. The fingerprint and title break any remaining tie so the order never depends on input order.
 */
export function rankFindings(drafts: FindingDraft[], opts: RankOptions = {}): RankedFinding[] {
  const importance = (f: FindingDraft) => {
    if (!f.pageUrl) return 2;
    const t = opts.pageType?.(f.pageUrl) ?? guessPageType(f.pageUrl);
    return t ? PAGE_IMPORTANCE[t] : 2;
  };
  const rows = drafts.map((f, i) => ({ f, i, fp: fingerprint(f.fingerprintParts), imp: importance(f) }));
  rows.sort((a, b) =>
    SEV[a.f.severity] - SEV[b.f.severity]
    || CONF[a.f.confidence] - CONF[b.f.confidence]
    || CATEGORY_WEIGHTS[b.f.category] - CATEGORY_WEIGHTS[a.f.category]
    || a.imp - b.imp
    || b.f.affectedCount - a.f.affectedCount
    || DIFF[a.f.difficulty] - DIFF[b.f.difficulty]
    || cmpStr(a.fp, b.fp)
    || cmpStr(a.f.title, b.f.title)
    || a.i - b.i);
  return rows.map((r, rank) => ({ ...r.f, fingerprint: r.fp, rank }));
}
