/** Minimal forward-only migration runner. Usage: tsx scripts/migrate.ts [--test] */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

const test = process.argv.includes('--test');
const url = test ? process.env.TEST_DATABASE_OWNER_URL : process.env.DATABASE_OWNER_URL;
if (!url) throw new Error('DATABASE_OWNER_URL (or TEST_DATABASE_OWNER_URL) is not set');

async function main() {
  const sql = postgres(url!, { max: 1, onnotice: () => {} });
  await sql`CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
  const dir = path.join(process.cwd(), 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const done = new Set((await sql`SELECT name FROM _migrations`).map((r) => r.name as string));
  for (const f of files) {
    if (done.has(f)) continue;
    const body = fs.readFileSync(path.join(dir, f), 'utf8');
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`INSERT INTO _migrations (name) VALUES (${f})`;
    });
    console.log(`applied ${f}`);
  }
  await sql.end();
  console.log(`migrations up to date (${test ? 'test' : 'dev'} database)`);
}
main().catch((e) => { console.error(e); process.exit(1); });
