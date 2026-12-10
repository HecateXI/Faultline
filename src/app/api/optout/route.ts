import { z } from 'zod';
import { ownerDb, schema } from '@/db/client';
import { forbiddenHostnameReason } from '@/engine/safety/url';
import { rateLimit } from '@/server/rate-limit';
import { clientIpHash, handler, json, jsonError, parseBody, rejectCrossOrigin } from '../_lib/http';

const Body = z.object({
  hostname: z.string().trim().min(3).max(300),
  email: z.email('enter a valid email address').max(254),
  reason: z.string().trim().max(2000).optional(),
});

/**
 * "https://www.Example.com/path" -> "www.example.com"; null when it is not a public-looking domain name
 * (private or loopback addresses, "localhost", reserved suffixes such as .local are refused: we never scan those).
 */
function toHostname(input: string): string | null {
  const host = input.toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/^[^@]*@/, '').replace(/:\d+$/, '').replace(/\.$/, '');
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host) || host.length > 253) return null;
  return forbiddenHostnameReason(host) ? null : host;
}

/**
 * POST /api/optout { hostname, email, reason? } -> records an opt-out REQUEST. An anonymous request does not
 * block a domain by itself (anyone could block anyone); staff confirm it. robots.txt is always honoured regardless.
 */
export const POST = handler('POST /api/optout', async (req: Request) => {
  const blocked = await rejectCrossOrigin(req);
  if (blocked) return blocked;
  const ipHash = clientIpHash(req);
  const rl = await rateLimit(`optout:ip:${ipHash}`, 5, 3600);
  if (!rl.ok) return jsonError(429, 'rate_limited', 'Too many requests. Please try again later.', { 'Retry-After': String(rl.retryAfterSec) });
  const body = await parseBody(req, Body);
  if (!body.ok) return body.response;
  const hostname = toHostname(body.data.hostname);
  if (!hostname) return jsonError(400, 'invalid_request', 'Enter the domain name of the website, for example example.com.');
  await ownerDb().insert(schema.scanOptoutRequests).values({ hostname, email: body.data.email.toLowerCase(), reason: body.data.reason || null, ipHash });
  return json({
    ok: true,
    message: 'We have received your request. We review opt-out requests by hand and will confirm by email once the domain is excluded. Our scanner always follows robots.txt in the meantime.',
  });
});
