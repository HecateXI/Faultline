'use client';
/**
 * Toasts: smoked glass capsules rising 12 px from the bottom on the `liquid` spring; a success sends one soft
 * ripple into the stage. Mount <Toaster/> once (layout or page); call `toast({...})` from anywhere on the client.
 * Polite live region (errors: assertive). Auto-dismiss after 5 s, paused while hovered or focused; Escape or
 * the close button dismisses. Never use a toast as the only place an error is reported.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { emitStageEvent } from '@/components/stage/bus';
import { IconCheck, IconClose, IconInfo, IconWarning } from '@/components/icons';
import { useReducedMotion } from '@/components/ui/motion';

export type ToastTone = 'info' | 'success' | 'error';
export interface ToastInput { title: string; description?: string; tone?: ToastTone; duration?: number }
interface ToastItem extends Required<Pick<ToastInput, 'title' | 'tone' | 'duration'>> { id: number; description?: string; leaving?: boolean }

let items: ToastItem[] = [];
let seq = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function toast(input: ToastInput): number {
  const t: ToastItem = { id: ++seq, title: input.title, description: input.description, tone: input.tone ?? 'info', duration: input.duration ?? 5000 };
  items = [...items.slice(-3), t];
  emit();
  return t.id;
}
export function dismissToast(id: number) {
  items = items.map((t) => (t.id === id ? { ...t, leaving: true } : t));
  emit();
  window.setTimeout(() => { items = items.filter((t) => t.id !== id); emit(); }, 240);
}

const EMPTY: ToastItem[] = [];
export function Toaster() {
  const list = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => items, () => EMPTY);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  if (!host) return null;
  return createPortal(
    <div className="gtoaster" role="region" aria-label="Notifications">
      {list.map((t) => <ToastView key={t.id} t={t} />)}
    </div>,
    host,
  );
}

function ToastView({ t }: { t: ToastItem }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const paused = useRef(false);
  useEffect(() => {
    if (t.tone === 'success' && !reduced && ref.current) {
      const r = ref.current.getBoundingClientRect();
      emitStageEvent('ui:ripple', { x: r.left + 24, y: r.top + r.height / 2, strength: 0.6, tone: 'pass' });
    }
    let left = t.duration; let last = performance.now();
    const iv = window.setInterval(() => {
      const now = performance.now();
      if (!paused.current) left -= now - last;
      last = now;
      if (left <= 0) { window.clearInterval(iv); dismissToast(t.id); }
    }, 200);
    return () => window.clearInterval(iv);
  }, [t.id, t.duration, t.tone, reduced]);
  const Mark = t.tone === 'success' ? IconCheck : t.tone === 'error' ? IconWarning : IconInfo;
  return (
    <div
      ref={ref}
      className="gtoast lg lg-smoke"
      data-tone={t.tone}
      data-leaving={t.leaving ? '' : undefined}
      role={t.tone === 'error' ? 'alert' : 'status'}
      aria-live={t.tone === 'error' ? 'assertive' : 'polite'}
      onPointerEnter={() => { paused.current = true; }}
      onPointerLeave={() => { paused.current = false; }}
      onFocus={() => { paused.current = true; }}
      onBlur={() => { paused.current = false; }}
      onKeyDown={(e) => { if (e.key === 'Escape') dismissToast(t.id); }}
    >
      <span className="gtoast-mark" aria-hidden="true"><Mark size={18} /></span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="gtoast-title">{t.title}</p>
        {t.description && <p className="gtoast-desc">{t.description}</p>}
      </div>
      <button type="button" aria-label="Dismiss notification" onClick={() => dismissToast(t.id)} className="-my-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-lg-ink-smoke/70 transition-colors hover:bg-white/10 hover:text-lg-ink-smoke focus-visible:outline-2 focus-visible:outline-(--focus) pointer-coarse:size-11">
        <IconClose size={16} />
      </button>
    </div>
  );
}
