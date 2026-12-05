import type {
  Coordinate,
  ElevationSample,
  GeoFeature,
  GeoFeatureCategory,
  GeoJsonLineString,
  JourneyStop,
  TrainException,
  TrainIdentity,
  TrainPosition,
  TrainRunStatus,
  TrainSearchResult,
  WeatherObservation,
} from "@railvista/contracts";

export interface ProviderLiveRun {
  trainNumber: string;
  journeyDate: string;
  status: TrainRunStatus;
  delayMinutes: number | null;
  lastUpdatedAt: string | null;
  trackingMode?: string | null;
  exceptions: TrainException[];
  position: TrainPosition | null;
  currentStopSequence: number | null;
  nextStopSequence: number | null;
  coveredKm: number | null;
  totalKm: number | null;
  stopUpdates: Partial<JourneyStop>[];
}

export interface ProviderSchedule {
  train: TrainIdentity;
  totalDistanceKm: number | null;
  stops: JourneyStop[];
}

export interface ProviderRoute {
  geometry: GeoJsonLineString | null;
  geometrySource: "rail_track" | "station_fallback";
  totalDistanceKm: number | null;
  updatedAt: string;
}

export interface TrainProvider {
  searchTrains(
    query: string,
    options?: { limit?: number; language?: string }
  ): Promise<TrainSearchResult[]>;
  getLiveRun(trainNumber: string, journeyDate: string): Promise<ProviderLiveRun>;
  getSchedule(trainNumber: string): Promise<ProviderSchedule>;
  getRouteGeometry(trainNumber: string): Promise<ProviderRoute>;
}

export interface WeatherProvider {
  getStationForecast(
    coordinate: Coordinate,
    locationLabel: string,
    stationRole: WeatherObservation["stationRole"],
    targetIso?: string | null
  ): Promise<WeatherObservation>;
}

export interface ElevationProvider {
  getElevations(
    samples: { distanceKm: number; coordinate: Coordinate }[],
    dataset: string
  ): Promise<ElevationSample[]>;
}

export interface GeoFeatureProvider {
  queryFeatures(
    routeGeometry: GeoJsonLineString,
    categories: GeoFeatureCategory[],
    maxDistanceKm: number
  ): Promise<GeoFeature[]>;
}

export class ProviderError extends Error {
  constructor(
    public readonly code:
      | "UPSTREAM_RATE_LIMITED"
      | "UPSTREAM_UNAVAILABLE"
      | "NOT_FOUND",
    message: string,
    public readonly retryable: boolean,
    public readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
