import { z } from 'zod';
import { ownerDb, schema } from '@/db/client';
import { rateLimit } from '@/server/rate-limit';
import { clientIpHash, handler, json, jsonError, parseBody, rejectCrossOrigin } from '../_lib/http';

const Body = z.object({
  name: z.string().trim().min(1, 'enter your name').max(120),
  email: z.email('enter a valid email address').max(254),
  company: z.string().trim().max(160).optional(),
  message: z.string().trim().min(5, 'write a short message').max(5000),
  kind: z.enum(['contact', 'demo']),
  /** Honeypot: a field people never see. Bots fill it in. */
  website: z.string().max(500).optional(),
});

const RECEIVED = 'We have received your message.';

/** POST /api/contact -> stores the message for staff (contact_messages). No email is sent. */
export const POST = handler('POST /api/contact', async (req: Request) => {
  const blocked = await rejectCrossOrigin(req);
  if (blocked) return blocked;
  const ipHash = clientIpHash(req);
  const rl = await rateLimit(`contact:ip:${ipHash}`, 5, 3600);
  if (!rl.ok) return jsonError(429, 'rate_limited', 'Too many messages. Please try again later.', { 'Retry-After': String(rl.retryAfterSec) });
  const body = await parseBody(req, Body);
  if (!body.ok) return body.response;
  const { name, email, company, message, kind, website } = body.data;
  // Honeypot filled in: answer exactly like a success, store nothing.
  if (website && website.trim()) return json({ ok: true, message: RECEIVED });
  await ownerDb().insert(schema.contactMessages).values({ kind, name, email: email.toLowerCase(), company: company || null, message, ipHash });
  return json({ ok: true, message: RECEIVED });
});
