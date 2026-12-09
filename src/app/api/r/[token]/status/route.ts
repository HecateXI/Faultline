import { resolveShareToken } from '@/db/tenant';
import { getScanStatus } from '@/server/scans/service';
import { handler, json, notFound } from '../../../_lib/http';

/** GET /api/r/[token]/status -> polling status for a shared report. */
export const GET = handler('GET /api/r/[token]/status', async (_req: Request, ctx: { params: Promise<{ token: string }> }) => {
  const { token } = await ctx.params;
  const resolved = await resolveShareToken(token);
  if (!resolved) return notFound('This report link does not exist or has expired.');
  const status = await getScanStatus({ orgId: resolved.orgId, scanId: resolved.scanId });
  if (!status) return notFound('This report link does not exist or has expired.');
  return json(status, { headers: { 'X-Robots-Tag': 'noindex' } });
});
