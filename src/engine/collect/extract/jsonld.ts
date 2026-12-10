/** Per-page budget for stored structured data (the parsed blocks are kept in the snapshot). */
export const MAX_JSONLD_TOTAL_CHARS = 250_000;

/** Parse JSON-LD script contents; invalid blocks are skipped. Size- and count-capped (untrusted input). */
export function parseJsonLdBlocks(rawBlocks: string[]): unknown[] {
  const out: unknown[] = [];
  let budget = MAX_JSONLD_TOTAL_CHARS;
  for (const raw of rawBlocks.slice(0, 30)) {
    if (typeof raw !== 'string' || raw.length > 200_000) continue;
    const cleaned = raw.trim().replace(/^<!--/, '').replace(/-->$/, '').replace(/^\/\*<!\[CDATA\[\*\//, '').replace(/\/\*\]\]>\*\/$/, '').trim();
    if (!cleaned || cleaned.length > budget) continue;
    try { out.push(JSON.parse(cleaned)); budget -= cleaned.length; } catch { /* invalid block: skipped */ }
  }
  return out;
}

/** Depth-first walk over every object node in parsed JSON-LD (handles @graph, arrays, nesting). */
export function walkJsonLd(data: unknown, visit: (node: Record<string, unknown>) => void, budget = { nodes: 5000 }, depth = 0): void {
  if (depth > 12 || budget.nodes <= 0 || data === null || typeof data !== 'object') return;
  if (Array.isArray(data)) { for (const item of data) walkJsonLd(item, visit, budget, depth + 1); return; }
  budget.nodes--;
  const node = data as Record<string, unknown>;
  visit(node);
  for (const value of Object.values(node)) if (value && typeof value === 'object') walkJsonLd(value, visit, budget, depth + 1);
}

export function typesOf(node: Record<string, unknown>): string[] {
  const t = node['@type'];
  const list = Array.isArray(t) ? t : [t];
  return list.filter((x): x is string => typeof x === 'string').map((x) => x.replace(/^https?:\/\/schema\.org\//, ''));
}

export function str(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number') return String(v);
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    if (typeof o.name === 'string') return o.name.trim() || null;
    if (typeof o['@value'] === 'string') return (o['@value'] as string).trim() || null;
  }
  return null;
}
