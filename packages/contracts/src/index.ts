import { z } from "zod";

export type TrainRunStatus =
  | "scheduled"
  | "running"
  | "completed"
  | "not_running"
  | "cancelled"
  | "partially_cancelled"
  | "diverted"
  | "rescheduled"
  | "unknown";

export type Freshness = "fresh" | "aging" | "stale" | "unavailable";
export type PositionSource =
  | "provider_gps"
  | "provider_progress"
  | "station_fallback"
  | "last_known";
export type PositionQuality = "high" | "estimated" | "station_only" | "stale";
export type StopStatus =
  | "upcoming"
  | "approaching"
  | "at_station"
  | "arrived"
  | "departed"
  | "passed"
  | "unknown";
export type EventProvenance =
  | "observed"
  | "provider_actual"
  | "estimated"
  | "scheduled";
export type ModuleState =
  | "available"
  | "pending"
  | "unavailable"
  | "not_requested";

export interface Coordinate {
  lat: number;
  lng: number;
}

export interface Station {
  code: string;
  name: string;
  city?: string | null;
  coordinate?: Coordinate | null;
}

export interface TrainIdentity {
  number: string;
  name: string;
  category?: string | null;
  type?: string | null;
  origin: Station;
  destination: Station;
}

export interface TrainSearchResult {
  trainNumber: string;
  trainName: string;
  origin: Station;
  destination: Station;
  category?: string | null;
  runningDays?: string[] | null;
}

export interface TrainException {
  type:
    | "cancellation"
    | "partial_cancellation"
    | "diversion"
    | "reschedule"
    | "other";
  message: string;
  affectedFrom?: string | null;
  affectedTo?: string | null;
}

export interface TrainRun {
  id: string;
  train: TrainIdentity;
  journeyDate: string;
  status: TrainRunStatus;
  delayMinutes?: number | null;
  lastUpdatedAt?: string | null;
  fetchedAt: string;
  freshness: Freshness;
  trackingMode?: string | null;
  exceptions: TrainException[];
}

export interface TrainPosition {
  coordinate?: Coordinate | null;
  distanceFromOriginKm?: number | null;
  segmentProgress?: number | null;
  speedKmh?: number | null;
  bearingDegrees?: number | null;
  source: PositionSource;
  quality: PositionQuality;
  observedAt?: string | null;
}

export interface JourneyStop {
  station: Station;
  sequence: number;
  isHalt: boolean;
  distanceFromOriginKm?: number | null;
  scheduledArrival?: string | null;
  scheduledDeparture?: string | null;
  actualArrival?: string | null;
  actualDeparture?: string | null;
  estimatedArrival?: string | null;
  estimatedDeparture?: string | null;
  platform?: string | null;
  status: StopStatus;
  provenance: EventProvenance;
  delayArrivalMinutes?: number | null;
  delayDepartureMinutes?: number | null;
}

export interface GeoJsonLineString {
  type: "LineString";
  coordinates: [number, number][];
}

export interface JourneyRoute {
  geometry: GeoJsonLineString;
  stops: JourneyStop[];
  geometrySource: "rail_track" | "station_fallback";
  totalDistanceKm?: number | null;
  routeHash: string;
  updatedAt: string;
}

export interface JourneyDistance {
  coveredKm: number;
  remainingKm: number;
  totalKm: number;
  progressPercent: number;
  source: "provider" | "route_projection";
  approximate: boolean;
}

export interface JourneyView {
  run: TrainRun;
  position?: TrainPosition | null;
  currentStop?: JourneyStop | null;
  nextStop?: JourneyStop | null;
  distance?: JourneyDistance | null;
  route?: JourneyRoute | null;
  moduleStates: Record<string, ModuleState>;
}

export interface DelaySample {
  observedAt: string;
  delayMinutes: number;
  stationCode?: string | null;
}

export type DelayTrendDirection =
  | "improving"
  | "stable"
  | "worsening"
  | "insufficient_data";

export interface ElevationSample {
  distanceKm: number;
  coordinate: Coordinate;
  elevationM: number | null;
  dataset: string;
  resolutionM?: number | null;
}

export interface RouteSummary {
  origin: Station;
  destination: Station;
  totalDistanceKm: number | null;
  haltCount: number;
  estimatedDurationMinutes: number | null;
  status: TrainRunStatus;
  majorSegments: string[];
}

export interface JourneyAnalytics {
  progress: JourneyDistance | null;
  delay: {
    currentMinutes: number | null;
    trend: DelayTrendDirection;
    samples: DelaySample[];
  };
  stations: {
    items: JourneyStop[];
    historyComplete: boolean;
  };
  elevation: {
    state: ModuleState;
    dataset: string;
    samples: ElevationSample[];
    highestReachedM: number | null;
    routeMaxM: number | null;
    approximate: boolean;
    disclaimer: string;
  };
  summary: RouteSummary;
}

export interface WeatherObservation {
  coordinate: Coordinate;
  locationLabel: string;
  stationRole: "current" | "next" | "destination" | "route_point";
  observedAt: string;
  forecastFor?: string | null;
  etaAligned: boolean;
  alignmentNote?: string | null;
  temperatureC: number;
  feelsLikeC?: number | null;
  humidityPercent?: number | null;
  windKph?: number | null;
  windDirectionDegrees?: number | null;
  precipitationMm?: number | null;
  precipitationProbability?: number | null;
  condition: string;
  iconCode: string;
  source: "openweather";
}

export interface RouteWeatherResponse {
  points: WeatherObservation[];
  rainStrip: {
    distanceKm: number;
    label: string;
    precipitationProbability: number | null;
    condition: string;
    forecastFor: string | null;
  }[];
  attribution: string;
  updatedAt: string;
}

export const GEO_FEATURE_CATEGORIES = [
  "water",
  "terrain",
  "bridge",
  "tunnel",
  "attraction",
  "settlement",
  "other",
] as const;

export type GeoFeatureCategory = (typeof GEO_FEATURE_CATEGORIES)[number];

export interface GeoFeature {
  source: "openstreetmap";
  osmType: "node" | "way" | "relation";
  osmId: number;
  name: string;
  category: GeoFeatureCategory;
  coordinate?: Coordinate;
  distanceFromRouteKm?: number;
  tags: Record<string, string>;
  attribution: string;
}

export interface ShareLinkPayload {
  token: string;
  url: string;
  expiresAt: string;
  journeyId: string;
}

export interface PublicSharedJourney {
  shareToken: string;
  expiresAt: string;
  journey: JourneyView;
  disclaimer: string;
}

export type AppThemePreference = "light" | "dark" | "system";
export type MapThemePreference = "dark" | "light";
export type UnitsPreference = "metric" | "imperial";

export interface MapLayerPreferences {
  water: boolean;
  terrain: boolean;
  infrastructure: boolean;
  attractions: boolean;
  settlements: boolean;
  weather: boolean;
}

export interface UserPreferences {
  theme: AppThemePreference;
  mapTheme: MapThemePreference;
  units: UnitsPreference;
  reducedMotion: boolean;
  mapLayers: MapLayerPreferences;
  language: string;
}

export interface RecentSearchItem {
  trainNumber: string;
  trainName: string;
  origin: Station;
  destination: Station;
  journeyDate: string;
  lastOpenedAt: string;
}

export interface FavouriteTrainItem {
  trainNumber: string;
  trainName: string;
  origin: Station;
  destination: Station;
  category?: string | null;
  addedAt: string;
}

export interface ApiMeta {
  requestId: string;
  generatedAt: string;
  cache?: "hit" | "miss" | "stale";
  stale?: boolean;
}

export interface ApiResponse<T> {
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorResponse {
  error: {
    code:
      | "VALIDATION_ERROR"
      | "UNAUTHORIZED"
      | "FORBIDDEN"
      | "NOT_FOUND"
      | "RATE_LIMITED"
      | "SHARE_EXPIRED"
      | "UPSTREAM_RATE_LIMITED"
      | "UPSTREAM_UNAVAILABLE"
      | "INTERNAL_ERROR";
    message: string;
    retryable: boolean;
    retryAfterSeconds?: number;
  };
  meta: {
    requestId: string;
  };
}

export interface JourneyStreamEvent {
  type:
    | "journey.snapshot"
    | "journey.updated"
    | "journey.stale"
    | "journey.disruption"
    | "journey.completed"
    | "heartbeat";
  sequence: number;
  timestamp: string;
  payload: Partial<JourneyView> & { run?: TrainRun };
}

// Validation schemas
export const trainSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(1, "Search query is required")
    .max(100, "Search query is too long")
    .regex(/^[a-zA-Z0-9\s\-().]+$/, "Unsupported characters in search query"),
  limit: z.coerce.number().int().min(1).max(10).default(10),
  lang: z.string().trim().min(2).max(10).optional(),
});

export const journeyParamsSchema = z.object({
  trainNumber: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[a-zA-Z0-9_-]+$/, "Invalid train identifier"),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Journey date must be YYYY-MM-DD"),
});

export const createShareBodySchema = z.object({
  journeyId: z.string().trim().min(3).max(120),
  expiresInHours: z.coerce.number().int().min(1).max(48).default(24),
});

/**
 * Layers accepted on the places query. These mirror `GeoFeatureCategory` except
 * that `infrastructure` is the public-facing group for bridge/tunnel features
 * (the UI toggles a single "Bridges & Tunnels" switch).
 */
export const PLACES_LAYERS = [
  "water",
  "terrain",
  "infrastructure",
  // "bridge" and "tunnel" are accepted as finer-grained aliases of
  // "infrastructure" because the web client requests them directly.
  "bridge",
  "tunnel",
  "attraction",
  "settlement",
] as const;

export type PlacesLayer = (typeof PLACES_LAYERS)[number];

export const DEFAULT_PLACES_LAYERS: PlacesLayer[] = [
  "water",
  "terrain",
  "infrastructure",
  "attraction",
];

/** Expand public layer names into the feature categories the providers understand. */
export function expandPlacesLayers(layers: readonly PlacesLayer[]): GeoFeatureCategory[] {
  const out = new Set<GeoFeatureCategory>();
  for (const layer of layers) {
    if (layer === "infrastructure") {
      out.add("bridge");
      out.add("tunnel");
    } else {
      out.add(layer);
    }
  }
  return Array.from(out);
}

export const placesQuerySchema = z.object({
  categories: z
    .string()
    .optional()
    .transform((val, ctx): PlacesLayer[] => {
      if (!val || val.trim() === "") return [...DEFAULT_PLACES_LAYERS];
      const allowed = new Set<string>(PLACES_LAYERS);
      const layers: PlacesLayer[] = [];
      for (const raw of val.split(",")) {
        const layer = raw.trim().toLowerCase();
        if (!layer) continue;
        if (!allowed.has(layer)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Unknown place layer "${layer}". Expected one of: ${PLACES_LAYERS.join(", ")}`,
          });
          return z.NEVER;
        }
        if (!layers.includes(layer as PlacesLayer)) layers.push(layer as PlacesLayer);
      }
      return layers.length > 0 ? layers : [...DEFAULT_PLACES_LAYERS];
    }),
  near: z.enum(["route", "current"]).default("route"),
  maxDistanceKm: z.coerce.number().min(0.5).max(10).default(3),
});

const stationSchema = z.object({
  code: z.string().trim().min(1).max(12),
  name: z.string().trim().min(1).max(120),
  city: z.string().trim().max(120).nullable().optional(),
  coordinate: z
    .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .nullable()
    .optional(),
});

export const favouriteTrainBodySchema = z.object({
  trainNumber: z.string().trim().min(1).max(20),
  trainName: z.string().trim().min(1).max(160),
  origin: stationSchema,
  destination: stationSchema,
  category: z.string().trim().max(60).nullable().optional(),
  addedAt: z.string().datetime({ offset: true }),
});

export const recentSearchBodySchema = z.object({
  trainNumber: z.string().trim().min(1).max(20),
  trainName: z.string().trim().min(1).max(160),
  origin: stationSchema,
  destination: stationSchema,
  journeyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Journey date must be YYYY-MM-DD"),
  lastOpenedAt: z.string().datetime({ offset: true }),
});

export const mapLayersSchema = z.object({
  water: z.boolean(),
  terrain: z.boolean(),
  infrastructure: z.boolean(),
  attractions: z.boolean(),
  settlements: z.boolean(),
  weather: z.boolean(),
});

export const updatePreferencesBodySchema = z
  .object({
    theme: z.enum(["light", "dark", "system"]).optional(),
    mapTheme: z.enum(["dark", "light"]).optional(),
    units: z.enum(["metric", "imperial"]).optional(),
    reducedMotion: z.boolean().optional(),
    mapLayers: mapLayersSchema.partial().optional(),
    language: z.string().trim().min(2).max(10).optional(),
  })
  .strict();
