import { createHash } from "node:crypto";
import type {
  DelaySample,
  ElevationSample,
  GeoFeature,
  GeoFeatureCategory,
  JourneyAnalytics,
  JourneyDistance,
  JourneyRoute,
  JourneyStop,
  JourneyView,
  RouteWeatherResponse,
  TrainPosition,
  TrainRun,
  WeatherObservation,
} from "@railvista/contracts";
import {
  buildRouteSummary,
  calculateProgress,
  calculateRemainingDistance,
  classifyFreshness,
  deriveDelayTrend,
  normalizeTrainNumber,
  sanitizeProviderText,
} from "@railvista/domain";
import {
  computeElevationReached,
  computeRouteDistanceKm,
  projectDistanceToRoute,
  sampleRoutePoints,
  validateCoordinate,
  validateRouteFeature,
} from "@railvista/geo";
import type { AppConfig } from "../../config.js";
import type { MemoryCacheStore } from "../cache/cache-store.js";
import { TtlMap } from "../cache/ttl-map.js";
import type {
  ElevationProvider,
  GeoFeatureProvider,
  ProviderLiveRun,
  ProviderRoute,
  ProviderSchedule,
  TrainProvider,
  WeatherProvider,
} from "../providers/interfaces.js";

export function makeJourneyId(trainNumber: string, journeyDate: string): string {
  return `jr_${normalizeTrainNumber(trainNumber)}_${journeyDate}`;
}

export function parseJourneyId(
  journeyId: string
): { trainNumber: string; journeyDate: string } | null {
  const match = /^jr_([A-Za-z0-9-]+)_(\d{4}-\d{2}-\d{2})$/.exec(journeyId.trim());
  if (!match) return null;
  return { trainNumber: match[1]!, journeyDate: match[2]! };
}

/** Delay history is capped per journey and expires with the journey day. */
const DELAY_HISTORY_MAX = 2_000;
const DELAY_HISTORY_TTL_MS = 48 * 3600_000;
/** Elevation profiles are keyed by route hash and are reusable across runs. */
const ELEVATION_CACHE_MAX = 500;
const ELEVATION_CACHE_TTL_MS = 7 * 24 * 3600_000;

export class JourneyService {
  private readonly delayHistory = new TtlMap<DelaySample[]>({
    maxEntries: DELAY_HISTORY_MAX,
    sweepIntervalMs: 10 * 60_000,
  });
  private readonly elevationCache = new TtlMap<ElevationSample[]>({
    maxEntries: ELEVATION_CACHE_MAX,
    sweepIntervalMs: 30 * 60_000,
  });

  constructor(
    private readonly config: AppConfig,
    private readonly cache: MemoryCacheStore,
    private readonly trainProvider: TrainProvider,
    private readonly weatherProvider: WeatherProvider,
    private readonly elevationProvider: ElevationProvider,
    private readonly geoFeatureProvider: GeoFeatureProvider
  ) {}

  async searchTrains(query: string, limit = 10) {
    const cacheKey = `search:${query.toLowerCase()}:${limit}`;
    const cached = this.cache.get<Awaited<ReturnType<TrainProvider["searchTrains"]>>>(cacheKey);
    if (cached && cached.state === "hit") {
      return { items: cached.value, cacheState: "hit" as const };
    }
    try {
      const items = await this.trainProvider.searchTrains(query, { limit });
      this.cache.set(cacheKey, items, 5 * 60_000);
      return { items, cacheState: "miss" as const };
    } catch (err) {
      if (cached) {
        return { items: cached.value, cacheState: "stale" as const };
      }
      throw err;
    }
  }

  async getScheduleCached(trainNumber: string): Promise<ProviderSchedule> {
    const num = normalizeTrainNumber(trainNumber);
    const key = `schedule:${num}`;
    const cached = this.cache.get<ProviderSchedule>(key);
    if (cached && cached.state === "hit") return cached.value;
    const schedule = await this.trainProvider.getSchedule(num);
    this.cache.set(key, schedule, 12 * 3600_000);
    return schedule;
  }

  async getRouteCached(
    trainNumber: string,
    stops: JourneyStop[],
    journeyDate?: string
  ): Promise<JourneyRoute> {
    const num = normalizeTrainNumber(trainNumber);
    // A run on a different date may be diverted: key by date, not just train.
    const key = journeyDate ? `route:${num}:${journeyDate}` : `route:${num}`;
    const cached = this.cache.get<JourneyRoute>(key);
    if (cached && cached.state === "hit") return cached.value;

    let rawRoute: ProviderRoute | null = null;
    try {
      rawRoute = await this.trainProvider.getRouteGeometry(num);
    } catch {
      rawRoute = null;
    }

    const validated = rawRoute?.geometry
      ? validateRouteFeature(rawRoute.geometry)
      : { valid: false, geometry: null };

    let geometry = validated.geometry;
    let geometrySource: "rail_track" | "station_fallback" =
      rawRoute?.geometrySource ?? "rail_track";

    if (!geometry) {
      const stationCoords = stops
        .map((s) => s.station.coordinate)
        .filter((c): c is NonNullable<typeof c> => validateCoordinate(c))
        .map((c): [number, number] => [c.lng, c.lat]);

      const fallback = validateRouteFeature({
        type: "LineString",
        coordinates: stationCoords,
      });
      if (!fallback.geometry) {
        throw new Error("Unable to derive route geometry from track or stations");
      }
      geometry = fallback.geometry;
      geometrySource = "station_fallback";
    }

    const routeHash = createHash("sha256")
      .update(JSON.stringify(geometry.coordinates))
      .digest("hex")
      .slice(0, 16);

    const measuredDistance = computeRouteDistanceKm(geometry);
    const route: JourneyRoute = {
      geometry,
      stops,
      geometrySource,
      totalDistanceKm: rawRoute?.totalDistanceKm ?? measuredDistance,
      routeHash,
      updatedAt: rawRoute?.updatedAt ?? new Date().toISOString(),
    };

    this.cache.set(key, route, 7 * 24 * 3600_000);
    return route;
  }

  async getLiveSnapshot(
    trainNumber: string,
    journeyDate: string,
    forceRefresh = false
  ): Promise<{ live: ProviderLiveRun; cacheState: "hit" | "miss" | "stale" }> {
    const num = normalizeTrainNumber(trainNumber);
    const key = `live:${num}:${journeyDate}`;
    const cached = this.cache.get<ProviderLiveRun>(key);
    if (!forceRefresh && cached && cached.state === "hit") {
      return { live: cached.value, cacheState: "hit" };
    }

    try {
      const live = await this.trainProvider.getLiveRun(num, journeyDate);
      this.cache.set(key, live, 30_000, 15 * 60_000);
      this.recordDelaySample(makeJourneyId(num, journeyDate), live);
      return { live, cacheState: "miss" };
    } catch (err) {
      if (cached) {
        return { live: cached.value, cacheState: "stale" };
      }
      throw err;
    }
  }

  private recordDelaySample(journeyId: string, live: ProviderLiveRun): void {
    if (live.delayMinutes == null || !Number.isFinite(live.delayMinutes)) return;
    // Only genuinely observed samples are recorded. Earlier versions seeded
    // synthetic "3h/2h/1h ago" points that made every run look like it was
    // improving; a run with fewer than three real samples now reports
    // "insufficient_data" instead of inventing a trend.
    const list = this.delayHistory.get(journeyId) ?? [];
    const observedAt = live.lastUpdatedAt ?? new Date().toISOString();
    const last = list[list.length - 1];
    if (last && last.observedAt === observedAt) {
      return;
    }
    list.push({
      observedAt,
      delayMinutes: live.delayMinutes,
    });
    if (list.length > 60) list.shift();
    this.delayHistory.set(journeyId, list, DELAY_HISTORY_TTL_MS);
  }

  async getJourneyView(
    trainNumber: string,
    journeyDate: string,
    options?: { includeRoute?: boolean; forceRefresh?: boolean }
  ): Promise<{ view: JourneyView; cacheState: "hit" | "miss" | "stale" }> {
    const num = normalizeTrainNumber(trainNumber);
    const journeyId = makeJourneyId(num, journeyDate);
    const schedule = await this.getScheduleCached(num);

    let route: JourneyRoute | null = null;
    try {
      route = await this.getRouteCached(num, schedule.stops, journeyDate);
    } catch {
      route = null;
    }

    let liveResult: { live: ProviderLiveRun; cacheState: "hit" | "miss" | "stale" } | null = null;
    try {
      liveResult = await this.getLiveSnapshot(num, journeyDate, options?.forceRefresh);
    } catch {
      liveResult = null;
    }

    const nowIso = new Date().toISOString();
    const live = liveResult?.live ?? null;
    const freshness = live ? classifyFreshness(live.lastUpdatedAt) : "unavailable";

    // Merge live stop updates (actuals, estimates, platforms, status) onto schedule stops
    const stopUpdateBySeq = new Map<number, Partial<JourneyStop>>();
    for (const upd of live?.stopUpdates ?? []) {
      if (upd.sequence != null) {
        stopUpdateBySeq.set(upd.sequence, upd);
      }
    }
    const mergedStops: JourneyStop[] = schedule.stops.map((stop) => {
      const upd = stopUpdateBySeq.get(stop.sequence);
      if (!upd) return stop;
      return {
        ...stop,
        ...upd,
        station: stop.station,
        sequence: stop.sequence,
      };
    });
    if (route) {
      route = { ...route, stops: mergedStops };
    }

    // Resolve position following strict priority hierarchy
    let position: TrainPosition | null = live?.position ?? null;
    if (position && !validateCoordinate(position.coordinate) && route && live?.coveredKm != null) {
      const projected = projectDistanceToRoute(route.geometry, live.coveredKm);
      position = {
        ...position,
        coordinate: projected,
        source: "provider_progress",
        quality: freshness === "stale" ? "stale" : "estimated",
      };
    }

    const currentStop =
      mergedStops.find((s) => s.sequence === live?.currentStopSequence) ?? null;
    const nextStop =
      mergedStops.find((s) => s.sequence === live?.nextStopSequence) ?? null;

    if (!position && currentStop?.station.coordinate) {
      position = {
        coordinate: currentStop.station.coordinate,
        distanceFromOriginKm: currentStop.distanceFromOriginKm ?? null,
        source: "station_fallback",
        quality: "station_only",
        observedAt: live?.lastUpdatedAt ?? null,
      };
    }

    const totalKm = live?.totalKm ?? schedule.totalDistanceKm ?? route?.totalDistanceKm ?? null;
    const coveredKm = live?.coveredKm ?? currentStop?.distanceFromOriginKm ?? null;

    let distance: JourneyDistance | null = null;
    if (totalKm != null && coveredKm != null) {
      const remainingKm = calculateRemainingDistance(coveredKm, totalKm);
      const progressPercent = calculateProgress(coveredKm, totalKm);
      if (remainingKm != null && progressPercent != null) {
        distance = {
          coveredKm,
          remainingKm,
          totalKm,
          progressPercent: Number(progressPercent.toFixed(1)),
          source: live?.coveredKm != null ? "provider" : "route_projection",
          approximate: live?.coveredKm == null,
        };
      }
    }

    const run: TrainRun = {
      id: journeyId,
      train: {
        ...schedule.train,
        name: sanitizeProviderText(schedule.train.name),
      },
      journeyDate,
      status: live?.status ?? "unknown",
      delayMinutes: live?.delayMinutes ?? null,
      lastUpdatedAt: live?.lastUpdatedAt ?? null,
      fetchedAt: nowIso,
      freshness,
      trackingMode: live?.trackingMode ?? null,
      exceptions: live?.exceptions ?? [],
    };

    const view: JourneyView = {
      run,
      position,
      currentStop,
      nextStop,
      distance,
      route: options?.includeRoute === false ? null : route,
      moduleStates: {
        live: live ? "available" : "unavailable",
        schedule: "available",
        route: route ? "available" : "unavailable",
        weather: "not_requested",
        // Elevation is computed on demand by /analytics. Until it has been
        // requested it is "not_requested"; only a completed computation makes
        // it "available", so the UI never shows a spinner for data nobody asked for.
        elevation: route
          ? this.elevationCache.has(route.routeHash)
            ? "available"
            : "not_requested"
          : "unavailable",
        places: "not_requested",
      },
    };

    return {
      view,
      cacheState: liveResult?.cacheState ?? "stale",
    };
  }

  async getRoute(journeyId: string): Promise<JourneyRoute> {
    const parsed = parseJourneyId(journeyId);
    if (!parsed) throw new Error("Invalid journeyId");
    const schedule = await this.getScheduleCached(parsed.trainNumber);
    return this.getRouteCached(parsed.trainNumber, schedule.stops, parsed.journeyDate);
  }

  async getAnalytics(journeyId: string): Promise<JourneyAnalytics> {
    const parsed = parseJourneyId(journeyId);
    if (!parsed) throw new Error("Invalid journeyId");
    const { view } = await this.getJourneyView(parsed.trainNumber, parsed.journeyDate);
    const route = view.route;

    let elevationSamples: ElevationSample[] = [];
    if (route) {
      const cachedElev = this.elevationCache.get(route.routeHash);
      if (cachedElev) {
        elevationSamples = cachedElev;
      } else {
        const points = sampleRoutePoints(route.geometry, 35, 45);
        elevationSamples = await this.elevationProvider.getElevations(
          points,
          this.config.opentopographyDataset
        );
        this.elevationCache.set(route.routeHash, elevationSamples, ELEVATION_CACHE_TTL_MS);
      }
    }

    const delaySamples = this.delayHistory.get(journeyId) ?? [];
    const coveredKm = view.distance?.coveredKm ?? null;
    const highestReachedM = computeElevationReached(elevationSamples, coveredKm);
    const validElevs = elevationSamples
      .map((s) => s.elevationM)
      .filter((v): v is number => v != null && Number.isFinite(v));

    return {
      progress: view.distance ?? null,
      delay: {
        currentMinutes: view.run.delayMinutes ?? null,
        trend: deriveDelayTrend(delaySamples),
        samples: delaySamples,
      },
      stations: {
        items: route?.stops ?? [],
        historyComplete: false,
      },
      elevation: {
        state: elevationSamples.length > 0 ? "available" : "unavailable",
        dataset: this.config.opentopographyDataset,
        samples: elevationSamples,
        highestReachedM,
        routeMaxM: validElevs.length > 0 ? Math.max(...validElevs) : null,
        approximate: true,
        disclaimer:
          "Elevation is approximate and sampled from terrain datasets along the route geometry, not track engineering data.",
      },
      summary: buildRouteSummary(
        view.run,
        route?.stops ?? [],
        view.distance?.totalKm ?? route?.totalDistanceKm ?? null
      ),
    };
  }

  async getWeather(journeyId: string): Promise<RouteWeatherResponse> {
    const parsed = parseJourneyId(journeyId);
    if (!parsed) throw new Error("Invalid journeyId");
    const { view } = await this.getJourneyView(parsed.trainNumber, parsed.journeyDate);
    const stops = view.route?.stops ?? [];

    const targets: {
      coordinate: { lat: number; lng: number };
      label: string;
      role: WeatherObservation["stationRole"];
      eta?: string | null;
    }[] = [];

    if (view.currentStop?.station.coordinate) {
      targets.push({
        coordinate: view.currentStop.station.coordinate,
        label: view.currentStop.station.name,
        role: "current",
      });
    }
    if (view.nextStop?.station.coordinate) {
      targets.push({
        coordinate: view.nextStop.station.coordinate,
        label: view.nextStop.station.name,
        role: "next",
        eta: view.nextStop.estimatedArrival ?? view.nextStop.scheduledArrival,
      });
    }
    const dest = stops[stops.length - 1];
    if (dest?.station.coordinate && dest.station.code !== view.nextStop?.station.code) {
      targets.push({
        coordinate: dest.station.coordinate,
        label: dest.station.name,
        role: "destination",
        eta: dest.estimatedArrival ?? dest.scheduledArrival,
      });
    }

    const points = await Promise.all(
      targets.map((t) =>
        this.weatherProvider.getStationForecast(t.coordinate, t.label, t.role, t.eta)
      )
    );

    const upcomingStops = stops
      .filter((s) => (s.distanceFromOriginKm ?? 0) >= (view.distance?.coveredKm ?? 0))
      .slice(0, 4);

    const rainStrip = await Promise.all(
      upcomingStops
        .filter((s) => s.station.coordinate)
        .map(async (s) => {
          const obs = await this.weatherProvider.getStationForecast(
            s.station.coordinate!,
            s.station.name,
            "route_point",
            s.estimatedArrival ?? s.scheduledArrival
          );
          return {
            distanceKm: s.distanceFromOriginKm ?? 0,
            label: s.station.name,
            precipitationProbability: obs.precipitationProbability ?? null,
            condition: obs.condition,
            forecastFor: obs.forecastFor ?? null,
          };
        })
    );

    return {
      points,
      rainStrip,
      attribution: "Weather forecasts via OpenWeather",
      updatedAt: new Date().toISOString(),
    };
  }

  async getPlaces(
    journeyId: string,
    categories: GeoFeatureCategory[],
    maxDistanceKm = 3
  ): Promise<{ items: GeoFeature[]; attribution: string; disclaimer: string }> {
    const route = await this.getRoute(journeyId);
    const items = await this.geoFeatureProvider.queryFeatures(
      route.geometry,
      categories,
      maxDistanceKm
    );
    return {
      items: items.sort(
        (a, b) => (a.distanceFromRouteKm ?? 99) - (b.distanceFromRouteKm ?? 99)
      ),
      attribution: "© OpenStreetMap contributors",
      disclaimer:
        "Mapped nearby features depend on OpenStreetMap tag completeness; absence of a result does not mean absence in reality.",
    };
  }
}
