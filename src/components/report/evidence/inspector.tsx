'use client';
/**
 * Evidence inspector: the finding's screenshots in a neutral frame with the highlighted region outlined, zoom and
 * pan (drag, pinch on touch screens, ctrl/trackpad pinch, double-click, keyboard), a desktop/phone switch when both
 * exist, and a full-screen view that puts the two side by side.
 *
 * The first frame is computed by the same pure function on the server (shots.ts), so the crop is right before
 * hydration, without JavaScript and in print. Images come only from /api/artifacts (same origin).
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { IconClose, IconDesktop, IconMobile, IconPlus, IconSearch } from '@/components/icons';
import { cn } from '@/lib/cn';
import { clampView, frameAspect, frameInCanvas, initialView, type Shot, type View } from './shots';

const label = (s: Shot) => (s.kind === 'element' ? 'Close-up' : s.viewport === 'mobile' ? 'Phone' : 'Desktop');

export function EvidenceInspector({ shots, srcBase, path, title, print = false }: { shots: Shot[]; srcBase: { token: string | null }; path: string; title: string; print?: boolean }) {
  const [active, setActive] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tabsId = useId();
  if (!shots.length) return null;
  const shot = shots[Math.min(active, shots.length - 1)];
  const src = (s: Shot) => `/api/artifacts/${encodeURIComponent(s.artifactId)}${srcBase.token ? `?t=${encodeURIComponent(srcBase.token)}` : ''}`;

  // Print layout (PDF export): every screenshot, stacked, loaded eagerly, without controls.
  if (print) {
    return (
      <div className="fl-inspector space-y-4">
        {shots.map((s) => (
          <div key={s.key} className="fl-avoid-break">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-[560] text-ink-2">
              {s.kind === 'element' ? <IconSearch size={14} /> : s.viewport === 'mobile' ? <IconMobile size={14} /> : <IconDesktop size={14} />}{label(s)}
              {s.context && <span className="font-normal text-ink-3">· for comparison</span>}
            </p>
            <ShotViewport shot={s} src={src(s)} path={path} eager />
          </div>
        ))}
      </div>
    );
  }
  const pageShots = shots.filter((s) => s.kind === 'page');
  const compare = pageShots.some((s) => s.viewport === 'desktop') && pageShots.some((s) => s.viewport === 'mobile');

  const open = () => { const d = dialogRef.current; if (d && !d.open) d.showModal(); };

  return (
    <div className="fl-inspector">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {shots.length > 1 ? (
          <div role="tablist" aria-label="Screenshots" className="flex flex-wrap gap-1">
            {shots.map((s, i) => (
              <button
                key={s.key} type="button" role="tab" id={`${tabsId}-t${i}`} aria-selected={i === active} aria-controls={`${tabsId}-p`}
                onClick={() => setActive(i)}
                className={cn('inline-flex h-11 items-center gap-1.5 rounded-sm border px-2.5 text-xs font-[560] transition-colors duration-(--dur-quick) md:h-8',
                  i === active ? 'border-ink bg-surface text-ink' : 'border-transparent text-ink-2 hover:bg-surface-2 hover:text-ink')}
              >
                {s.kind === 'element' ? <IconSearch size={14} /> : s.viewport === 'mobile' ? <IconMobile size={14} /> : <IconDesktop size={14} />}
                {label(s)}
                {s.mark && <span className="size-1.5 bg-critical" aria-hidden="true" />}
                <span className="sr-only">{s.mark ? ', marked area' : s.context ? ', for comparison' : ''}</span>
              </button>
            ))}
          </div>
        ) : <span className="text-xs font-[560] text-ink-2">{label(shot)}</span>}
        <button type="button" onClick={open} className="fl-no-print inline-flex h-11 items-center gap-1.5 rounded-sm px-2 text-xs font-[560] text-ink-2 hover:bg-surface-2 hover:text-ink md:h-8">
          <IconPlus size={14} />{compare ? 'Compare full screen' : 'Full screen'}
        </button>
      </div>

      <div id={`${tabsId}-p`} role={shots.length > 1 ? 'tabpanel' : undefined} aria-labelledby={shots.length > 1 ? `${tabsId}-t${active}` : undefined} className="mt-2">
        <ShotViewport key={shot.key} shot={shot} src={src(shot)} path={path} />
      </div>

      <dialog ref={dialogRef} className="fl-dialog" aria-label={`Evidence: ${title}`} onClick={(e) => { if (e.target === dialogRef.current) dialogRef.current?.close(); }}>
        <DialogBody shots={compare ? pageShots : [shot]} src={src} path={path} title={title} onClose={() => dialogRef.current?.close()} />
      </dialog>
    </div>
  );
}

function DialogBody({ shots, src, path, title, onClose }: { shots: Shot[]; src: (s: Shot) => string; path: string; title: string; onClose: () => void }) {
  const ordered = [...shots].sort((a, b) => (a.viewport === b.viewport ? 0 : a.viewport === 'desktop' ? -1 : 1));
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-4 border-b border-line px-4 py-3 md:px-6">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{title}</p>
          <p className="diag truncate text-ink-3">{path}</p>
        </div>
        <button type="button" onClick={onClose} autoFocus className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-2 hover:bg-surface-2 hover:text-ink md:size-9" aria-label="Close">
          <IconClose size={18} />
        </button>
      </div>
      <div className={cn('grid min-h-0 flex-1 gap-4 overflow-auto p-4 md:p-6', ordered.length > 1 && 'md:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)]')}>
        {ordered.map((s) => (
          <div key={s.key} className="min-w-0">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-[560] text-ink-2">
              {s.viewport === 'mobile' ? <IconMobile size={14} /> : <IconDesktop size={14} />}{label(s)}
              {s.context && <span className="font-normal text-ink-3">· for comparison</span>}
            </p>
            <ShotViewport shot={s} src={src(s)} path={path} large />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ one zoomable frame */

export function ShotViewport({ shot, src, path, large = false, eager = false }: { shot: Shot; src: string; path: string; large?: boolean; eager?: boolean }) {
  const aspect = frameAspect(shot, large);
  const F = frameInCanvas(aspect, shot);
  const first = useMemo(() => initialView(shot, aspect), [shot, aspect]);
  const [view, setView] = useState<View>(first);
  const [animate, setAnimate] = useState(false);
  const [dragging, setDragging] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const set = useCallback((v: View, anim: boolean) => { setAnimate(anim); setView(clampView(v, F)); }, [F]);
  /** Zoom to `z` keeping the frame point (px, py) (fractions of the frame width/height) fixed. */
  const zoomAt = useCallback((fx: number, fy: number, z: number, anim: boolean) => {
    const v = viewRef.current;
    const px = fx, py = fy * F; // frame fractions -> canvas units
    const u = (px - v.x) / v.z, w = (py - v.y) / v.z;
    set({ z, x: px - u * z, y: py - w * z }, anim);
  }, [F, set]);

  // ctrl + wheel (and trackpad pinch) zooms; a plain wheel scrolls the page as usual.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, viewRef.current.z * Math.exp(-e.deltaY * 0.01), false);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y) };
    }
    // Touch at zoom 1 leaves vertical swipes to the page (touch-action: pan-y); mouse and zoomed touch pan here.
    if (e.pointerType === 'mouse' || viewRef.current.z > 1.001 || pointers.current.size === 2) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }
  };
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const el = frameRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = ((a.x + b.x) / 2 - r.left) / r.width, my = ((a.y + b.y) / 2 - r.top) / r.height;
      if (pinch.current.d > 0) zoomAt(mx, my, viewRef.current.z * (d / pinch.current.d), false);
      pinch.current.d = d;
      return;
    }
    if (!dragging) return;
    const v = viewRef.current;
    const dx = (e.clientX - prev.x) / r.width;
    const dy = ((e.clientY - prev.y) / r.height) * F;
    set({ z: v.z, x: v.x + dx, y: v.y + dy }, false);
  };
  const endPointer = (e: RPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) setDragging(false);
  };

  const step = (dx: number, dy: number) => { const v = viewRef.current; set({ z: v.z, x: v.x + dx, y: v.y + dy * F }, true); };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key;
    if (k === 'ArrowLeft') step(0.12, 0);
    else if (k === 'ArrowRight') step(-0.12, 0);
    else if (k === 'ArrowUp') step(0, 0.12);
    else if (k === 'ArrowDown') step(0, -0.12);
    else if (k === '+' || k === '=') zoomAt(0.5, 0.5, viewRef.current.z * 1.4, true);
    else if (k === '-' || k === '_') zoomAt(0.5, 0.5, viewRef.current.z / 1.4, true);
    else if (k === '0') set(first, true);
    else return;
    e.preventDefault();
  };

  const zoomed = view.z > 1.001;
  const thumbH = Math.min(1, F / view.z);
  const thumbTop = Math.min(1 - thumbH, Math.max(0, -view.y / view.z));
  const where = shot.viewport === 'mobile' ? 'a phone-sized screen' : 'a desktop screen';

  return (
    <figure className="fl-evidence-frame m-0">
      <div
        ref={frameRef} tabIndex={0} role="group"
        aria-label={`Screenshot of ${path} on ${where}${shot.mark ? ', with the problem area outlined' : ''}. Arrow keys move, plus and minus zoom, 0 resets.`}
        aria-roledescription="zoomable image"
        className={cn('fl-shot rounded-md border border-line', shot.viewport === 'mobile' && shot.kind === 'page' && !large && 'mx-auto max-w-[19rem]')}
        style={{ aspectRatio: String(aspect), ...(large ? { maxWidth: `calc((100dvh - 13rem) * ${aspect.toFixed(4)})`, marginInline: 'auto' } : null) }}
        data-vp={shot.kind === 'element' ? 'element' : shot.viewport}
        data-zoomed={zoomed ? '' : undefined} data-dragging={dragging ? '' : undefined} data-anim={animate ? '' : undefined}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endPointer} onPointerCancel={endPointer}
        onDoubleClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (view.z < 2) zoomAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, 2.5, true); else set(first, true); }}
        onKeyDown={onKey}
      >
        <div className="fl-shot-canvas" style={{ aspectRatio: `${shot.imgW} / ${shot.imgH}`, transform: `translate(${(view.x * 100).toFixed(3)}%, ${(view.y * 100).toFixed(3)}%) scale(${view.z.toFixed(4)})` }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- streamed evidence, sized by the canvas */}
          <img src={src} alt="" width={shot.imgW} height={shot.imgH} loading={eager ? 'eager' : 'lazy'} decoding={eager ? 'sync' : 'async'} draggable={false} referrerPolicy="no-referrer" />
          {shot.mark && (
            <span className="fl-shot-mark" style={{ left: `${shot.mark.x * 100}%`, top: `${shot.mark.y * 100}%`, width: `${shot.mark.w * 100}%`, height: `${shot.mark.h * 100}%` }} />
          )}
        </div>
        {shot.kind === 'page' && thumbH < 0.999 && (
          <span className="fl-shot-track" aria-hidden="true"><span className="fl-shot-thumb" style={{ top: `${thumbTop * 100}%`, height: `${thumbH * 100}%` }} /></span>
        )}
      </div>
      <div className="fl-no-print mt-2 flex items-center justify-between gap-3">
        <figcaption className="min-w-0 text-xs text-ink-2">
          <span className="text-ink">{shot.caption}</span>
          {shot.markOutside && <span className="text-ink-3"> The marked area lies below the part of the page we captured.</span>}
        </figcaption>
        <div className="flex shrink-0 items-center gap-0.5" aria-label="Zoom">
          <ZoomButton label="Zoom out" disabled={view.z <= 1.001} onClick={() => zoomAt(0.5, 0.5, view.z / 1.5, true)}>−</ZoomButton>
          <span className="diag w-10 text-center" aria-live="off">{Math.round(view.z * 100)}%</span>
          <ZoomButton label="Zoom in" disabled={view.z >= 4.99} onClick={() => zoomAt(0.5, 0.5, view.z * 1.5, true)}>+</ZoomButton>
          <ZoomButton label="Reset view" onClick={() => set(first, true)}><span className="text-[11px] font-[560]">Fit</span></ZoomButton>
        </div>
      </div>
      <figcaption className="hidden text-xs text-ink-2 print:block">{shot.caption}</figcaption>
    </figure>
  );
}

function ZoomButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className="relative inline-flex size-11 items-center justify-center rounded-sm text-md text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-35 md:size-8">
      {children}
    </button>
  );
}
