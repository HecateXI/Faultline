import { z } from 'zod';
import { createFreeScan } from '@/server/scans/service';
import { clientIpHash, handler, json, jsonError, parseBody, rejectCrossOrigin } from '../_lib/http';

const Body = z.object({ url: z.string().trim().min(1, 'enter a website address').max(2048) });
const STATUS = { invalid_url: 400, forbidden_target: 400, opted_out: 403, rate_limited: 429 } as const;

/** POST /api/scan { url } -> { token, reused } : start (or reuse) an anonymous free scan. */
export const POST = handler('POST /api/scan', async (req: Request) => {
  const blocked = await rejectCrossOrigin(req);
  if (blocked) return blocked;
  const body = await parseBody(req, Body);
  if (!body.ok) return body.response;
  const res = await createFreeScan({ url: body.data.url, ipHash: clientIpHash(req) });
  if (res.ok) return json({ token: res.token, reused: res.reused });
  return jsonError(STATUS[res.code], res.code, res.message, res.retryAfterSec ? { 'Retry-After': String(res.retryAfterSec) } : {});
});
