import { BRAND } from '@/lib/brand';
import { getSession, hasRole } from '@/server/auth';
import { audit } from '@/server/audit';
import { rateLimit } from '@/server/rate-limit';
import { exportOrgData } from '@/server/scans/privacy';
import { handler, jsonError, notFound } from '../../_lib/http';

/** GET /api/app/export -> everything stored for the active organization, as a JSON download. Owner only. */
export const GET = handler('GET /api/app/export', async () => {
  const session = await getSession();
  if (!session) return jsonError(401, 'unauthorized', 'Sign in to continue.');
  if (!session.org) return notFound();
  if (!hasRole(session.org.role, 'owner')) return jsonError(403, 'forbidden', 'Only an owner of the organization can export its data.');
  const rl = await rateLimit(`export:org:${session.org.id}`, 10, 3600);
  if (!rl.ok) return jsonError(429, 'rate_limited', 'Too many exports. Please try again later.', { 'Retry-After': String(rl.retryAfterSec) });
  const data = await exportOrgData(session.org.id);
  if (!data) return notFound();
  await audit({ orgId: session.org.id, userId: session.user.id, action: 'org.export', targetType: 'organization', targetId: session.org.id });
  const filename = `${BRAND.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-export-${session.org.slug.replace(/[^a-z0-9-]/g, '')}-${new Date().toISOString().slice(0, 10)}.json`;
  return new Response(JSON.stringify(data, null, 2), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
});
