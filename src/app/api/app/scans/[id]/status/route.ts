import { getSession } from '@/server/auth';
import { getScanStatus } from '@/server/scans/service';
import { handler, json, jsonError, notFound } from '../../../../_lib/http';

/** GET /api/app/scans/[id]/status -> polling status for a scan of the signed-in user's active organization. */
export const GET = handler('GET /api/app/scans/[id]/status', async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const session = await getSession();
  if (!session) return jsonError(401, 'unauthorized', 'Sign in to continue.');
  if (!session.org) return notFound();
  const { id } = await ctx.params;
  const status = await getScanStatus({ orgId: session.org.id, scanId: id });
  return status ? json(status) : notFound();
});
