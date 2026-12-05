interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
  staleUntilMs: number;
}

export class MemoryCacheStore {
  private readonly store = new Map<string, CacheEntry<unknown>>();

  get<T>(key: string): { value: T; state: "hit" | "stale" } | null {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;
    const now = Date.now();
    if (now <= entry.expiresAtMs) {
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
    this.store.set(key, {
      value,
      expiresAtMs: now + ttlMs,
      staleUntilMs: now + staleTtlMs,
    });
  }

  delete(key: string): void {
    this.store.delete(key);
  }
}
