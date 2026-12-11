export interface TtlMapOptions {
  /** Hard ceiling on the number of retained entries. */
  maxEntries: number;
  /** Optional sweep interval; when omitted, expired entries are only pruned on access. */
  sweepIntervalMs?: number;
}

export interface TtlMapEntry<V> {
  value: V;
  expiresAtMs: number;
}

/**
 * A Map that bounds memory in two dimensions:
 *  - per-entry time-to-live, and
 *  - a hard maximum entry count (least-recently-used entries are evicted first).
 *
 * Long-running API processes hold per-journey state (delay history, elevation
 * profiles, shares, user accounts); without a bound those Maps grow until the
 * process is OOM-killed.
 */
export class TtlMap<V> {
  private readonly map = new Map<string, TtlMapEntry<V>>();
  private readonly maxEntries: number;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: TtlMapOptions) {
    this.maxEntries = Math.max(1, options.maxEntries);
    if (options.sweepIntervalMs && options.sweepIntervalMs > 0) {
      this.sweepTimer = setInterval(() => this.sweep(), options.sweepIntervalMs);
      // Never hold the process open just for the sweeper.
      this.sweepTimer.unref?.();
    }
  }

  get size(): number {
    return this.map.size;
  }

  has(key: string): boolean {
    const entry = this.map.get(key);
    if (!entry) return false;
    if (entry.expiresAtMs <= Date.now()) {
      this.map.delete(key);
      return false;
    }
    // Refresh recency for LRU eviction.
    this.map.delete(key);
    this.map.set(key, entry);
    return true;
  }

  get(key: string): V | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAtMs <= Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V, ttlMs: number): void {
    const expiresAtMs = Date.now() + Math.max(1, ttlMs);
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, { value, expiresAtMs });
    this.evictIfNeeded();
  }

  delete(key: string): boolean {
    return this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  /** Drop expired entries; also invoked periodically when a sweep interval was configured. */
  sweep(nowMs = Date.now()): void {
    for (const [key, entry] of this.map) {
      if (entry.expiresAtMs <= nowMs) {
        this.map.delete(key);
      }
    }
  }

  entries(): IterableIterator<[string, V]> {
    const snapshot: [string, V][] = [];
    const now = Date.now();
    for (const [key, entry] of this.map) {
      if (entry.expiresAtMs > now) snapshot.push([key, entry.value]);
    }
    return snapshot[Symbol.iterator]();
  }

  dispose(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    this.map.clear();
  }

  private evictIfNeeded(): void {
    if (this.map.size <= this.maxEntries) return;
    const overflow = this.map.size - this.maxEntries;
    let removed = 0;
    for (const key of this.map.keys()) {
      this.map.delete(key);
      if (++removed >= overflow) break;
    }
  }
}
