/** Client-side POST against the API contract: 200 { ... } on success, { error: { code, message } } otherwise. */
export type PostResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; message: string; retryAfterSec: number | null };

const FALLBACK: Record<number, string> = {
  400: 'Something in the form is not right. Check the fields and try again.',
  403: 'The request was refused. Reload the page and try again.',
  413: 'The message is too long. Shorten it and try again.',
  429: 'Too many attempts. Please wait a while and try again.',
};

export async function postJson<T = unknown>(url: string, body: unknown): Promise<PostResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) });
  } catch {
    return { ok: false, status: 0, code: 'network', message: 'We could not reach the server. Check your connection and try again.', retryAfterSec: null };
  }
  let parsed: unknown = null;
  try { parsed = await res.json(); } catch { parsed = null; }
  if (res.ok && parsed && typeof parsed === 'object' && !('error' in parsed)) return { ok: true, data: parsed as T };
  const err = (parsed as { error?: { code?: unknown; message?: unknown } } | null)?.error;
  const message = typeof err?.message === 'string' && err.message.trim() ? err.message.trim().slice(0, 400) : FALLBACK[res.status] ?? 'Something went wrong on our side. Nothing was sent. Please try again in a few minutes.';
  const retry = Number(res.headers.get('retry-after'));
  return { ok: false, status: res.status, code: typeof err?.code === 'string' ? err.code : res.status >= 500 ? 'server' : 'unknown', message, retryAfterSec: Number.isFinite(retry) && retry > 0 ? retry : null };
}
