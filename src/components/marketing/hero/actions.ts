'use server';
/**
 * No-JavaScript path of the hero scanner. With JavaScript the form posts JSON to POST /api/scan (and this
 * action never runs: the submit handler prevents it). Without JavaScript, or before hydration, the browser
 * submits the form natively and React routes it here. Same service, same rate limits, same messages.
 */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { hashIp } from '@/server/crypto';
import { createFreeScan } from '@/server/scans/service';
import { SERVER_MESSAGE, waitText, type ScanErrorCode } from './url';

export type HeroScanActionState =
  | { status: 'idle' }
  | { status: 'error'; code: ScanErrorCode; message: string; retryAfterSec: number | null; value: string };

export async function startScanAction(_prev: HeroScanActionState, form: FormData): Promise<HeroScanActionState> {
  const value = String(form.get('url') ?? '').trim().slice(0, 2048);
  if (!value) return { status: 'error', code: 'client', message: 'Enter your website address, for example yourbusiness.com.', retryAfterSec: null, value };
  let token: string;
  try {
    const h = await headers();
    const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    const res = await createFreeScan({ url: value, ipHash: hashIp(ip.slice(0, 64)) });
    if (!res.ok) {
      const wait = res.code === 'rate_limited' ? waitText(res.retryAfterSec) : null;
      return { status: 'error', code: res.code, message: wait ? `${res.message} ${wait}` : res.message, retryAfterSec: res.retryAfterSec ?? null, value };
    }
    token = res.token;
  } catch (e) {
    console.error('[hero] startScanAction failed', e);
    return { status: 'error', code: 'server', message: SERVER_MESSAGE, retryAfterSec: null, value };
  }
  redirect(`/r/${encodeURIComponent(token)}`);
}
