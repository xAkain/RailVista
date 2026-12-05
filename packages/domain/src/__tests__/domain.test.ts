import { describe, expect, it } from "vitest";
import {
  calculateProgress,
  calculateRemainingDistance,
  classifyFreshness,
  deriveDelayTrend,
  formatDelayLabel,
  normalizeTrainNumber,
  resolveJourneyDate,
  selectForecastForArrival,
} from "../index.js";

describe("@railvista/domain", () => {
  it("normalizes train numbers cleanly", () => {
    expect(normalizeTrainNumber(" 12952 ")).toBe("12952");
    expect(normalizeTrainNumber("090 12a")).toBe("09012A");
  });

  it("clamps journey progress and guards invalid totals", () => {
    expect(calculateProgress(500, 1000)).toBe(50);
    expect(calculateProgress(1200, 1000)).toBe(100);
    expect(calculateProgress(-10, 1000)).toBe(0);
    expect(calculateProgress(100, 0)).toBeNull();
    expect(calculateProgress(null, 1000)).toBeNull();
  });

  it("calculates non-negative remaining distance", () => {
    expect(calculateRemainingDistance(942, 1386)).toBe(444);
    expect(calculateRemainingDistance(1500, 1386)).toBe(0);
    expect(calculateRemainingDistance(null, 1386)).toBeNull();
  });

  it("classifies freshness bands accurately", () => {
    const now = Date.parse("2026-12-05T10:00:00Z");
    expect(classifyFreshness("2026-12-05T09:59:18Z", now)).toBe("fresh");
    expect(classifyFreshness("2026-12-05T09:58:00Z", now)).toBe("aging");
    expect(classifyFreshness("2026-12-05T09:54:00Z", now)).toBe("stale");
    expect(classifyFreshness(null, now)).toBe("unavailable");
  });

  it("requires at least 3 samples and threshold delta for delay trend", () => {
    expect(
      deriveDelayTrend([
        { observedAt: "2026-12-05T08:00:00Z", delayMinutes: 10 },
        { observedAt: "2026-12-05T08:10:00Z", delayMinutes: 20 },
      ])
    ).toBe("insufficient_data");

    expect(
      deriveDelayTrend([
        { observedAt: "2026-12-05T08:00:00Z", delayMinutes: 24 },
        { observedAt: "2026-12-05T08:15:00Z", delayMinutes: 20 },
        { observedAt: "2026-12-05T08:30:00Z", delayMinutes: 12 },
        { observedAt: "2026-12-05T08:45:00Z", delayMinutes: 10 },
      ])
    ).toBe("improving");

    expect(
      deriveDelayTrend([
        { observedAt: "2026-12-05T08:00:00Z", delayMinutes: 10 },
        { observedAt: "2026-12-05T08:15:00Z", delayMinutes: 11 },
        { observedAt: "2026-12-05T08:30:00Z", delayMinutes: 12 },
      ])
    ).toBe("stable");
  });

  it("aligns forecast to ETA and flags distant forecasts", () => {
    const forecasts = [
      { timestamp: "2026-12-05T10:00:00Z", temp: 28 },
      { timestamp: "2026-12-05T13:00:00Z", temp: 31 },
    ];
    const aligned = selectForecastForArrival(forecasts, "2026-12-05T12:45:00Z");
    expect(aligned.forecast?.temp).toBe(31);
    expect(aligned.etaAligned).toBe(true);

    const far = selectForecastForArrival(forecasts, "2026-12-06T08:00:00Z");
    expect(far.etaAligned).toBe(false);
    expect(far.alignmentNote).toContain("differs");
  });

  it("resolves IST dates and explicit status copy without inferring on-time from null", () => {
    expect(resolveJourneyDate("2026-12-05")).toBe("2026-12-05");
    expect(formatDelayLabel(null, "running")).toBe("Status unavailable");
    expect(formatDelayLabel(12, "running")).toBe("12 min late");
    expect(formatDelayLabel(38, "diverted")).toBe("Diverted · 38 min late");
  });
});
