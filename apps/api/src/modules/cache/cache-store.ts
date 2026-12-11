interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
  staleUntilMs: number;
}

export interface MemoryCacheStoreOptions {
  /** Hard ceiling on retained keys; least-recently-used entries are evicted first. */
  maxEntries?: number;
  /** Periodic sweep for expired entries. */
  sweepIntervalMs?: number;
}

export class MemoryCacheStore {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly maxEntries: number;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: MemoryCacheStoreOptions = {}) {
    this.maxEntries = Math.max(1, options.maxEntries ?? 1000);
    const sweepIntervalMs = options.sweepIntervalMs ?? 60_000;
    if (sweepIntervalMs > 0) {
      this.sweepTimer = setInterval(() => this.sweep(), sweepIntervalMs);
      // Do not keep the event loop alive purely for cache maintenance.
      this.sweepTimer.unref?.();
    }
  }

  get size(): number {
    return this.store.size;
  }

  get<T>(key: string): { value: T; state: "hit" | "stale" } | null {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;
    const now = Date.now();
    if (now <= entry.expiresAtMs) {
      // Refresh insertion order so the LRU eviction keeps hot keys.
      this.store.delete(key);
      this.store.set(key, entry);
      return { value: entry.value, state: "hit" };
    }
    if (now <= entry.staleUntilMs) {
      return { value: entry.value, state: "stale" };
    }
    this.store.delete(key);
    return null;
  }

  set<T>(key: string, value: T, ttlMs: number, staleTtlMs = ttlMs * 4): void {
    const now = Date.now();
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, {
      value,
      expiresAtMs: now + ttlMs,
      staleUntilMs: now + staleTtlMs,
    });
    if (this.store.size > this.maxEntries) {
      const overflow = this.store.size - this.maxEntries;
      let removed = 0;
      for (const oldestKey of this.store.keys()) {
        this.store.delete(oldestKey);
        if (++removed >= overflow) break;
      }
    }
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  /** Drop entries whose stale window has also elapsed. */
  sweep(nowMs = Date.now()): void {
    for (const [key, entry] of this.store) {
      if (nowMs > entry.staleUntilMs) {
        this.store.delete(key);
      }
    }
  }

  dispose(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    this.store.clear();
  }
}
