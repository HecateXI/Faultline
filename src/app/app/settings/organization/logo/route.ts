import { getSession } from '@/server/auth';
import { getOrgLogo } from '@/server/queries/org';

/**
 * GET /app/settings/organization/logo -> the active organization's report logo, for its signed-in members only.
 * The type comes from the stored bytes (PNG/JPEG magic), never from user input; anything else is a plain 404.
 */
export async function GET(): Promise<Response> {
  const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });
  try {
    const s = await getSession();
    if (!s?.org) return notFound();
    const logo = await getOrgLogo({ orgId: s.org.id, userId: s.user.id });
    if (!logo) return notFound();
    return new Response(new Uint8Array(logo.data), {
      status: 200,
      headers: {
        'Content-Type': logo.type, 'Content-Length': String(logo.data.length), 'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'X-Robots-Tag': 'noindex',
      },
    });
  } catch (e) {
    console.error('[app] logo route failed', e);
    return notFound();
  }
}
