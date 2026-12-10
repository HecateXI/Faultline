import 'server-only';
import { z } from 'zod';
import { assertSameOrigin, AuthError } from '@/server/auth';
import { hashIp } from '@/server/crypto';

export type ApiErrorBody = { error: { code: string; message: string } };

export function jsonError(status: number, code: string, message: string, headers: Record<string, string> = {}): Response {
  return Response.json({ error: { code, message } } satisfies ApiErrorBody, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}
export function json(data: unknown, init: { status?: number; headers?: Record<string, string> } = {}): Response {
  return Response.json(data, { status: init.status ?? 200, headers: { 'Cache-Control': 'no-store', ...init.headers } });
}
export const notFound = (message = 'Not found.') => jsonError(404, 'not_found', message);

/**
 * Pseudonymised client address: first hop of x-forwarded-for, else a constant marker (local development,
 * or a deployment without a proxy header: all such clients then share one rate-limit bucket).
 */
export function clientIpHash(req: Request): string {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  return hashIp(ip.slice(0, 64))!;
}

/** Same-origin guard for state-changing handlers. Returns an error response, or null when fine. */
export async function rejectCrossOrigin(req: Request): Promise<Response | null> {
  try { await assertSameOrigin(req); return null; } catch (e) {
    if (e instanceof AuthError || e instanceof TypeError) return jsonError(403, 'forbidden', 'Cross-origin request rejected.');
    throw e;
  }
}

/** Parse and validate a JSON body (size-capped). */
export async function parseBody<S extends z.ZodType>(req: Request, schema: S, maxBytes = 20_000): Promise<{ ok: true; data: z.infer<S> } | { ok: false; response: Response }> {
  let raw: string;
  try { raw = await req.text(); } catch { return { ok: false, response: jsonError(400, 'invalid_request', 'The request could not be read.') }; }
  if (raw.length > maxBytes) return { ok: false, response: jsonError(413, 'too_large', 'The request is too large.') };
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return { ok: false, response: jsonError(400, 'invalid_request', 'The request must be valid JSON.') }; }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const field = first?.path.length ? String(first.path[0]) : null;
    // Missing or wrong-typed fields get a plain sentence instead of the validator's technical wording.
    const message = !field ? 'The request is not valid.'
      : first.code === 'invalid_type' ? `Please fill in the "${field}" field.`
      : `Please check the "${field}" field: ${first.message}`;
    return { ok: false, response: jsonError(400, 'invalid_request', message) };
  }
  return { ok: true, data: parsed.data };
}

/** Wrap a handler so unexpected errors become a generic JSON 500 (details go to the server log only). */
export function handler<A extends unknown[]>(name: string, fn: (...args: A) => Promise<Response>): (...args: A) => Promise<Response> {
  return async (...args: A) => {
    try { return await fn(...args); } catch (e) {
      console.error(`[api] ${name} failed`, e);
      return jsonError(500, 'internal_error', 'Something went wrong on our side. Please try again.');
    }
  };
}
