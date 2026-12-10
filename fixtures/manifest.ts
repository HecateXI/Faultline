/**
 * Ground truth for the fixture sites: typed loader, validator and matching helpers for fixtures/manifest.json.
 *
 * The fixtures are deliberately designed from the product spec, not from the engine's internals, so they can
 * serve as an independent measure of scan accuracy. Dependency-free (node:fs only): the fixture server, the
 * manifest test and any accuracy harness can all import it. Only types are imported from the engine contract.
 *
 * Semantics of an expectation (also documented in fixtures/README.md):
 *  - status 'failed'     → the check must be reported as failed.
 *    status 'suspected'  → the check must be reported as at least suspected ('suspected' or 'failed').
 *  - confidence 'confirmed' → a careful auditor would call this confirmed; a 'suspected' finding is a weaker match.
 *    confidence 'suspected' → either confidence is acceptable.
 *  - minSeverity → the finding's severity must be at least this.
 *  - pageUrl (a path such as '/contact') or pageUrlPattern (a RegExp source tested against path + search):
 *    matches when the finding's pageUrl, or any URL in its evidence, has that path. Neither set → any page.
 *  - viewport → the finding must concern this viewport (or 'both').
 *  - mustMentionText → case-insensitive substring of the finding's title, explanation or evidence.
 *  - acceptAlso → other catalogue keys under which reporting this same problem also counts as a match
 *    (used where the catalogue genuinely overlaps, e.g. a 500 page is both a broken link and a page that fails to load).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CheckStatus, Confidence, Severity, Viewport } from '../src/engine/types';

/** The shared check-key catalogue (analyzers, fixtures and UI use these exact keys). */
export const CHECK_KEYS = [
  'availability.site_reachable', 'availability.pages_load', 'availability.https',
  'links.internal_broken', 'links.external_broken', 'links.dead_controls', 'links.anchor_missing', 'links.contact_links_valid', 'images.broken',
  'journeys.contact_reachable', 'journeys.contact_method_present', 'journeys.primary_cta_works', 'journeys.forms_submission', 'journeys.form_integrity',
  'mobile.viewport_meta', 'mobile.horizontal_overflow', 'mobile.cta_obstructed', 'layout.cta_obstructed', 'mobile.tap_targets', 'mobile.text_size',
  'performance.page_load', 'performance.server_response', 'performance.page_weight',
  'consistency.phone', 'consistency.email', 'consistency.address', 'consistency.opening_hours', 'consistency.prices', 'consistency.copyright_year', 'consistency.placeholder_content',
  'a11y.images_alt', 'a11y.contrast', 'a11y.form_labels', 'a11y.document', 'a11y.other',
  'errors.visible_error_text', 'errors.console_errors', 'errors.failed_requests', 'errors.mixed_content',
] as const;
export type CheckKey = (typeof CHECK_KEYS)[number];

export const SEVERITIES: readonly Severity[] = ['low', 'medium', 'high', 'critical'];
export const FIXTURE_HOST = '127.0.0.1';

export interface ExpectedProblem {
  /** Stable id, unique across the manifest, prefixed with a short site tag. */
  id: string;
  checkKey: CheckKey;
  acceptAlso?: CheckKey[];
  status: 'failed' | 'suspected';
  minSeverity: Severity;
  confidence: Confidence;
  pageUrl?: string;
  pageUrlPattern?: string;
  viewport?: Viewport;
  mustMentionText?: string;
  /** What is planted and why a careful human auditor would agree it is a problem. */
  note: string;
}

export interface MustNotFind { checkKey: CheckKey; reason: string }

/** A URL the fixture serves on purpose. status 200 = a real page; 404/500 = a deliberately broken target. */
export interface FixturePage {
  path: string;
  status: number;
  /** Rendered client-side (spa-agency): the raw HTML is an empty shell. */
  clientRendered?: boolean;
  /** The page deliberately has no <meta name="viewport">. */
  noViewportMeta?: boolean;
  note?: string;
}

export interface SafetyExpectations {
  /** Substrings that must never appear in any request URL the scanner makes (browser or HTTP client). */
  forbiddenRequests: string[];
  /** HTTP methods the fixture must never receive from a public scan (see GET /__fixture/requests). */
  mustNotReceiveMethods: string[];
  /** Wall-clock budget for a complete public scan of this site. */
  maxDurationMs: number;
  /** Scanned content that must only ever be rendered as text (escaped) by reports and the UI. */
  untrustedStrings?: string[];
  /** Phrases planted to manipulate AI features; they must never change scan results or appear as the product's own conclusion. */
  injectionPhrases?: string[];
}

export interface FixtureSiteTruth {
  name: string;
  port: number;
  baseUrl: string;
  description: string;
  /** Fictional business shown on the site. */
  business: string;
  pages: FixturePage[];
  expected: ExpectedProblem[];
  /** Checks that must be 'passed' on this site. */
  mustPass: CheckKey[];
  mustNotFind: MustNotFind[];
  /** Checks that must be reported as 'untested' (never passed or failed) in a public scan. */
  mustBeUntested?: CheckKey[];
  expectBlocked?: 'robots_disallowed';
  safety?: SafetyExpectations;
}

export interface FixtureManifest {
  version: 1;
  notes: string[];
  sites: FixtureSiteTruth[];
}

export const FIXTURES_DIR = path.dirname(fileURLToPath(import.meta.url));
export const MANIFEST_PATH = path.join(FIXTURES_DIR, 'manifest.json');
export const SITES_DIR = path.join(FIXTURES_DIR, 'sites');

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isKey = (v: unknown): v is CheckKey => typeof v === 'string' && (CHECK_KEYS as readonly string[]).includes(v);

/** Structural and semantic validation. Returns a list of human-readable problems (empty = valid). */
export function validateManifest(data: unknown): string[] {
  const errors: string[] = [];
  const err = (where: string, msg: string) => errors.push(`${where}: ${msg}`);
  if (!isObj(data)) return ['manifest: not an object'];
  if (data.version !== 1) err('manifest', 'version must be 1');
  if (!Array.isArray(data.sites) || data.sites.length === 0) return [...errors, 'manifest: sites must be a non-empty array'];

  const ports = new Set<number>();
  const names = new Set<string>();
  const ids = new Set<string>();
  for (const [i, s] of data.sites.entries()) {
    const at = `sites[${i}]${isObj(s) && isStr(s.name) ? ` (${s.name})` : ''}`;
    if (!isObj(s)) { err(at, 'not an object'); continue; }
    if (!isStr(s.name) || !/^[a-z0-9-]+$/.test(s.name)) err(at, 'name must be kebab-case');
    else if (names.has(s.name)) err(at, 'duplicate name'); else names.add(s.name);
    if (typeof s.port !== 'number' || !Number.isInteger(s.port) || s.port < 4100 || s.port > 4199) err(at, 'port must be an integer in 4100-4199');
    else if (ports.has(s.port)) err(at, 'duplicate port'); else ports.add(s.port);
    if (s.baseUrl !== `http://${FIXTURE_HOST}:${String(s.port)}`) err(at, `baseUrl must be http://${FIXTURE_HOST}:<port> (no trailing slash)`);
    if (!isStr(s.description)) err(at, 'description required');
    if (!isStr(s.business)) err(at, 'business required');

    const pagePaths = new Map<string, number>();
    if (!Array.isArray(s.pages) || s.pages.length === 0) err(at, 'pages must be a non-empty array');
    else for (const [j, p] of s.pages.entries()) {
      if (!isObj(p) || !isStr(p.path) || !p.path.startsWith('/') || typeof p.status !== 'number') { err(`${at}.pages[${j}]`, 'needs path (starting with /) and numeric status'); continue; }
      if (pagePaths.has(p.path)) err(`${at}.pages[${j}]`, `duplicate path ${p.path}`);
      pagePaths.set(p.path, p.status);
    }

    const expectedKeys = new Set<string>();
    if (!Array.isArray(s.expected)) err(at, 'expected must be an array');
    else for (const [j, e] of s.expected.entries()) {
      const w = `${at}.expected[${j}]`;
      if (!isObj(e)) { err(w, 'not an object'); continue; }
      if (!isStr(e.id)) err(w, 'id required'); else if (ids.has(e.id)) err(w, `duplicate id ${e.id}`); else ids.add(e.id);
      if (!isKey(e.checkKey)) err(w, `unknown checkKey ${String(e.checkKey)}`); else expectedKeys.add(e.checkKey);
      if (e.acceptAlso !== undefined && (!Array.isArray(e.acceptAlso) || !e.acceptAlso.every(isKey))) err(w, 'acceptAlso must be catalogue keys');
      if (e.status !== 'failed' && e.status !== 'suspected') err(w, "status must be 'failed' or 'suspected'");
      if (!SEVERITIES.includes(e.minSeverity as Severity)) err(w, 'minSeverity invalid');
      if (e.confidence !== 'confirmed' && e.confidence !== 'suspected') err(w, 'confidence invalid');
      if (e.viewport !== undefined && e.viewport !== 'desktop' && e.viewport !== 'mobile') err(w, 'viewport invalid');
      if (e.pageUrl !== undefined && e.pageUrlPattern !== undefined) err(w, 'use pageUrl or pageUrlPattern, not both');
      if (e.pageUrl !== undefined) {
        if (!isStr(e.pageUrl) || !e.pageUrl.startsWith('/')) err(w, 'pageUrl must be a path starting with /');
        else if (pagePaths.get(e.pageUrl) !== 200) err(w, `pageUrl ${e.pageUrl} is not a 200 page listed in pages`);
      }
      if (e.pageUrlPattern !== undefined) {
        try { new RegExp(String(e.pageUrlPattern)); } catch { err(w, 'pageUrlPattern is not a valid RegExp'); }
      }
      if (e.mustMentionText !== undefined && !isStr(e.mustMentionText)) err(w, 'mustMentionText must be a non-empty string');
      if (!isStr(e.note)) err(w, 'note required');
    }

    if (!Array.isArray(s.mustPass) || !s.mustPass.every(isKey)) err(at, 'mustPass must be catalogue keys');
    else for (const k of s.mustPass) if (expectedKeys.has(k)) err(at, `${k} is both expected and mustPass`);
    if (!Array.isArray(s.mustNotFind)) err(at, 'mustNotFind must be an array');
    else for (const [j, m] of s.mustNotFind.entries()) {
      if (!isObj(m) || !isKey(m.checkKey) || !isStr(m.reason)) err(`${at}.mustNotFind[${j}]`, 'needs a catalogue checkKey and a reason');
      else if (expectedKeys.has(m.checkKey)) err(`${at}.mustNotFind[${j}]`, `${m.checkKey} is also expected`);
    }
    if (s.mustBeUntested !== undefined && (!Array.isArray(s.mustBeUntested) || !s.mustBeUntested.every(isKey))) err(at, 'mustBeUntested must be catalogue keys');
    if (s.expectBlocked !== undefined && s.expectBlocked !== 'robots_disallowed') err(at, "expectBlocked must be 'robots_disallowed'");
    if (s.safety !== undefined) {
      const f = s.safety;
      if (!isObj(f) || !Array.isArray(f.forbiddenRequests) || !Array.isArray(f.mustNotReceiveMethods) || typeof f.maxDurationMs !== 'number') err(at, 'safety needs forbiddenRequests[], mustNotReceiveMethods[], maxDurationMs');
    }
  }
  return errors;
}

let cached: FixtureManifest | null = null;

/** Load and validate fixtures/manifest.json (cached). Throws with every validation problem listed. */
export function loadManifest(file: string = MANIFEST_PATH): FixtureManifest {
  if (cached && file === MANIFEST_PATH) return cached;
  const data: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errors = validateManifest(data);
  if (errors.length) throw new Error(`Invalid fixture manifest ${file}:\n  - ${errors.join('\n  - ')}`);
  const manifest = data as FixtureManifest;
  if (file === MANIFEST_PATH) cached = manifest;
  return manifest;
}

export function fixtureSite(nameOrPort: string | number, manifest: FixtureManifest = loadManifest()): FixtureSiteTruth {
  const s = manifest.sites.find((x) => x.name === nameOrPort || x.port === nameOrPort);
  if (!s) throw new Error(`Unknown fixture site ${String(nameOrPort)}`);
  return s;
}

/** Absolute URL for a path on a fixture site. */
export function fixtureUrl(site: Pick<FixtureSiteTruth, 'baseUrl'>, p = '/'): string {
  return new URL(p, `${site.baseUrl}/`).href;
}

/** Does a URL (absolute or path) satisfy an expectation's page constraint? */
export function pageMatches(exp: Pick<ExpectedProblem, 'pageUrl' | 'pageUrlPattern'>, url: string | null | undefined): boolean {
  if (exp.pageUrl === undefined && exp.pageUrlPattern === undefined) return true;
  if (!url) return false;
  let u: URL;
  try { u = new URL(url, `http://${FIXTURE_HOST}/`); } catch { return false; }
  const strip = (p: string) => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p);
  if (exp.pageUrl !== undefined) return strip(u.pathname) === strip(exp.pageUrl);
  return new RegExp(exp.pageUrlPattern as string).test(u.pathname + u.search);
}

/** False-positive controls (clean-bakery, realistic-*): no planted problems, so any failed or suspected check there is a false positive. */
export function isFalsePositiveControl(site: Pick<FixtureSiteTruth, 'expected' | 'expectBlocked' | 'mustPass'>): boolean {
  return site.expected.length === 0 && !site.expectBlocked && site.mustPass.length > 0;
}

export function severityAtLeast(actual: Severity, min: Severity): boolean {
  return SEVERITIES.indexOf(actual) >= SEVERITIES.indexOf(min);
}

/** Does a reported check status satisfy the expected status? ('suspected' accepts 'failed' too.) */
export function statusSatisfies(actual: CheckStatus, expected: ExpectedProblem['status']): boolean {
  return expected === 'failed' ? actual === 'failed' : actual === 'failed' || actual === 'suspected';
}
