import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryCacheStore } from "../cache-store.js";

describe("MemoryCacheStore", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns hit then stale then null across the TTL windows", () => {
    const store = new MemoryCacheStore({ sweepIntervalMs: 0 });
    store.set("k", { value: 1 }, 1000, 5000);
    expect(store.get<{ value: number }>("k")?.state).toBe("hit");
    vi.advanceTimersByTime(1500);
    expect(store.get<{ value: number }>("k")?.state).toBe("stale");
    vi.advanceTimersByTime(4000);
    expect(store.get("k")).toBeNull();
    store.dispose();
  });

  it("evicts the least recently used key when full", () => {
    const store = new MemoryCacheStore({ maxEntries: 2, sweepIntervalMs: 0 });
    store.set("a", 1, 10_000);
    store.set("b", 2, 10_000);
    // Refresh "a" so "b" is the oldest.
    expect(store.get("a")?.value).toBe(1);
    store.set("c", 3, 10_000);
    expect(store.size).toBe(2);
    expect(store.get("a")?.value).toBe(1);
    expect(store.get("b")).toBeNull();
    store.dispose();
  });

  it("sweeps entries whose stale window elapsed", () => {
    const store = new MemoryCacheStore({ sweepIntervalMs: 0 });
    store.set("a", 1, 100, 200);
    store.set("b", 2, 10_000);
    vi.advanceTimersByTime(300);
    store.sweep();
    expect(store.get("a")).toBeNull();
    expect(store.size).toBe(1);
    store.dispose();
  });

  it("delete removes a key immediately", () => {
    const store = new MemoryCacheStore({ sweepIntervalMs: 0 });
    store.set("k", "v", 10_000);
    store.delete("k");
    expect(store.get("k")).toBeNull();
    store.dispose();
  });
});
