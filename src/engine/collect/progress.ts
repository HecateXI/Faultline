import type { ProgressEvent, ScanPhase, ScanProgress } from '../types';

const MAX_EVENTS = 30;
const MIN_INTERVAL_MS = 340; // at most ~3 calls per second

/**
 * Progress reporting for a scan: percent never goes backwards, the newest ~30 events are kept, and calls
 * to the consumer are throttled (the latest state is always delivered, trailing). Consumer errors are
 * swallowed: progress must never break a scan.
 */
export class ProgressReporter {
  private state: ScanProgress = { phase: 'preflight', message: 'Starting', percent: 0, pagesVisited: 0, pagesPlanned: 0, events: [] };
  private lastEmit = 0;
  private timer: NodeJS.Timeout | null = null;
  private closed = false;

  constructor(private readonly consumer?: (p: ScanProgress) => void | Promise<void>, private readonly now: () => number = Date.now) {}

  get current(): ScanProgress { return { ...this.state, events: [...this.state.events] }; }

  update(patch: Partial<Omit<ScanProgress, 'events'>> & { phase?: ScanPhase }, event?: { kind?: ProgressEvent['kind']; text: string }): void {
    if (this.closed) return;
    const phaseChanged = patch.phase !== undefined && patch.phase !== this.state.phase;
    const percent = patch.percent === undefined ? this.state.percent : Math.max(this.state.percent, Math.min(100, Math.round(patch.percent)));
    this.state = { ...this.state, ...patch, percent, events: this.state.events };
    if (event) this.pushEvent(event.kind ?? 'info', event.text);
    // A phase change is delivered at once (a handful per scan), so a short phase is never coalesced away.
    if (phaseChanged && this.consumer) {
      if (this.timer) { clearTimeout(this.timer); this.timer = null; }
      this.emit();
      return;
    }
    this.schedule();
  }

  event(text: string, kind: ProgressEvent['kind'] = 'info'): void {
    if (this.closed) return;
    this.pushEvent(kind, text);
    this.schedule();
  }

  private pushEvent(kind: ProgressEvent['kind'], text: string): void {
    const clean = text.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 200);
    if (!clean) return;
    this.state.events = [...this.state.events, { at: new Date(this.now()).toISOString(), kind, text: clean }].slice(-MAX_EVENTS);
  }

  private schedule(): void {
    if (!this.consumer || this.closed) return;
    const wait = MIN_INTERVAL_MS - (this.now() - this.lastEmit);
    if (wait <= 0) { this.emit(); return; }
    if (!this.timer) this.timer = setTimeout(() => { this.timer = null; this.emit(); }, wait);
  }

  private emit(): void {
    if (!this.consumer) return;
    this.lastEmit = this.now();
    const snapshot = this.current;
    try { void Promise.resolve(this.consumer(snapshot)).catch(() => undefined); } catch { /* consumer threw synchronously */ }
  }

  /** Deliver the final state immediately and stop. */
  close(final?: Partial<Omit<ScanProgress, 'events'>>, event?: { kind?: ProgressEvent['kind']; text: string }): void {
    if (this.closed) return;
    if (final || event) {
      const percent = final?.percent === undefined ? this.state.percent : Math.max(this.state.percent, Math.min(100, Math.round(final.percent)));
      this.state = { ...this.state, ...final, percent, events: this.state.events };
      if (event) this.pushEvent(event.kind ?? 'info', event.text);
    }
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.emit();
    this.closed = true;
  }
}
