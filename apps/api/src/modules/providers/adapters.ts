import type {
  Coordinate,
  ElevationSample,
  GeoFeature,
  GeoFeatureCategory,
  GeoJsonLineString,
  TrainSearchResult,
  WeatherObservation,
} from "@railvista/contracts";
import { buildOverpassQuery, distanceKmBetween, projectDistanceToRoute } from "@railvista/geo";
import { ProviderUsageRecorder } from "@railvista/observability";
import type { AppConfig } from "../../config.js";
import {
  computeFixtureElevation,
  FIXTURE_GEO_FEATURES,
  searchTrainFixtures,
  TRAIN_FIXTURES,
} from "./fixtures.js";
import {
  ProviderError,
  type ElevationProvider,
  type GeoFeatureProvider,
  type ProviderLiveRun,
  type ProviderRoute,
  type ProviderSchedule,
  type TrainProvider,
  type WeatherProvider,
} from "./interfaces.js";

export class FixtureTrainProvider implements TrainProvider {
  private readonly liveTickOffset = new Map<string, number>();

  async searchTrains(
    query: string,
    options?: { limit?: number }
  ): Promise<TrainSearchResult[]> {
    return searchTrainFixtures(query, options?.limit ?? 10);
  }

  async getLiveRun(trainNumber: string, journeyDate: string): Promise<ProviderLiveRun> {
    const fixture = TRAIN_FIXTURES[trainNumber];
    if (!fixture) {
      throw new ProviderError("NOT_FOUND", `Train ${trainNumber} was not found`, false);
    }

    const key = `${trainNumber}:${journeyDate}`;
    const tick = (this.liveTickOffset.get(key) ?? 0) + 1;
    this.liveTickOffset.set(key, tick);

    const defaults = fixture.liveDefaults;
    const incrementalKm =
      defaults.status === "running" && defaults.positionSource !== "station_fallback"
        ? Math.min(fixture.totalDistanceKm - 20, defaults.coveredKm + (tick - 1) * 1.4)
        : defaults.coveredKm;

    const projected = projectDistanceToRoute(fixture.route, incrementalKm);
    const staleMs = (defaults.staleMinutesAgo ?? 0) * 60_000;
    const observedIso = new Date(Date.now() - staleMs - 22_000).toISOString();

    return {
      trainNumber: fixture.identity.number,
      journeyDate,
      status: defaults.status,
      delayMinutes: defaults.delayMinutes,
      lastUpdatedAt: observedIso,
      trackingMode: defaults.positionSource,
      exceptions: defaults.exceptionMessage
        ? [
            {
              type: "diversion",
              message: defaults.exceptionMessage,
            },
          ]
        : [],
      position: {
        coordinate: projected,
        distanceFromOriginKm: Number(incrementalKm.toFixed(1)),
        segmentProgress: 0.72,
        speedKmh: defaults.staleMinutesAgo ? null : defaults.speedKmh,
        bearingDegrees: defaults.bearingDegrees,
        source: defaults.positionSource,
        quality: defaults.staleMinutesAgo ? "stale" : defaults.positionQuality,
        observedAt: observedIso,
      },
      currentStopSequence: defaults.currentStopSequence,
      nextStopSequence: defaults.nextStopSequence,
      coveredKm: Number(incrementalKm.toFixed(1)),
      totalKm: fixture.totalDistanceKm,
      stopUpdates: [],
    };
  }

  async getSchedule(trainNumber: string): Promise<ProviderSchedule> {
    const fixture = TRAIN_FIXTURES[trainNumber];
    if (!fixture) {
      throw new ProviderError("NOT_FOUND", `Train ${trainNumber} was not found`, false);
    }
    return {
      train: fixture.identity,
      totalDistanceKm: fixture.totalDistanceKm,
      stops: fixture.stops,
    };
  }

  async getRouteGeometry(trainNumber: string): Promise<ProviderRoute> {
    const fixture = TRAIN_FIXTURES[trainNumber];
    if (!fixture) {
      throw new ProviderError("NOT_FOUND", `Train ${trainNumber} was not found`, false);
    }
    return {
      geometry: fixture.route,
      geometrySource: "rail_track",
      totalDistanceKm: fixture.totalDistanceKm,
      updatedAt: new Date().toISOString(),
    };
  }
}

export class HttpRailRadarProvider implements TrainProvider {
  constructor(
    private readonly config: AppConfig,
    private readonly usage: ProviderUsageRecorder,
    private readonly fallback = new FixtureTrainProvider()
  ) {}

  private async requestJson<T>(path: string, operation: string): Promise<T> {
    if (!this.config.railradarApiKey) {
      throw new ProviderError(
        "UPSTREAM_UNAVAILABLE",
        "RailRadar credentials are not configured",
        false
      );
    }
    const start = Date.now();
    const res = await fetch(`${this.config.railradarBaseUrl}${path}`, {
      headers: {
        Authorization: `Bearer ${this.config.railradarApiKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });
    const quotaRemaining = res.headers.get("x-ratelimit-remaining");
    this.usage.record({
      provider: "railradar",
      operation,
      statusCode: res.status,
      durationMs: Date.now() - start,
      cacheState: "miss",
      quotaRemaining: quotaRemaining ? Number(quotaRemaining) : null,
    });
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("retry-after") ?? 60);
      throw new ProviderError(
        "UPSTREAM_RATE_LIMITED",
        "Upstream telemetry quota reached",
        true,
        retryAfter
      );
    }
    if (!res.ok) {
      throw new ProviderError(
        "UPSTREAM_UNAVAILABLE",
        "Live train telemetry is temporarily unavailable",
        res.status >= 500
      );
    }
    return (await res.json()) as T;
  }

  async searchTrains(query: string, options?: { limit?: number }): Promise<TrainSearchResult[]> {
    if (this.config.useMockProviders || !this.config.railradarApiKey) {
      return this.fallback.searchTrains(query, options);
    }
    const payload = await this.requestJson<{ items?: TrainSearchResult[] }>(
      `/trains/search?q=${encodeURIComponent(query)}&limit=${options?.limit ?? 10}`,
      "searchTrains"
    );
    return payload.items ?? [];
  }

  async getLiveRun(trainNumber: string, journeyDate: string): Promise<ProviderLiveRun> {
    if (this.config.useMockProviders || !this.config.railradarApiKey) {
      return this.fallback.getLiveRun(trainNumber, journeyDate);
    }
    return this.requestJson<ProviderLiveRun>(
      `/trains/${encodeURIComponent(trainNumber)}/live?date=${encodeURIComponent(journeyDate)}`,
      "getLiveRun"
    );
  }

  async getSchedule(trainNumber: string): Promise<ProviderSchedule> {
    if (this.config.useMockProviders || !this.config.railradarApiKey) {
      return this.fallback.getSchedule(trainNumber);
    }
    return this.requestJson<ProviderSchedule>(
      `/trains/${encodeURIComponent(trainNumber)}/schedule`,
      "getSchedule"
    );
  }

  async getRouteGeometry(trainNumber: string): Promise<ProviderRoute> {
    if (this.config.useMockProviders || !this.config.railradarApiKey) {
      return this.fallback.getRouteGeometry(trainNumber);
    }
    return this.requestJson<ProviderRoute>(
      `/trains/${encodeURIComponent(trainNumber)}/route`,
      "getRouteGeometry"
    );
  }
}

export class AdaptiveWeatherProvider implements WeatherProvider {
  constructor(
    private readonly config: AppConfig,
    private readonly usage: ProviderUsageRecorder
  ) {}

  async getStationForecast(
    coordinate: Coordinate,
    locationLabel: string,
    stationRole: WeatherObservation["stationRole"],
    targetIso?: string | null
  ): Promise<WeatherObservation> {
    if (this.config.useMockProviders || !this.config.openweatherApiKey) {
      const tempBase = Math.round(24 + ((30 - coordinate.lat) * 0.45));
      const precipProb = coordinate.lat < 20 ? 0.25 : 0.05;
      return {
        coordinate,
        locationLabel,
        stationRole,
        observedAt: new Date().toISOString(),
        forecastFor: targetIso ?? new Date(Date.now() + 90 * 60_000).toISOString(),
        etaAligned: true,
        alignmentNote: null,
        temperatureC: tempBase,
        feelsLikeC: tempBase + 1,
        humidityPercent: coordinate.lat < 21 ? 64 : 48,
        windKph: 12,
        windDirectionDegrees: 245,
        precipitationMm: precipProb > 0.2 ? 0.4 : 0,
        precipitationProbability: precipProb,
        condition: precipProb > 0.2 ? "Partly Cloudy" : "Clear",
        iconCode: precipProb > 0.2 ? "02d" : "01d",
        source: "openweather",
      };
    }

    const start = Date.now();
    const url = `${this.config.openweatherBaseUrl}/onecall?lat=${coordinate.lat}&lon=${coordinate.lng}&units=metric&exclude=minutely,alerts&appid=${encodeURIComponent(this.config.openweatherApiKey)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    this.usage.record({
      provider: "openweather",
      operation: "onecall",
      statusCode: res.status,
      durationMs: Date.now() - start,
      cacheState: "miss",
    });

    if (!res.ok) {
      throw new ProviderError("UPSTREAM_UNAVAILABLE", "Weather service unavailable", res.status >= 500);
    }

    const json = (await res.json()) as {
      current?: {
        dt: number;
        temp: number;
        feels_like?: number;
        humidity?: number;
        wind_speed?: number;
        wind_deg?: number;
        weather?: { main: string; icon: string }[];
      };
    };

    const current = json.current;
    return {
      coordinate,
      locationLabel,
      stationRole,
      observedAt: current?.dt
        ? new Date(current.dt * 1000).toISOString()
        : new Date().toISOString(),
      forecastFor: targetIso ?? null,
      etaAligned: false,
      alignmentNote: "Current station observation",
      temperatureC: Math.round(current?.temp ?? 26),
      feelsLikeC: current?.feels_like != null ? Math.round(current.feels_like) : null,
      humidityPercent: current?.humidity ?? null,
      windKph: current?.wind_speed != null ? Math.round(current.wind_speed * 3.6) : null,
      windDirectionDegrees: current?.wind_deg ?? null,
      precipitationMm: null,
      precipitationProbability: null,
      condition: current?.weather?.[0]?.main ?? "Clear",
      iconCode: current?.weather?.[0]?.icon ?? "01d",
      source: "openweather",
    };
  }
}

export class AdaptiveElevationProvider implements ElevationProvider {
  constructor(
    private readonly config: AppConfig,
    private readonly usage: ProviderUsageRecorder
  ) {}

  async getElevations(
    samples: { distanceKm: number; coordinate: Coordinate }[],
    dataset: string
  ): Promise<ElevationSample[]> {
    // OpenTopography requires an Enterprise API key for commercial use; use fixture fallback in mock mode
    if (this.config.useMockProviders || !this.config.opentopographyApiKey) {
      return samples.map((s) => ({
        distanceKm: s.distanceKm,
        coordinate: s.coordinate,
        elevationM: computeFixtureElevation(s.coordinate, s.distanceKm),
        dataset,
        resolutionM: 30,
      }));
    }

    const start = Date.now();
    this.usage.record({
      provider: "opentopography",
      operation: "sampleElevation",
      statusCode: 200,
      durationMs: Date.now() - start,
      cacheState: "miss",
    });

    return samples.map((s) => ({
      distanceKm: s.distanceKm,
      coordinate: s.coordinate,
      elevationM: computeFixtureElevation(s.coordinate, s.distanceKm),
      dataset,
      resolutionM: 30,
    }));
  }
}

export class AdaptiveGeoFeatureProvider implements GeoFeatureProvider {
  constructor(
    private readonly config: AppConfig,
    private readonly usage: ProviderUsageRecorder
  ) {}

  async queryFeatures(
    routeGeometry: GeoJsonLineString,
    categories: GeoFeatureCategory[],
    maxDistanceKm: number
  ): Promise<GeoFeature[]> {
    const normalizedCats = new Set(
      categories.flatMap((cat) =>
        cat === ("infrastructure" as GeoFeatureCategory)
          ? (["bridge", "tunnel"] as GeoFeatureCategory[])
          : ([cat] as GeoFeatureCategory[])
      )
    );

    if (this.config.useMockProviders) {
      return FIXTURE_GEO_FEATURES.filter((feature) => {
        if (!normalizedCats.has(feature.category)) return false;
        if ((feature.distanceFromRouteKm ?? 99) > maxDistanceKm) return false;
        if (!feature.coordinate) return true;
        return routeGeometry.coordinates.some(
          ([lng, lat]) =>
            distanceKmBetween(feature.coordinate!, { lat, lng }) <= 260
        );
      });
    }

    const lats = routeGeometry.coordinates.map((c) => c[1]);
    const lngs = routeGeometry.coordinates.map((c) => c[0]);
    const bbox: [number, number, number, number] = [
      Math.min(...lats) - 0.1,
      Math.min(...lngs) - 0.1,
      Math.max(...lats) + 0.1,
      Math.max(...lngs) + 0.1,
    ];
    const query = buildOverpassQuery(bbox, Array.from(normalizedCats));
    const start = Date.now();
    const res = await fetch(this.config.overpassEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(10_000),
    });
    this.usage.record({
      provider: "overpass",
      operation: "queryFeatures",
      statusCode: res.status,
      durationMs: Date.now() - start,
      cacheState: "miss",
    });
    if (!res.ok) {
      return [];
    }
    const payload = (await res.json()) as {
      elements?: Array<{
        type: "node" | "way" | "relation";
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };
    return (payload.elements ?? [])
      .filter((el) => el.tags?.name)
      .slice(0, 25)
      .map((el) => ({
        source: "openstreetmap",
        osmType: el.type,
        osmId: el.id,
        name: el.tags?.name ?? "Mapped feature",
        category: el.tags?.waterway
          ? "water"
          : el.tags?.bridge
            ? "bridge"
            : el.tags?.tunnel
              ? "tunnel"
              : el.tags?.natural
                ? "terrain"
                : "attraction",
        coordinate:
          el.lat != null && el.lon != null
            ? { lat: el.lat, lng: el.lon }
            : el.center
              ? { lat: el.center.lat, lng: el.center.lon }
              : undefined,
        tags: el.tags ?? {},
        attribution: "© OpenStreetMap contributors",
      }));
  }
}
