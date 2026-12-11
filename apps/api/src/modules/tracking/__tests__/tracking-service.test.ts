import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JourneyStreamEvent, JourneyView } from "@railvista/contracts";
import type { JourneyService } from "../../journey/journey-service.js";
import { TrackingService } from "../tracking-service.js";

function stubJourneyService(): {
  service: JourneyService;
  emit: (status?: "running" | "completed", freshness?: string) => void;
} {
  let handler: (() => JourneyView) | null = null;
  const service = {
    getJourneyView: vi.fn(async () => {
      const view = handler
        ? handler()
        : ({
            run: {
              id: "jr_12952_2026-12-05",
              journeyDate: "2026-12-05",
              status: "running",
              fetchedAt: new Date().toISOString(),
              freshness: "fresh",
              exceptions: [],
              train: {
                number: "12952",
                name: "Rajdhani",
                origin: { code: "NDLS", name: "New Delhi" },
                destination: { code: "MMCT", name: "Mumbai Central" },
              },
            },
            moduleStates: {},
          } as unknown as JourneyView);
      return { view, cacheState: "hit" as const };
    }),
  } as unknown as JourneyService;
  return {
    service,
    emit: (status = "running", freshness = "fresh") => {
      handler = () =>
        ({
          run: {
            id: "jr_12952_2026-12-05",
            journeyDate: "2026-12-05",
            status,
            fetchedAt: new Date().toISOString(),
            freshness,
            exceptions: [],
            train: {
              number: "12952",
              name: "Rajdhani",
              origin: { code: "NDLS", name: "New Delhi" },
              destination: { code: "MMCT", name: "Mumbai Central" },
            },
          },
          moduleStates: {},
        } as unknown as JourneyView);
    },
  };
}

describe("TrackingService", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("delivers an immediate snapshot then polls", async () => {
    const { service: journeyService } = stubJourneyService();
    const tracking = new TrackingService(journeyService, 1000);
    const events: JourneyStreamEvent[] = [];
    const unsub = await tracking.subscribe("jr_12952_2026-12-05", (e) => events.push(e));

    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe("journey.snapshot");
    expect(events[0]?.sequence).toBe(1);

    await vi.advanceTimersByTimeAsync(1100);
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(events[1]?.sequence).toBe(2);

    unsub();
    tracking.shutdown();
  });

  it("restarts sequence numbering for a fresh subscription", async () => {
    const { service: journeyService } = stubJourneyService();
    const tracking = new TrackingService(journeyService, 60_000);

    const first: JourneyStreamEvent[] = [];
    const unsub1 = await tracking.subscribe("jr_12952_2026-12-05", (e) => first.push(e));
    await tracking.pollAndBroadcast("jr_12952_2026-12-05");
    expect(first.map((e) => e.sequence)).toEqual([1, 2]);
    unsub1();
    expect(tracking.getActiveTrackerCount()).toBe(0);

    // A reconnect creates a new tracker whose sequence starts at 1 again. This
    // is why the web client must reset its last-seen sequence on reconnect.
    const second: JourneyStreamEvent[] = [];
    const unsub2 = await tracking.subscribe("jr_12952_2026-12-05", (e) => second.push(e));
    expect(second[0]?.sequence).toBe(1);
    unsub2();
    tracking.shutdown();
  });

  it("classifies completed, stale and disruption events", async () => {
    const { service: journeyService, emit } = stubJourneyService();
    const tracking = new TrackingService(journeyService, 60_000);
    const events: JourneyStreamEvent[] = [];
    const unsub = await tracking.subscribe("jr_12952_2026-12-05", (e) => events.push(e));

    emit("running", "stale");
    await tracking.pollAndBroadcast("jr_12952_2026-12-05");
    expect(events.at(-1)?.type).toBe("journey.stale");

    emit("completed");
    await tracking.pollAndBroadcast("jr_12952_2026-12-05");
    expect(events.at(-1)?.type).toBe("journey.completed");

    unsub();
    tracking.shutdown();
  });

  it("deduplicates subscribers and tears the tracker down with the last one", async () => {
    const { service: journeyService } = stubJourneyService();
    const tracking = new TrackingService(journeyService, 60_000);
    const unsubA = await tracking.subscribe("jr_12952_2026-12-05", () => undefined);
    const unsubB = await tracking.subscribe("jr_12952_2026-12-05", () => undefined);
    expect(tracking.getActiveTrackerCount()).toBe(1);
    expect(tracking.getActiveSubscriberCount("jr_12952_2026-12-05")).toBe(2);
    unsubA();
    expect(tracking.getActiveTrackerCount()).toBe(1);
    unsubB();
    expect(tracking.getActiveTrackerCount()).toBe(0);
    tracking.shutdown();
  });

  it("rejects malformed journey ids", async () => {
    const { service } = stubJourneyService();
    const tracking = new TrackingService(service, 60_000);
    await expect(tracking.subscribe("nope", () => undefined)).rejects.toThrow(
      /Invalid journeyId/
    );
    tracking.shutdown();
  });
});
