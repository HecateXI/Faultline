import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Artifact storage. Local filesystem in development; the interface is deliberately tiny so an
 * S3-compatible EU bucket can replace it in production (see docs/ARCHITECTURE.md).
 * Keys are generated server-side only; never accept a key from user input.
 */
const KEY_RE = /^[a-z0-9][a-z0-9/_-]{0,200}\.(png|jpg|jpeg|webp|pdf)$/;
const root = () => path.resolve(process.env.STORAGE_DIR || './storage');

function resolveKey(key: string): string {
  if (!KEY_RE.test(key) || key.includes('..')) throw new Error('storage: invalid key');
  const full = path.resolve(root(), key);
  if (!full.startsWith(root() + path.sep)) throw new Error('storage: key escapes root');
  return full;
}

export async function putObject(key: string, data: Buffer | Uint8Array): Promise<void> {
  const full = resolveKey(key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, data);
}
export async function getObject(key: string): Promise<Buffer | null> {
  try { return await fs.readFile(resolveKey(key)); } catch { return null; }
}
export async function deleteObject(key: string): Promise<void> {
  try { await fs.unlink(resolveKey(key)); } catch { /* already gone */ }
}
export async function deletePrefix(prefix: string): Promise<void> {
  if (!/^[a-z0-9][a-z0-9/_-]*$/.test(prefix)) throw new Error('storage: invalid prefix');
  await fs.rm(path.resolve(root(), prefix), { recursive: true, force: true });
}
