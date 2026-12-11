import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../../../config.js";
import { ProviderUsageRecorder } from "@railvista/observability";
import {
  AdaptiveGeoFeatureProvider,
  FixtureTrainProvider,
  HttpRailRadarProvider,
} from "../adapters.js";
import { ProviderError } from "../interfaces.js";

function liveConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    env: "test",
    port: 4000,
    webOrigin: "http://localhost:3000",
    useMockProviders: false,
    railradarApiKey: "test-key",
    railradarBaseUrl: "https://railradar.test/v1",
    openweatherApiKey: "",
    openweatherBaseUrl: "https://openweather.test/data/2.5",
    opentopographyApiKey: "",
    opentopographyDataset: "COP30",
    overpassEndpoint: "https://overpass.test/api",
    shareTokenSecret: "test-secret",
    pollIntervalMs: 60_000,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("HttpRailRadarProvider", () => {
  const usage = new ProviderUsageRecorder();

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("unwraps a { data } envelope", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: [{ number: "12952", name: "Rajdhani", source: "NDLS", dest: "MMCT" }],
      })
    );
    const provider = new HttpRailRadarProvider(liveConfig(), usage);
    const items = await provider.searchTrains("12952");
    expect(items).toHaveLength(1);
    expect(items[0]?.trainNumber).toBe("12952");
  });

  it("throws instead of returning a success:false body as data", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ success: false, message: "quota exhausted" })
    );
    const provider = new HttpRailRadarProvider(liveConfig(), usage);
    await expect(provider.getLiveRun("12952", "2026-12-05")).rejects.toMatchObject({
      name: "ProviderError",
      retryable: false,
    });
  });

  it("maps 404 and 429 to typed ProviderErrors", async () => {
    const provider = new HttpRailRadarProvider(liveConfig(), usage);
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({}, 404));
    await expect(provider.getSchedule("99999")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    vi.mocked(fetch).mockResolvedValueOnce(
      new Response("", { status: 429, headers: { "retry-after": "30" } })
    );
    await expect(provider.getSchedule("12952")).rejects.toMatchObject({
      code: "UPSTREAM_RATE_LIMITED",
      retryAfterSeconds: 30,
    });
  });

  it("rejects a live payload with no run data", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    const provider = new HttpRailRadarProvider(liveConfig(), usage);
    await expect(provider.getLiveRun("12952", "2026-12-05")).rejects.toBeInstanceOf(
      ProviderError
    );
  });

  it("tolerates unresolvable JSON bodies", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response("<html>bad gateway</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      })
    );
    const provider = new HttpRailRadarProvider(liveConfig(), usage);
    await expect(provider.getLiveRun("12952", "2026-12-05")).rejects.toBeInstanceOf(
      ProviderError
    );
  });

  it("maps a well-formed live payload", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: {
          trainNumber: "12952",
          startDate: "2026-12-05",
          status: "running",
          delayMinutes: 12,
          lastUpdatedAt: "2026-12-05T10:00:00.000Z",
          currentLocation: { lat: 22.3, lng: 73.2, sequence: 4, speedKmph: 88 },
          nextHalt: { sequence: 5 },
          route: [{ sequence: 4, stationCode: "BRC", stationName: "Vadodara", status: "departed" }],
        },
      })
    );
    const provider = new HttpRailRadarProvider(liveConfig(), usage);
    const run = await provider.getLiveRun("12952", "2026-12-05");
    expect(run.status).toBe("running");
    expect(run.delayMinutes).toBe(12);
    expect(run.position?.source).toBe("provider_gps");
    expect(run.nextStopSequence).toBe(5);
    expect(run.stopUpdates[0]?.status).toBe("departed");
  });

  it("preserves a provider-supplied total distance on route responses", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: {
          geometry: {
            type: "LineString",
            coordinates: [
              [77.2, 28.6],
              [72.8, 19.0],
            ],
          },
          totalDistanceKm: 1386,
        },
      })
    );
    const provider = new HttpRailRadarProvider(liveConfig(), usage);
    const route = await provider.getRouteGeometry("12952");
    expect(route.totalDistanceKm).toBe(1386);
    expect(route.geometrySource).toBe("rail_track");
  });
});

describe("AdaptiveGeoFeatureProvider (fixtures)", () => {
  it("honours maxDistanceKm instead of ignoring it", async () => {
    const provider = new AdaptiveGeoFeatureProvider(
      liveConfig({ useMockProviders: true }),
      new ProviderUsageRecorder()
    );
    // A corridor through Gujarat so the fixture features fall inside the
    // provider's 260 km "along this route" gate.
    const geometry = {
      type: "LineString" as const,
      coordinates: [
        [77.2, 28.6],
        [76.0, 25.2],
        [74.6, 23.1],
        [73.5, 22.5],
        [73.1, 22.3],
        [72.8, 19.0],
      ] as [number, number][],
    };
    const near = await provider.queryFeatures(geometry, ["water", "attraction"], 1);
    const wide = await provider.queryFeatures(geometry, ["water", "attraction"], 10);
    expect(wide.length).toBeGreaterThan(near.length);
    // Every returned feature must sit within the requested radius.
    for (const feature of near) {
      expect(feature.distanceFromRouteKm ?? 0).toBeLessThanOrEqual(1);
    }
  });
});

describe("FixtureTrainProvider", () => {
  it("advances the live position between calls", async () => {
    const provider = new FixtureTrainProvider();
    const first = await provider.getLiveRun("12952", "2026-12-05");
    const second = await provider.getLiveRun("12952", "2026-12-05");
    expect(second.coveredKm ?? 0).toBeGreaterThanOrEqual(first.coveredKm ?? 0);
  });

  it("reports NOT_FOUND for unknown trains", async () => {
    const provider = new FixtureTrainProvider();
    await expect(provider.getSchedule("00000")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
