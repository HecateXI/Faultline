/**
 * ArtifactSink used by the worker during a scan: stores the bytes through src/server/storage.ts under a
 * server-generated key (scans/<scanId>/<artifactId>.<ext>) and inserts the artifacts row. The returned id
 * is what Evidence.artifactId and scan_pages.screenshots reference.
 */
import { eq, inArray } from 'drizzle-orm';
import { schema, type Db } from '@/db/client';
import type { ArtifactRef, ArtifactSink } from '@/engine/types';
import { deleteObject, deletePrefix, putObject } from '@/server/storage';

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
/** Content types an artifact may be stored and served with. */
export const ARTIFACT_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const MAX_ARTIFACT_BYTES = 12 * 1024 * 1024;
export const MAX_ARTIFACTS_PER_SCAN = 600;

export const scanArtifactPrefix = (scanId: string) => `scans/${scanId}`;

export interface ScanArtifactSink extends ArtifactSink {
  /** Number of artifacts stored by this sink. */
  count(): number;
  /** Remove everything stored for the scan (rows + objects), e.g. before a retry. */
  reset(): Promise<void>;
  /**
   * Refuse further writes. Called when the job ends (timeout, failure, shutdown) so an engine run that ignores
   * its abort signal cannot keep adding files to a scan that a later attempt is already rewriting.
   */
  close(): void;
  /** Remove only what THIS sink stored (used when the job lost its lock: other rows may belong to a newer attempt). */
  discardOwn(): Promise<void>;
}

export function createArtifactSink(db: Db, scan: { id: string; orgId: string | null }): ScanArtifactSink {
  let stored = 0;
  let closed = false;
  const own: Array<{ id: string; key: string }> = [];
  return {
    count: () => stored,
    close: () => { closed = true; },
    async discardOwn() {
      const mine = own.splice(0);
      if (!mine.length) return;
      await db.delete(schema.artifacts).where(inArray(schema.artifacts.id, mine.map((m) => m.id)));
      for (const m of mine) await deleteObject(m.key);
    },
    async reset() {
      await db.delete(schema.artifacts).where(eq(schema.artifacts.scanId, scan.id));
      await deletePrefix(scanArtifactPrefix(scan.id));
      stored = 0;
      own.length = 0;
    },
    async put(input): Promise<ArtifactRef> {
      if (closed) throw new Error('artifact sink: the scan job has ended');
      const contentType = input.contentType.split(';')[0].trim().toLowerCase();
      const ext = EXT[contentType];
      if (!ext) throw new Error(`artifact sink: unsupported content type ${contentType}`);
      const data = Buffer.isBuffer(input.data) ? input.data : Buffer.from(input.data);
      if (data.length === 0) throw new Error('artifact sink: empty artifact');
      if (data.length > MAX_ARTIFACT_BYTES) throw new Error('artifact sink: artifact too large');
      if (stored >= MAX_ARTIFACTS_PER_SCAN) throw new Error('artifact sink: too many artifacts for one scan');
      const id = crypto.randomUUID();
      const key = `${scanArtifactPrefix(scan.id)}/${id}.${ext}`;
      await putObject(key, data);
      own.push({ id, key });
      await db.insert(schema.artifacts).values({
        id, scanId: scan.id, orgId: scan.orgId, kind: input.kind, storageKey: key,
        contentType: contentType === 'image/jpg' ? 'image/jpeg' : contentType, bytes: data.length,
        width: input.width != null ? Math.round(input.width) : null, height: input.height != null ? Math.round(input.height) : null,
      });
      stored++;
      return { id, width: input.width, height: input.height };
    },
  };
}
