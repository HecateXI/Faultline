/**
 * Run one scan from the command line and keep everything it produced, for manual verification.
 *
 *   npx tsx scripts/scan-cli.ts <url> [--out dir] [--pages N] [--depth N] [--plan free|starter|professional|studio|agency]
 *                                     [--desktop-only] [--no-a11y] [--quiet]
 *
 * Writes <out>/snapshot.json, <out>/analysis.json and <out>/artifacts/<id>.<ext> (every screenshot the scan took)
 * and prints a readable summary: score, checks that did not pass, and findings with their evidence.
 * Default out dir: <system temp dir>/scan-out/<host>-<timestamp> (kept out of the repository on purpose).
 *
 * The scan is the real engine (src/engine): passive, robots.txt respected, every request through the network guard.
 * Local fixture sites (127.0.0.1:4100-4199) are only scannable with SCANNER_ALLOW_LOCAL_FIXTURES=true.
 * Nothing is stored in the database and nothing is sent anywhere.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runScan } from '@/engine';
import { CATEGORY_LABELS, type ArtifactRef, type ArtifactSink, type Evidence, type ScanLimits } from '@/engine/types';
import { BRAND } from '@/lib/brand';
import { PLANS, type PlanId } from '@/lib/plans';

interface Args { url: string; out: string | null; pages: number | null; depth: number | null; plan: PlanId; desktopOnly: boolean; a11y: boolean; quiet: boolean }

const USAGE = `Usage: npx tsx scripts/scan-cli.ts <url> [--out dir] [--pages N] [--depth N] [--plan ${Object.keys(PLANS).join('|')}] [--desktop-only] [--no-a11y] [--quiet]`;

function parseArgs(argv: string[]): Args {
  const args: Args = { url: '', out: null, pages: null, depth: null, plan: 'professional', desktopOnly: false, a11y: true, quiet: false };
  const value = (i: number, flag: string) => {
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`${flag} needs a value`);
    return v;
  };
  const int = (v: string, flag: string) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) throw new Error(`${flag} must be a positive whole number`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') { args.out = value(i, a); i++; }
    else if (a === '--pages') { args.pages = int(value(i, a), a); i++; }
    else if (a === '--depth') { args.depth = int(value(i, a), a); i++; }
    else if (a === '--plan') {
      const p = value(i, a); i++;
      if (!(p in PLANS)) throw new Error(`--plan must be one of ${Object.keys(PLANS).join(', ')}`);
      args.plan = p as PlanId;
    }
    else if (a === '--desktop-only') args.desktopOnly = true;
    else if (a === '--no-a11y') args.a11y = false;
    else if (a === '--quiet') args.quiet = true;
    else if (a === '--help' || a === '-h') { console.log(USAGE); process.exit(0); }
    else if (a.startsWith('--')) throw new Error(`Unknown option ${a}`);
    else if (!args.url) args.url = a;
    else throw new Error(`Unexpected argument ${a}`);
  }
  if (!args.url) throw new Error('A URL is required');
  return args;
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** Writes every artifact to <dir>/<id>.<ext>; ids are sequential and safe as file names. */
function directoryArtifactSink(dir: string): ArtifactSink & { files: Map<string, string> } {
  fs.mkdirSync(dir, { recursive: true });
  const files = new Map<string, string>();
  let n = 0;
  return {
    files,
    async put(input): Promise<ArtifactRef> {
      const id = `art_${String(++n).padStart(4, '0')}`;
      const ext = EXT[input.contentType.split(';')[0].trim().toLowerCase()] ?? 'bin';
      const file = path.join(dir, `${id}.${ext}`);
      await fs.promises.writeFile(file, input.data);
      files.set(id, file);
      return { id, width: input.width, height: input.height };
    },
  };
}

function evidenceLine(e: Evidence, files: Map<string, string>): string {
  switch (e.kind) {
    case 'screenshot': {
      const h = e.highlight ? ` highlight ${Math.round(e.highlight.x)},${Math.round(e.highlight.y)} ${Math.round(e.highlight.width)}x${Math.round(e.highlight.height)}` : '';
      return `screenshot (${e.viewport}) ${files.get(e.artifactId) ?? `${e.artifactId} [MISSING FILE]`}${h} — ${e.caption}`;
    }
    case 'text': return `${e.label}: "${e.value.slice(0, 160)}"${e.sourceUrl ? ` (${e.sourceUrl})` : ''}`;
    case 'http': return `${e.method} ${e.url} -> ${e.status ?? e.error ?? 'no answer'}${e.foundOn ? ` (linked from ${e.foundOn}${e.linkText ? `, "${e.linkText}"` : ''})` : ''}`;
    case 'console': return `console ${e.level}: ${e.message.slice(0, 160)} (${e.pageUrl})`;
    case 'element': return `element ${e.selector} on ${e.pageUrl}${e.note ? ` — ${e.note}` : ''}`;
    case 'comparison': return `${e.label}: ${e.values.map((v) => `"${v.value}" on ${v.sourceUrl}`).join(' | ')}`;
    case 'metric': return `${e.label}: ${e.value} ${e.unit}${e.threshold !== undefined ? ` (limit ${e.threshold})` : ''}${e.pageUrl ? ` on ${e.pageUrl}` : ''}`;
  }
}

async function main(): Promise<void> {
  let args: Args;
  try { args = parseArgs(process.argv.slice(2)); } catch (e) {
    console.error(`${e instanceof Error ? e.message : String(e)}\n${USAGE}`);
    process.exit(2);
  }
  let host = 'scan';
  try { host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(args.url) ? args.url : `https://${args.url}`).host.replace(/[^a-z0-9.-]+/gi, '_'); } catch { /* keep default */ }
  const out = path.resolve(args.out ?? path.join(os.tmpdir(), 'scan-out', `${host}-${new Date().toISOString().replace(/[:.]/g, '-')}`));
  const plan = PLANS[args.plan].scan;
  const limits: ScanLimits = {
    ...plan,
    maxPages: args.pages ?? plan.maxPages,
    maxDepth: args.depth ?? plan.maxDepth,
    viewports: args.desktopOnly ? ['desktop'] : plan.viewports,
    runAccessibility: args.a11y && plan.runAccessibility,
  };
  const sink = directoryArtifactSink(path.join(out, 'artifacts'));
  const ac = new AbortController();
  process.once('SIGINT', () => { console.error('\nStopping the scan…'); ac.abort(); });

  console.log(`${BRAND.name} scan of ${args.url}`);
  console.log(`Limits (${args.plan}): ${limits.maxPages} pages, depth ${limits.maxDepth}, ${limits.viewports.join(' + ')}, ${Math.round(limits.maxDurationMs / 1000)} s max, ${limits.maxLinkChecks} link checks`);
  let lastLine = '';
  const t0 = Date.now();
  const { snapshot, analysis } = await runScan({ url: args.url, kind: 'public' }, limits, {
    artifacts: sink,
    signal: ac.signal,
    onProgress: (p) => {
      if (args.quiet) return;
      const line = `  [${String(Math.round(p.percent)).padStart(3)}%] ${p.phase.padEnd(14)} ${p.message}`;
      if (line !== lastLine) { console.log(line); lastLine = line; }
    },
  });
  const seconds = ((Date.now() - t0) / 1000).toFixed(1);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'snapshot.json'), JSON.stringify(snapshot, null, 2));
  fs.writeFileSync(path.join(out, 'analysis.json'), JSON.stringify(analysis, null, 2));

  console.log(`\nFinished in ${seconds} s. ${snapshot.pages.length} pages, ${snapshot.linkChecks.length} link checks, ${sink.files.size} screenshots.`);
  if (snapshot.limitsHit.length) console.log(`Limits reached: ${snapshot.limitsHit.join(', ')}`);
  if (snapshot.blocked) console.log(`BLOCKED (${snapshot.blocked.reason}): ${snapshot.blocked.detail}`);
  for (const p of snapshot.pages) console.log(`  ${p.status ?? '---'} ${p.url}${p.finalUrl !== p.url ? ` -> ${p.finalUrl}` : ''}${p.navError ? `  [${p.navError}]` : ''}`);

  const s = analysis.score;
  console.log(`\nScore: ${s.score ?? 'none (not enough tested)'}   (${s.testedChecks} checks tested, ${s.untestedChecks} untested)`);
  for (const c of s.categories) console.log(`  ${CATEGORY_LABELS[c.category].padEnd(22)} ${c.score === null ? '  -' : String(c.score).padStart(3)}`);

  const notPassed = analysis.checks.filter((c) => c.status === 'failed' || c.status === 'suspected' || c.status === 'untested');
  const na = analysis.checks.filter((c) => c.status === 'not_applicable').length;
  console.log(`\nChecks that failed, are suspected or could not be tested (${notPassed.length} of ${analysis.checks.length}; ${na} not applicable to this site):`);
  for (const c of notPassed) console.log(`  ${c.status.padEnd(10)} ${c.key.padEnd(34)} ${c.summary}`);

  console.log(`\nFindings (${analysis.findings.length}):`);
  for (const f of analysis.findings) {
    console.log(`\n#${f.rank} [${f.severity}, ${f.confidence}] ${f.title}`);
    console.log(`   check: ${f.checkKey}${f.pageUrl ? `   page: ${f.pageUrl}` : ''}${f.viewport ? `   viewport: ${f.viewport}` : ''}   affected: ${f.affectedCount}`);
    console.log(`   ${f.explanation}`);
    console.log(`   Impact: ${f.impact}`);
    console.log(`   Fix: ${f.recommendation}`);
    for (const e of f.evidence) console.log(`   - ${evidenceLine(e, sink.files)}`);
  }
  console.log(`\nWrote ${path.join(out, 'snapshot.json')}, ${path.join(out, 'analysis.json')} and ${sink.files.size} files in ${path.join(out, 'artifacts')}`);
}

main().then(
  () => process.exit(0),
  (e: unknown) => { console.error(`Scan failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1); },
);
