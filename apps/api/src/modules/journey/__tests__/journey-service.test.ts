import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../../../config.js";
import { MemoryCacheStore } from "../../cache/cache-store.js";
import { FixtureTrainProvider } from "../../providers/adapters.js";
import type {
  ElevationProvider,
  GeoFeatureProvider,
  ProviderLiveRun,
  WeatherProvider,
} from "../../providers/interfaces.js";
import { JourneyService, makeJourneyId, parseJourneyId } from "../journey-service.js";

function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    env: "test",
    port: 4000,
    webOrigin: "http://localhost:3000",
    useMockProviders: true,
    railradarApiKey: "",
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

const weatherProvider: WeatherProvider = {
  getStationForecast: async (coordinate, locationLabel, stationRole) => ({
    coordinate,
    locationLabel,
    stationRole,
    observedAt: new Date().toISOString(),
    etaAligned: true,
    temperatureC: 28,
    condition: "Clear",
    iconCode: "01d",
    source: "openweather",
  }),
};

const elevationProvider: ElevationProvider = {
  getElevations: async (samples, dataset) =>
    samples.map((s) => ({
      distanceKm: s.distanceKm,
      coordinate: s.coordinate,
      elevationM: 100 + Math.round(s.distanceKm),
      dataset,
    })),
};

const geoProvider: GeoFeatureProvider = {
  queryFeatures: async () => [],
};

function buildJourneyService(
  trainProvider = new FixtureTrainProvider(),
  cache = new MemoryCacheStore({ sweepIntervalMs: 0 })
) {
  return {
    service: new JourneyService(
      testConfig(),
      cache,
      trainProvider,
      weatherProvider,
      elevationProvider,
      geoProvider
    ),
    cache,
  };
}

describe("parseJourneyId", () => {
  it("round-trips makeJourneyId", () => {
    const id = makeJourneyId("12952", "2026-12-05");
    expect(id).toBe("jr_12952_2026-12-05");
    expect(parseJourneyId(id)).toEqual({ trainNumber: "12952", journeyDate: "2026-12-05" });
  });

  it("rejects malformed ids", () => {
    expect(parseJourneyId("12952")).toBeNull();
    expect(parseJourneyId("jr_12952")).toBeNull();
    expect(parseJourneyId("jr_12952_2026-13-99")).not.toBeNull(); // shape only
    expect(parseJourneyId("jr__2026-12-05")).toBeNull();
  });
});

describe("JourneyService", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("aggregates a journey view from provider data", async () => {
    const { service, cache } = buildJourneyService();
    const { view } = await service.getJourneyView("12952", "2026-12-05");
    expect(view.run.id).toBe("jr_12952_2026-12-05");
    expect(view.run.train.number).toBe("12952");
    expect(view.distance?.progressPercent).toBeGreaterThan(0);
    expect(view.moduleStates.live).toBe("available");
    expect(view.moduleStates.schedule).toBe("available");
    cache.dispose();
  });

  it("does not fabricate delay history and reports insufficient data", async () => {
    const { service, cache } = buildJourneyService();
    const analytics = await service.getAnalytics("jr_12952_2026-12-05");
    expect(analytics.delay.trend).toBe("insufficient_data");
    expect(analytics.delay.samples.length).toBeLessThan(3);
    // Every recorded sample must be a real observation timestamp.
    for (const sample of analytics.delay.samples) {
      expect(Number.isNaN(new Date(sample.observedAt).getTime())).toBe(false);
    }
    cache.dispose();
  });

  it("derives a trend only once three real observations exist", async () => {
    const base = new Date("2026-12-05T10:00:00.000Z");
    let tick = 0;
    const liveRun = (delayMinutes: number): ProviderLiveRun => {
      tick += 1;
      return {
        trainNumber: "12952",
        journeyDate: "2026-12-05",
        status: "running",
        delayMinutes,
        lastUpdatedAt: new Date(base.getTime() + tick * 60_000).toISOString(),
        exceptions: [],
        position: null,
        currentStopSequence: null,
        nextStopSequence: null,
        coveredKm: 100,
        totalKm: 1386,
        stopUpdates: [],
      };
    };

    const trainProvider = {
      searchTrains: async () => [],
      getSchedule: new FixtureTrainProvider().getSchedule.bind(new FixtureTrainProvider()),
      getRouteGeometry: new FixtureTrainProvider().getRouteGeometry.bind(new FixtureTrainProvider()),
      getLiveRun: vi.fn(),
    };
    const { service, cache } = buildJourneyService(trainProvider as never);
    // Record three genuinely improving observations.
    for (const delay of [20, 12, 4]) {
      trainProvider.getLiveRun.mockResolvedValueOnce(liveRun(delay));
      await service.getLiveSnapshot("12952", "2026-12-05", true);
    }
    const analytics = await service.getAnalytics("jr_12952_2026-12-05");
    expect(analytics.delay.samples).toHaveLength(3);
    expect(analytics.delay.trend).toBe("improving");
    cache.dispose();
  });

  it("keys the route cache per journey date so diversions do not leak", async () => {
    const cache = new MemoryCacheStore({ sweepIntervalMs: 0 });
    const fixture = new FixtureTrainProvider();
    const getRouteGeometry = vi.fn(fixture.getRouteGeometry.bind(fixture));
    const provider = {
      searchTrains: fixture.searchTrains.bind(fixture),
      getSchedule: fixture.getSchedule.bind(fixture),
      getLiveRun: fixture.getLiveRun.bind(fixture),
      getRouteGeometry,
    };
    const { service } = buildJourneyService(provider as never, cache);

    await service.getRoute("jr_12952_2026-12-05");
    await service.getRoute("jr_12952_2026-12-06");
    // Two distinct dates must produce two provider lookups, not one cached route.
    expect(getRouteGeometry).toHaveBeenCalledTimes(2);
    cache.dispose();
  });

  it("serves a cached route for repeat requests on the same date", async () => {
    const { service, cache } = buildJourneyService();
    const first = await service.getRoute("jr_12952_2026-12-05");
    const second = await service.getRoute("jr_12952_2026-12-05");
    expect(second.routeHash).toBe(first.routeHash);
    cache.dispose();
  });

  it("marks elevation as not_requested until analytics has computed it", async () => {
    const { service, cache } = buildJourneyService();
    const before = await service.getJourneyView("12952", "2026-12-05");
    expect(before.view.moduleStates.elevation).toBe("not_requested");

    await service.getAnalytics("jr_12952_2026-12-05");

    const after = await service.getJourneyView("12952", "2026-12-05");
    expect(after.view.moduleStates.elevation).toBe("available");
    cache.dispose();
  });

  it("passes the requested category list and radius to the places provider", async () => {
    const { service, cache } = buildJourneyService();
    const spy = vi.spyOn(geoProvider, "queryFeatures");
    await service.getPlaces("jr_12952_2026-12-05", ["water", "attraction"], 2.5);
    expect(spy).toHaveBeenCalledWith(expect.anything(), ["water", "attraction"], 2.5);
    cache.dispose();
  });

  it("falls back to a station-based route when the provider has no geometry", async () => {
    const fixture = new FixtureTrainProvider();
    const provider = {
      searchTrains: fixture.searchTrains.bind(fixture),
      getSchedule: fixture.getSchedule.bind(fixture),
      getLiveRun: fixture.getLiveRun.bind(fixture),
      getRouteGeometry: async () => {
        throw new Error("no geometry");
      },
    };
    const { service, cache } = buildJourneyService(provider as never);
    const route = await service.getRoute("jr_12952_2026-12-05");
    expect(route.geometrySource).toBe("station_fallback");
    expect(route.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
    cache.dispose();
  });

  it("builds a weather response with current, next and destination points", async () => {
    const { service, cache } = buildJourneyService();
    const weather = await service.getWeather("jr_12952_2026-12-05");
    expect(weather.points.length).toBeGreaterThanOrEqual(2);
    expect(weather.attribution).toContain("OpenWeather");
    cache.dispose();
  });

  it("rejects invalid journey ids", async () => {
    const { service, cache } = buildJourneyService();
    await expect(service.getRoute("bad-id")).rejects.toThrow(/Invalid journeyId/);
    await expect(service.getAnalytics("bad-id")).rejects.toThrow(/Invalid journeyId/);
    cache.dispose();
  });
});
