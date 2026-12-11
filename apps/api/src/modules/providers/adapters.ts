import type {
  Coordinate,
  ElevationSample,
  GeoFeature,
  GeoFeatureCategory,
  GeoJsonLineString,
  JourneyStop,
  StopStatus,
  TrainException,
  TrainRunStatus,
  TrainSearchResult,
  WeatherObservation,
} from "@railvista/contracts";
import { selectForecastForArrival } from "@railvista/domain";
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

interface RailRadarSearchItem {
  number: string;
  name: string;
  source?: string;
  sourceName?: string;
  dest?: string;
  destName?: string;
  destination?: string;
  type?: string | null;
  category?: string | null;
  runDays?: string[] | null;
}

interface RailRadarStationRef {
  code: string;
  name: string;
  lat?: number | null;
  lng?: number | null;
}

interface RailRadarDetailsPayload {
  train: {
    number: string;
    name: string;
    type?: string | null;
    category?: string | null;
    source: RailRadarStationRef;
    destination: RailRadarStationRef;
    distance?: number | null;
  };
  route: Array<{
    sequence: number;
    station: RailRadarStationRef;
    isHalt?: boolean;
    platform?: string | null;
    distance?: number | null;
    arrival?: string | null;
    departure?: string | null;
    arrivalDay?: number | null;
    departureDay?: number | null;
  }>;
}

interface RailRadarLivePayload {
  trainNumber: string;
  trainName?: string;
  startDate?: string;
  lastUpdatedAt?: string | null;
  status?: string;
  trackingMode?: string | null;
  delayMinutes?: number | null;
  train?: RailRadarDetailsPayload["train"];
  previousHalt?: { stationCode?: string; sequence?: number; distance?: number } | null;
  nextHalt?: { stationCode?: string; sequence?: number; distance?: number } | null;
  currentLocation?: {
    stationCode?: string;
    stationName?: string;
    sequence?: number;
    status?: string;
    distanceFromOriginKm?: number | null;
    lat?: number | null;
    lng?: number | null;
    speedKmph?: number | null;
    delayMinutes?: number | null;
  } | null;
  exceptions?: Array<{ type?: string; message?: string }> | null;
  route?: Array<{
    sequence: number;
    stationCode: string;
    stationName: string;
    isHalt?: boolean;
    status?: string;
    scheduledArrival?: string | null;
    scheduledDeparture?: string | null;
    actualArrival?: string | null;
    actualDeparture?: string | null;
    estimatedArrival?: string | null;
    estimatedDeparture?: string | null;
    provenance?: string | null;
    delayArrival?: number | null;
    delayDeparture?: number | null;
    platform?: string | null;
    distance?: number | null;
  }>;
}

function mapRailRadarStatus(raw?: string | null): TrainRunStatus {
  const s = (raw ?? "").toLowerCase();
  if (s === "running" || s === "en-route" || s === "live") return "running";
  if (s === "not-started" || s === "scheduled" || s === "upcoming") return "scheduled";
  if (s === "completed" || s === "arrived") return "completed";
  if (s === "not-running") return "not_running";
  if (s === "cancelled") return "cancelled";
  if (s === "partially-cancelled" || s === "partially_cancelled") return "partially_cancelled";
  if (s === "diverted") return "diverted";
  if (s === "rescheduled") return "rescheduled";
  return "unknown";
}

function mapStopStatus(raw?: string | null): StopStatus {
  const s = (raw ?? "").toLowerCase();
  if (s === "at-station" || s === "at_station") return "at_station";
  if (s === "arrived") return "arrived";
  if (s === "departed") return "departed";
  if (s === "passed") return "passed";
  if (s === "approaching") return "approaching";
  if (s === "upcoming" || s === "scheduled") return "upcoming";
  return "unknown";
}

function scheduleClockToIso(clock?: string | null, dayOffset = 1): string | null {
  if (!clock || !/^\d{2}:\d{2}$/.test(clock)) return null;
  const now = new Date();
  const base = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + Math.max(0, dayOffset - 1))
  );
  const [hh, mm] = clock.split(":").map(Number);
  // Treat RailRadar schedule clock as IST (+05:30)
  const dateStr = base.toISOString().slice(0, 10);
  return `${dateStr}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00+05:30`;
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
      signal: AbortSignal.timeout(10_000),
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
    if (res.status === 404) {
      throw new ProviderError("NOT_FOUND", "Train or run not found", false);
    }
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
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new ProviderError(
        "UPSTREAM_UNAVAILABLE",
        "Live train telemetry returned a malformed response",
        true
      );
    }
    if (!json || typeof json !== "object") {
      throw new ProviderError(
        "UPSTREAM_UNAVAILABLE",
        "Live train telemetry returned an empty response",
        true
      );
    }
    const envelope = json as { success?: unknown; data?: unknown; message?: unknown };
    // RailRadar signals application-level failures with HTTP 200 + success:false.
    // Returning that body as T used to make callers read fields off the wrong
    // object and emit a bogus "unknown" run instead of a real error.
    if (envelope.success === false) {
      const message =
        typeof envelope.message === "string" && envelope.message.trim()
          ? `Upstream rejected the request: ${envelope.message}`
          : "Upstream rejected the request";
      throw new ProviderError("UPSTREAM_UNAVAILABLE", message, false);
    }
    if ("data" in envelope && envelope.data !== undefined) {
      return envelope.data as T;
    }
    return json as T;
  }

  async searchTrains(query: string, options?: { limit?: number }): Promise<TrainSearchResult[]> {
    if (this.config.useMockProviders || !this.config.railradarApiKey) {
      return this.fallback.searchTrains(query, options);
    }
    const items = await this.requestJson<RailRadarSearchItem[]>(
      `/lookup/search/trains?q=${encodeURIComponent(query)}&limit=${options?.limit ?? 10}`,
      "searchTrains"
    );
    return (Array.isArray(items) ? items : []).map((item) => ({
      trainNumber: item.number,
      trainName: item.name,
      origin: {
        code: item.source ?? "ORG",
        name: item.sourceName ?? item.source ?? "Origin",
      },
      destination: {
        code: item.dest ?? "DST",
        name: item.destName ?? item.destination ?? item.dest ?? "Destination",
      },
      category: item.type ?? item.category ?? null,
      runningDays: item.runDays ?? null,
    }));
  }

  async getLiveRun(trainNumber: string, journeyDate: string): Promise<ProviderLiveRun> {
    if (this.config.useMockProviders || !this.config.railradarApiKey) {
      return this.fallback.getLiveRun(trainNumber, journeyDate);
    }
    const raw = await this.requestJson<RailRadarLivePayload>(
      `/trains/${encodeURIComponent(trainNumber)}/live?date=${encodeURIComponent(journeyDate)}`,
      "getLiveRun"
    );

    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new ProviderError(
        "UPSTREAM_UNAVAILABLE",
        "Live train telemetry returned an unexpected payload",
        true
      );
    }
    const rawStatus = typeof raw.status === "string" ? raw.status : null;
    if (!rawStatus && !raw.currentLocation && !Array.isArray(raw.route)) {
      throw new ProviderError(
        "UPSTREAM_UNAVAILABLE",
        "Live train telemetry payload contained no run data",
        true
      );
    }

    const status = mapRailRadarStatus(rawStatus);
    const hasGps =
      raw.currentLocation?.lat != null &&
      raw.currentLocation?.lng != null &&
      Number.isFinite(raw.currentLocation.lat) &&
      Number.isFinite(raw.currentLocation.lng);

    const coveredKm = raw.currentLocation?.distanceFromOriginKm ?? null;
    const totalKm = raw.train?.distance ?? null;

    const exceptions: TrainException[] = (Array.isArray(raw.exceptions) ? raw.exceptions : [])
      .filter((ex) => ex && typeof ex.message === "string" && ex.message.trim())
      .map((ex) => ({
        type: (ex.type as TrainException["type"]) ?? "other",
        message: ex.message!,
      }));

    return {
      trainNumber: raw.trainNumber ?? trainNumber,
      journeyDate: raw.startDate ?? journeyDate,
      status,
      delayMinutes: raw.delayMinutes ?? raw.currentLocation?.delayMinutes ?? null,
      lastUpdatedAt: raw.lastUpdatedAt ?? null,
      trackingMode: raw.trackingMode ?? null,
      exceptions,
      position:
        hasGps || coveredKm != null
          ? {
              coordinate: hasGps
                ? {
                    lat: raw.currentLocation!.lat!,
                    lng: raw.currentLocation!.lng!,
                  }
                : null,
              distanceFromOriginKm: coveredKm,
              speedKmh: raw.currentLocation?.speedKmph ?? null,
              source: hasGps ? "provider_gps" : "provider_progress",
              quality: hasGps ? "high" : "estimated",
              observedAt: raw.lastUpdatedAt ?? null,
            }
          : null,
      currentStopSequence: raw.currentLocation?.sequence ?? raw.previousHalt?.sequence ?? null,
      nextStopSequence: raw.nextHalt?.sequence ?? null,
      coveredKm,
      totalKm,
      stopUpdates: (Array.isArray(raw.route) ? raw.route : [])
        .filter((stop) => stop && typeof stop === "object" && stop.sequence != null)
        .map((stop) => ({
        sequence: stop.sequence,
        isHalt: Boolean(stop.isHalt),
        distanceFromOriginKm: stop.distance ?? null,
        scheduledArrival: stop.scheduledArrival ?? null,
        scheduledDeparture: stop.scheduledDeparture ?? null,
        actualArrival: stop.actualArrival ?? null,
        actualDeparture: stop.actualDeparture ?? null,
        estimatedArrival: stop.estimatedArrival ?? null,
        estimatedDeparture: stop.estimatedDeparture ?? null,
        platform: stop.platform ?? null,
        status: mapStopStatus(stop.status),
        provenance:
          stop.provenance === "observed"
            ? "provider_actual"
            : stop.provenance === "estimated"
              ? "estimated"
              : "scheduled",
        delayArrivalMinutes: stop.delayArrival ?? null,
        delayDepartureMinutes: stop.delayDeparture ?? null,
      })),
    };
  }

  async getSchedule(trainNumber: string): Promise<ProviderSchedule> {
    if (this.config.useMockProviders || !this.config.railradarApiKey) {
      return this.fallback.getSchedule(trainNumber);
    }
    const raw = await this.requestJson<RailRadarDetailsPayload>(
      `/trains/${encodeURIComponent(trainNumber)}`,
      "getSchedule"
    );

    if (!raw || typeof raw !== "object" || !raw.train || !raw.train.number) {
      throw new ProviderError(
        "UPSTREAM_UNAVAILABLE",
        "Train details payload was missing the train identity",
        true
      );
    }

    const stops: JourneyStop[] = (Array.isArray(raw.route) ? raw.route : [])
      .filter(
        (stop) =>
          stop &&
          typeof stop === "object" &&
          stop.station &&
          typeof stop.station.code === "string"
      )
      .map((stop) => ({
      station: {
        code: stop.station.code,
        name: stop.station.name,
        coordinate:
          stop.station.lat != null && stop.station.lng != null
            ? { lat: stop.station.lat, lng: stop.station.lng }
            : null,
      },
      sequence: stop.sequence,
      isHalt: Boolean(stop.isHalt),
      distanceFromOriginKm: stop.distance ?? null,
      scheduledArrival: scheduleClockToIso(stop.arrival, stop.arrivalDay ?? 1),
      scheduledDeparture: scheduleClockToIso(stop.departure, stop.departureDay ?? 1),
      platform: stop.platform ?? null,
      status: "upcoming",
      provenance: "scheduled",
    }));

    return {
      train: {
        number: raw.train.number,
        name: raw.train.name,
        category: raw.train.category ?? null,
        type: raw.train.type ?? null,
        origin: {
          code: raw.train.source.code,
          name: raw.train.source.name,
          coordinate:
            raw.train.source.lat != null && raw.train.source.lng != null
              ? { lat: raw.train.source.lat, lng: raw.train.source.lng }
              : null,
        },
        destination: {
          code: raw.train.destination.code,
          name: raw.train.destination.name,
          coordinate:
            raw.train.destination.lat != null && raw.train.destination.lng != null
              ? { lat: raw.train.destination.lat, lng: raw.train.destination.lng }
              : null,
        },
      },
      totalDistanceKm: raw.train.distance ?? null,
      stops,
    };
  }

  async getRouteGeometry(trainNumber: string): Promise<ProviderRoute> {
    if (this.config.useMockProviders || !this.config.railradarApiKey) {
      return this.fallback.getRouteGeometry(trainNumber);
    }
    const raw = await this.requestJson<{
      geojson?: { geometry?: GeoJsonLineString };
      geometry?: GeoJsonLineString;
      totalDistanceKm?: number | null;
      distance?: number | null;
    }>(`/trains/${encodeURIComponent(trainNumber)}/route`, "getRouteGeometry");

    const geometry = raw?.geojson?.geometry ?? raw?.geometry ?? null;
    const providerDistance =
      typeof raw?.totalDistanceKm === "number" && Number.isFinite(raw.totalDistanceKm)
        ? raw.totalDistanceKm
        : typeof raw?.distance === "number" && Number.isFinite(raw.distance)
          ? raw.distance
          : null;
    return {
      geometry,
      geometrySource: geometry ? "rail_track" : "station_fallback",
      totalDistanceKm: providerDistance,
      updatedAt: new Date().toISOString(),
    };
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
      const tempBase = Math.round(24 + (30 - coordinate.lat) * 0.45);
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
    const base = this.config.openweatherBaseUrl;

    // Try OpenWeather 2.5 forecast if targetIso is in the future, else current weather
    const useForecast = Boolean(targetIso && stationRole !== "current");
    if (useForecast) {
      const fcUrl = `${base}/forecast?lat=${coordinate.lat}&lon=${coordinate.lng}&units=metric&cnt=16&appid=${encodeURIComponent(this.config.openweatherApiKey)}`;
      const res = await fetch(fcUrl, { signal: AbortSignal.timeout(6000) });
      this.usage.record({
        provider: "openweather",
        operation: "forecast2.5",
        statusCode: res.status,
        durationMs: Date.now() - start,
        cacheState: "miss",
      });
      if (res.ok) {
        const fcJson = (await res.json()) as {
          list?: Array<{
            dt: number;
            main: { temp: number; feels_like?: number; humidity?: number };
            wind?: { speed?: number; deg?: number };
            pop?: number;
            rain?: { "3h"?: number };
            weather?: { main: string; icon: string }[];
          }>;
        };
        const items = (fcJson.list ?? []).map((item) => ({
          ...item,
          timestamp: new Date(item.dt * 1000).toISOString(),
        }));
        const matched = selectForecastForArrival(items, targetIso);
        if (matched.forecast) {
          const f = matched.forecast;
          return {
            coordinate,
            locationLabel,
            stationRole,
            observedAt: new Date().toISOString(),
            forecastFor: f.timestamp,
            etaAligned: matched.etaAligned,
            alignmentNote: matched.alignmentNote,
            temperatureC: Math.round(f.main.temp),
            feelsLikeC: f.main.feels_like != null ? Math.round(f.main.feels_like) : null,
            humidityPercent: f.main.humidity ?? null,
            windKph: f.wind?.speed != null ? Math.round(f.wind.speed * 3.6) : null,
            windDirectionDegrees: f.wind?.deg ?? null,
            precipitationMm: f.rain?.["3h"] ?? null,
            precipitationProbability: f.pop ?? null,
            condition: f.weather?.[0]?.main ?? "Clear",
            iconCode: f.weather?.[0]?.icon ?? "01d",
            source: "openweather",
          };
        }
      }
    }

    const curUrl = `${base}/weather?lat=${coordinate.lat}&lon=${coordinate.lng}&units=metric&appid=${encodeURIComponent(this.config.openweatherApiKey)}`;
    const res = await fetch(curUrl, { signal: AbortSignal.timeout(6000) });
    this.usage.record({
      provider: "openweather",
      operation: "weather2.5",
      statusCode: res.status,
      durationMs: Date.now() - start,
      cacheState: "miss",
    });

    if (!res.ok) {
      throw new ProviderError("UPSTREAM_UNAVAILABLE", "Weather service unavailable", res.status >= 500);
    }

    const current = (await res.json()) as {
      dt?: number;
      main?: { temp?: number; feels_like?: number; humidity?: number };
      wind?: { speed?: number; deg?: number };
      weather?: { main: string; icon: string }[];
    };

    return {
      coordinate,
      locationLabel,
      stationRole,
      observedAt: current.dt
        ? new Date(current.dt * 1000).toISOString()
        : new Date().toISOString(),
      forecastFor: null,
      etaAligned: stationRole === "current",
      alignmentNote:
        stationRole === "current"
          ? null
          : "Showing current conditions (forecast unavailable for arrival time)",
      temperatureC: Math.round(current.main?.temp ?? 26),
      feelsLikeC: current.main?.feels_like != null ? Math.round(current.main.feels_like) : null,
      humidityPercent: current.main?.humidity ?? null,
      windKph: current.wind?.speed != null ? Math.round(current.wind.speed * 3.6) : null,
      windDirectionDegrees: current.wind?.deg ?? null,
      precipitationMm: null,
      precipitationProbability: null,
      condition: current.weather?.[0]?.main ?? "Clear",
      iconCode: current.weather?.[0]?.icon ?? "01d",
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
    if (this.config.useMockProviders || !this.config.opentopographyApiKey) {
      return samples.map((s) => ({
        distanceKm: s.distanceKm,
        coordinate: s.coordinate,
        elevationM: computeFixtureElevation(s.coordinate, s.distanceKm),
        dataset,
        resolutionM: 30,
      }));
    }

    // Bound point queries to <= 16 evenly spaced points to stay responsive & quota-friendly
    const stride = Math.max(1, Math.ceil(samples.length / 16));
    const bounded = samples.filter((_, idx) => idx % stride === 0 || idx === samples.length - 1);

    const results: ElevationSample[] = [];
    const concurrency = 4;

    for (let i = 0; i < bounded.length; i += concurrency) {
      const batch = bounded.slice(i, i + concurrency);
      const batchResults = await Promise.all(
        batch.map(async (s): Promise<ElevationSample> => {
          const start = Date.now();
          try {
            const url = `https://portal.opentopography.org/API/v1/elevation?longitude=${s.coordinate.lng}&latitude=${s.coordinate.lat}&dataset=${encodeURIComponent(dataset)}&API_Key=${encodeURIComponent(this.config.opentopographyApiKey)}`;
            const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
            this.usage.record({
              provider: "opentopography",
              operation: "pointElevation",
              statusCode: res.status,
              durationMs: Date.now() - start,
              cacheState: "miss",
            });
            if (!res.ok) {
              return {
                distanceKm: s.distanceKm,
                coordinate: s.coordinate,
                elevationM: null,
                dataset,
                resolutionM: 30,
              };
            }
            const json = (await res.json()) as { Elevation?: number };
            return {
              distanceKm: s.distanceKm,
              coordinate: s.coordinate,
              elevationM:
                json.Elevation != null && Number.isFinite(json.Elevation)
                  ? Math.round(json.Elevation)
                  : null,
              dataset,
              resolutionM: 30,
            };
          } catch {
            return {
              distanceKm: s.distanceKm,
              coordinate: s.coordinate,
              elevationM: null,
              dataset,
              resolutionM: 30,
            };
          }
        })
      );
      results.push(...batchResults);
    }

    return results;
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
      const boundedMaxKm = Number.isFinite(maxDistanceKm) ? Math.max(0, maxDistanceKm) : 0;
      return FIXTURE_GEO_FEATURES.filter((feature) => {
        if (!normalizedCats.has(feature.category)) return false;
        // Fixture records carry a pre-computed distance from the route; apply
        // the requested radius instead of silently ignoring it.
        const distanceKm = feature.distanceFromRouteKm;
        if (distanceKm != null && distanceKm > boundedMaxKm) return false;
        if (!feature.coordinate) return true;
        return routeGeometry.coordinates.some(
          ([lng, lat]) =>
            distanceKmBetween(feature.coordinate!, { lat, lng }) <= 260
        );
      }).map((feature) => ({ ...feature }));
    }

    // Use a tighter bbox around the middle portion of the route to keep public Overpass fast
    const midIdx = Math.floor(routeGeometry.coordinates.length / 2);
    const center = routeGeometry.coordinates[midIdx] ?? routeGeometry.coordinates[0]!;
    const bbox: [number, number, number, number] = [
      center[1] - 0.35,
      center[0] - 0.35,
      center[1] + 0.35,
      center[0] + 0.35,
    ];
    const query = buildOverpassQuery(bbox, Array.from(normalizedCats), 10);
    const start = Date.now();
    try {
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
      if (!res.ok) return [];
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
        .slice(0, 20)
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
    } catch {
      return [];
    }
  }
}
