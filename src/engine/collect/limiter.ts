/**
 * Politeness scheduler: at most `perHost` simultaneous requests per host, `global` overall, and at least
 * `delayMs(host)` between the START of two requests to the same host.
 */
export class HostLimiter {
  private active = new Map<string, number>();
  private nextAt = new Map<string, number>();
  private globalActive = 0;
  private waiters = new Set<() => void>();

  constructor(private readonly perHost: number, private readonly global: number, private readonly delayMs: (host: string) => number) {}

  async acquire(host: string, signal?: AbortSignal): Promise<() => void> {
    for (;;) {
      if (signal?.aborted) throw abortError(signal);
      const now = Date.now();
      const running = this.active.get(host) ?? 0;
      const next = this.nextAt.get(host) ?? 0;
      if (running < this.perHost && this.globalActive < this.global && now >= next) {
        this.active.set(host, running + 1);
        this.globalActive++;
        this.nextAt.set(host, now + Math.max(0, this.delayMs(host)));
        let released = false;
        return () => {
          if (released) return;
          released = true;
          this.active.set(host, Math.max(0, (this.active.get(host) ?? 1) - 1));
          this.globalActive = Math.max(0, this.globalActive - 1);
          for (const wake of [...this.waiters]) wake();
        };
      }
      await new Promise<void>((resolve) => {
        const done = () => { clearTimeout(timer); this.waiters.delete(done); signal?.removeEventListener('abort', done); resolve(); };
        const timer = setTimeout(done, now < next ? next - now + 1 : 1000);
        this.waiters.add(done);
        signal?.addEventListener('abort', done, { once: true });
      });
    }
  }

  async run<T>(host: string, fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    const release = await this.acquire(host, signal);
    try { return await fn(); } finally { release(); }
  }
}

export function abortError(signal?: AbortSignal): Error {
  const reason = signal?.reason;
  if (reason instanceof Error) return reason;
  const e = new Error(typeof reason === 'string' ? reason : 'The scan was aborted');
  e.name = 'AbortError';
  return e;
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}
