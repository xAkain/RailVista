import along from "@turf/along";
import distance from "@turf/distance";
import { lineString, point } from "@turf/helpers";
import length from "@turf/length";
import lineSliceAlong from "@turf/line-slice-along";
import type {
  Coordinate,
  ElevationSample,
  GeoFeatureCategory,
  GeoJsonLineString,
} from "@railvista/contracts";

export function validateCoordinate(value: unknown): value is Coordinate {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.lat === "number" &&
    typeof candidate.lng === "number" &&
    Number.isFinite(candidate.lat) &&
    Number.isFinite(candidate.lng) &&
    candidate.lat >= -90 &&
    candidate.lat <= 90 &&
    candidate.lng >= -180 &&
    candidate.lng <= 180
  );
}

export function validateRouteFeature(
  input: unknown
): { valid: boolean; geometry: GeoJsonLineString | null; reason?: string } {
  if (!input || typeof input !== "object") {
    return { valid: false, geometry: null, reason: "Missing route geometry" };
  }
  const candidate = input as { type?: unknown; coordinates?: unknown };
  if (candidate.type !== "LineString" || !Array.isArray(candidate.coordinates)) {
    return { valid: false, geometry: null, reason: "Expected GeoJSON LineString" };
  }

  const deduped: [number, number][] = [];
  for (const pair of candidate.coordinates) {
    if (!Array.isArray(pair) || pair.length < 2) {
      return { valid: false, geometry: null, reason: "Malformed coordinate tuple" };
    }
    const lng = Number(pair[0]);
    const lat = Number(pair[1]);
    if (!validateCoordinate({ lat, lng })) {
      return { valid: false, geometry: null, reason: "Coordinate out of bounds" };
    }
    const prev = deduped[deduped.length - 1];
    if (!prev || prev[0] !== lng || prev[1] !== lat) {
      deduped.push([lng, lat]);
    }
  }

  if (deduped.length < 2) {
    return { valid: false, geometry: null, reason: "Route needs at least 2 distinct points" };
  }

  return {
    valid: true,
    geometry: { type: "LineString", coordinates: deduped },
  };
}

export function computeRouteDistanceKm(geometry: GeoJsonLineString): number {
  const feature = lineString(geometry.coordinates);
  return Number(length(feature, { units: "kilometers" }).toFixed(2));
}

export function projectDistanceToRoute(
  geometry: GeoJsonLineString,
  distanceKm: number
): Coordinate | null {
  if (!Number.isFinite(distanceKm) || geometry.coordinates.length < 2) {
    return null;
  }
  const feature = lineString(geometry.coordinates);
  const total = length(feature, { units: "kilometers" });
  const clamped = Math.max(0, Math.min(total, distanceKm));
  const projected = along(feature, clamped, { units: "kilometers" });
  const coords = projected.geometry.coordinates;
  if (coords.length < 2) return null;
  return {
    lng: Number(coords[0]),
    lat: Number(coords[1]),
  };
}

export function splitRouteAtProgress(
  geometry: GeoJsonLineString,
  coveredKm: number
): { completed: GeoJsonLineString; remaining: GeoJsonLineString } {
  const feature = lineString(geometry.coordinates);
  const total = length(feature, { units: "kilometers" });
  const clamped = Number.isFinite(coveredKm)
    ? Math.max(0, Math.min(total, coveredKm))
    : 0;

  if (total <= 0 || clamped <= 0.01) {
    return {
      completed: {
        type: "LineString",
        coordinates: [geometry.coordinates[0]!, geometry.coordinates[0]!],
      },
      remaining: geometry,
    };
  }

  if (clamped >= total - 0.01) {
    const last = geometry.coordinates[geometry.coordinates.length - 1]!;
    return {
      completed: geometry,
      remaining: { type: "LineString", coordinates: [last, last] },
    };
  }

  const completedFeature = lineSliceAlong(feature, 0, clamped, {
    units: "kilometers",
  });
  const remainingFeature = lineSliceAlong(feature, clamped, total, {
    units: "kilometers",
  });

  return {
    completed: {
      type: "LineString",
      coordinates: completedFeature.geometry.coordinates as [number, number][],
    },
    remaining: {
      type: "LineString",
      coordinates: remainingFeature.geometry.coordinates as [number, number][],
    },
  };
}

export function sampleRoutePoints(
  geometry: GeoJsonLineString,
  intervalKm = 4,
  maxSamples = 200
): { distanceKm: number; coordinate: Coordinate }[] {
  const feature = lineString(geometry.coordinates);
  const total = length(feature, { units: "kilometers" });
  if (total <= 0) return [];

  const effectiveInterval = Math.max(intervalKm, total / Math.max(2, maxSamples - 1));
  const samples: { distanceKm: number; coordinate: Coordinate }[] = [];

  for (let d = 0; d < total; d += effectiveInterval) {
    const pt = along(feature, d, { units: "kilometers" });
    samples.push({
      distanceKm: Number(d.toFixed(2)),
      coordinate: {
        lng: Number(pt.geometry.coordinates[0]),
        lat: Number(pt.geometry.coordinates[1]),
      },
    });
  }

  const endPt = along(feature, total, { units: "kilometers" });
  samples.push({
    distanceKm: Number(total.toFixed(2)),
    coordinate: {
      lng: Number(endPt.geometry.coordinates[0]),
      lat: Number(endPt.geometry.coordinates[1]),
    },
  });

  return samples;
}

export function computeElevationReached(
  samples: ElevationSample[],
  coveredKm: number | null
): number | null {
  if (coveredKm == null || !Number.isFinite(coveredKm)) return null;
  const reached = samples.filter(
    (s) => s.distanceKm <= coveredKm && s.elevationM != null && Number.isFinite(s.elevationM)
  );
  if (reached.length === 0) return null;
  return Math.max(...reached.map((s) => s.elevationM as number));
}

export function distanceKmBetween(a: Coordinate, b: Coordinate): number {
  return Number(
    distance(point([a.lng, a.lat]), point([b.lng, b.lat]), {
      units: "kilometers",
    }).toFixed(2)
  );
}

const OVERPASS_TAG_ALLOWLIST: Record<GeoFeatureCategory, string[]> = {
  water: [
    'nwr["waterway"="river"]["name"]',
    'nwr["natural"="water"]["name"]',
  ],
  terrain: [
    'nwr["natural"="peak"]["name"]',
    'nwr["natural"="ridge"]["name"]',
    'nwr["natural"="mountain_range"]["name"]',
  ],
  bridge: ['way["railway"]["bridge"]["bridge"!="no"]'],
  tunnel: ['way["railway"]["tunnel"]["tunnel"!="no"]'],
  attraction: [
    'nwr["tourism"="attraction"]["name"]',
    'nwr["historic"]["name"]',
    'nwr["tourism"="viewpoint"]["name"]',
  ],
  settlement: ['node["place"~"^(city|town)$"]["name"]'],
  other: [],
};

export function buildOverpassQuery(
  bbox: [number, number, number, number],
  categories: GeoFeatureCategory[],
  timeoutSeconds = 15
): string {
  const [south, west, north, east] = bbox;
  if (
    !Number.isFinite(south) ||
    !Number.isFinite(west) ||
    !Number.isFinite(north) ||
    !Number.isFinite(east)
  ) {
    throw new Error("Invalid bounding box coordinates");
  }
  const bboxStr = `${south.toFixed(4)},${west.toFixed(4)},${north.toFixed(4)},${east.toFixed(4)}`;
  const selectors: string[] = [];

  for (const category of categories) {
    const allowed = OVERPASS_TAG_ALLOWLIST[category];
    if (allowed) {
      for (const sel of allowed) {
        selectors.push(`  ${sel}(${bboxStr});`);
      }
    }
  }

  if (selectors.length === 0) {
    return `[out:json][timeout:${timeoutSeconds}];out center 1;`;
  }

  return `[out:json][timeout:${timeoutSeconds}];\n(\n${selectors.join("\n")}\n);\nout center 40;`;
}
