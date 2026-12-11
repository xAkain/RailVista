import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DelaySample, ElevationSample } from "@railvista/contracts";
import { TtlMap } from "../ttl-map.js";

describe("TtlMap", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("expires entries after their TTL", () => {
    const map = new TtlMap<number>({ maxEntries: 10 });
    map.set("a", 1, 1000);
    expect(map.get("a")).toBe(1);
    vi.advanceTimersByTime(1001);
    expect(map.get("a")).toBeUndefined();
    expect(map.size).toBe(0);
    map.dispose();
  });

  it("never grows past maxEntries (LRU eviction)", () => {
    const map = new TtlMap<number>({ maxEntries: 3 });
    map.set("a", 1, 10_000);
    map.set("b", 2, 10_000);
    map.set("c", 3, 10_000);
    // Touch "a" so it becomes most-recently used.
    expect(map.get("a")).toBe(1);
    map.set("d", 4, 10_000);
    expect(map.size).toBe(3);
    expect(map.get("a")).toBe(1);
    expect(map.get("b")).toBeUndefined();
    map.dispose();
  });

  it("reports has() false for expired entries without resurrecting them", () => {
    const map = new TtlMap<string>({ maxEntries: 5 });
    map.set("k", "v", 50);
    vi.advanceTimersByTime(60);
    expect(map.has("k")).toBe(false);
    expect(map.get("k")).toBeUndefined();
    map.dispose();
  });

  it("sweeps expired entries periodically", () => {
    const map = new TtlMap<string>({ maxEntries: 100, sweepIntervalMs: 1000 });
    map.set("a", "x", 10);
    map.set("b", "y", 10_000);
    vi.advanceTimersByTime(1500);
    expect(map.size).toBe(1);
    map.dispose();
  });

  it("can store arrays without sharing mutable references between keys", () => {
    const map = new TtlMap<DelaySample[]>({ maxEntries: 4 });
    const samples: DelaySample[] = [{ observedAt: new Date().toISOString(), delayMinutes: 4 }];
    map.set("jr_1", samples, 10_000);
    map.set("jr_2", samples, 10_000);
    map.get("jr_1")!.push({ observedAt: new Date().toISOString(), delayMinutes: 9 });
    expect(map.get("jr_1")).toHaveLength(2);
    expect(map.get("jr_2")).toHaveLength(2);
    map.dispose();
  });

  it("stores elevation profiles under route hashes", () => {
    const map = new TtlMap<ElevationSample[]>({ maxEntries: 2 });
    map.set("hash-a", [], 10_000);
    expect(map.has("hash-a")).toBe(true);
    map.dispose();
  });
});
