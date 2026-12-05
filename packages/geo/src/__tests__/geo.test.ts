import { describe, expect, it } from "vitest";
import type { GeoJsonLineString } from "@railvista/contracts";
import {
  buildOverpassQuery,
  computeElevationReached,
  computeRouteDistanceKm,
  projectDistanceToRoute,
  splitRouteAtProgress,
  validateCoordinate,
  validateRouteFeature,
} from "../index.js";

const SAMPLE_ROUTE: GeoJsonLineString = {
  type: "LineString",
  coordinates: [
    [77.219, 28.642], // New Delhi
    [75.855, 25.182], // Kota
    [73.181, 22.311], // Vadodara
    [72.821, 18.969], // Mumbai Central
  ],
};

describe("@railvista/geo", () => {
  it("validates coordinate ranges", () => {
    expect(validateCoordinate({ lat: 28.64, lng: 77.21 })).toBe(true);
    expect(validateCoordinate({ lat: 95, lng: 77.21 })).toBe(false);
    expect(validateCoordinate({ lat: 28.64, lng: Number.NaN })).toBe(false);
  });

  it("validates and deduplicates route geometries", () => {
    const res = validateRouteFeature({
      type: "LineString",
      coordinates: [
        [77.219, 28.642],
        [77.219, 28.642],
        [73.181, 22.311],
      ],
    });
    expect(res.valid).toBe(true);
    expect(res.geometry?.coordinates).toHaveLength(2);

    expect(validateRouteFeature({ type: "Point", coordinates: [77, 28] }).valid).toBe(false);
  });

  it("projects along-route distance and splits completed/remaining lines", () => {
    const total = computeRouteDistanceKm(SAMPLE_ROUTE);
    expect(total).toBeGreaterThan(1000);

    const mid = projectDistanceToRoute(SAMPLE_ROUTE, total / 2);
    expect(mid).not.toBeNull();

    const split = splitRouteAtProgress(SAMPLE_ROUTE, total / 2);
    expect(split.completed.coordinates.length).toBeGreaterThanOrEqual(2);
    expect(split.remaining.coordinates.length).toBeGreaterThanOrEqual(2);
  });

  it("computes highest elevation reached up to coveredKm", () => {
    const maxReached = computeElevationReached(
      [
        { distanceKm: 0, coordinate: { lat: 28.6, lng: 77.2 }, elevationM: 215, dataset: "COP30" },
        { distanceKm: 500, coordinate: { lat: 24.0, lng: 75.0 }, elevationM: 548, dataset: "COP30" },
        { distanceKm: 1200, coordinate: { lat: 19.0, lng: 72.8 }, elevationM: 610, dataset: "COP30" },
      ],
      600
    );
    expect(maxReached).toBe(548);
  });

  it("builds allowlisted Overpass queries safely", () => {
    const ql = buildOverpassQuery([22.0, 72.5, 23.5, 74.0], ["water", "bridge"]);
    expect(ql).toContain('nwr["waterway"="river"]["name"]');
    expect(ql).toContain('way["railway"]["bridge"]');
  });
});
