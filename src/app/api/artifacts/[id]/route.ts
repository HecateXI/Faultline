import { and, eq } from 'drizzle-orm';
import { schema } from '@/db/client';
import { resolveShareToken, withOrg, withScanScope } from '@/db/tenant';
import type { Artifact } from '@/db/schema';
import { BRAND } from '@/lib/brand';
import { getSession } from '@/server/auth';
import { ARTIFACT_CONTENT_TYPES } from '@/server/scans/artifact-sink';
import { isUuid } from '@/server/scans/service';
import { getObject } from '@/server/storage';
import { handler, notFound } from '../../_lib/http';

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const FILE_PREFIX = BRAND.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/**
 * GET /api/artifacts/[id]?t=<shareToken> -> the stored image, when the share token resolves to the artifact's
 * scan OR the signed-in user's active organization owns it. Anything else is a plain 404 (existence is never revealed).
 */
export const GET = handler('GET /api/artifacts/[id]', async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return notFound();
  const token = new URL(req.url).searchParams.get('t');

  let artifact: Artifact | null = null;
  if (token) {
    const resolved = await resolveShareToken(token);
    if (resolved) {
      artifact = await withScanScope(resolved.orgId, async (tx) => {
        const [a] = await tx.select().from(schema.artifacts).where(and(eq(schema.artifacts.id, id), eq(schema.artifacts.scanId, resolved.scanId))).limit(1);
        return a ?? null;
      });
    }
  }
  if (!artifact) {
    const session = await getSession();
    if (session?.org) {
      const orgId = session.org.id;
      artifact = await withOrg(orgId, session.user.id, async (tx) => {
        const [a] = await tx.select().from(schema.artifacts).where(and(eq(schema.artifacts.id, id), eq(schema.artifacts.orgId, orgId))).limit(1);
        return a ?? null;
      });
    }
  }
  if (!artifact || !(ARTIFACT_CONTENT_TYPES as readonly string[]).includes(artifact.contentType)) return notFound();
  const data = await getObject(artifact.storageKey);
  if (!data) return notFound();
  return new Response(new Uint8Array(data), {
    status: 200,
    headers: {
      'Content-Type': artifact.contentType,
      'Content-Length': String(data.length),
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `inline; filename="${FILE_PREFIX}-${artifact.id}.${EXT[artifact.contentType]}"`,
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Robots-Tag': 'noindex',
    },
  });
});
