import { describe, expect, it } from "vitest";
import {
  createShareBodySchema,
  DEFAULT_PLACES_LAYERS,
  expandPlacesLayers,
  favouriteTrainBodySchema,
  GEO_FEATURE_CATEGORIES,
  placesQuerySchema,
  recentSearchBodySchema,
  trainSearchQuerySchema,
  updatePreferencesBodySchema,
} from "../index.js";

describe("placesQuerySchema", () => {
  it("defaults to layers that all map onto real GeoFeatureCategories", () => {
    const parsed = placesQuerySchema.parse({});
    expect(parsed.categories).toEqual(DEFAULT_PLACES_LAYERS);
    // Regression: the default used to contain "attractions" (plural), which is
    // not a valid category, so the default query silently returned no
    // attractions at all.
    for (const category of expandPlacesLayers(parsed.categories)) {
      expect(GEO_FEATURE_CATEGORIES).toContain(category);
    }
    expect(expandPlacesLayers(parsed.categories)).toContain("attraction");
  });

  it("expands infrastructure into bridge + tunnel", () => {
    expect(expandPlacesLayers(["infrastructure"]).sort()).toEqual(["bridge", "tunnel"]);
  });

  it("rejects unknown layers instead of passing them to the providers", () => {
    const result = placesQuerySchema.safeParse({ categories: "water,attractions" });
    expect(result.success).toBe(false);
  });

  it("accepts the singular attraction layer", () => {
    const parsed = placesQuerySchema.parse({ categories: "water,attraction" });
    expect(parsed.categories).toEqual(["water", "attraction"]);
  });

  it("accepts comma-separated categories with whitespace and dedupes", () => {
    const parsed = placesQuerySchema.parse({ categories: " water , water , terrain " });
    expect(parsed.categories).toEqual(["water", "terrain"]);
  });

  it("clamps maxDistanceKm", () => {
    expect(placesQuerySchema.parse({ maxDistanceKm: "2.5" }).maxDistanceKm).toBe(2.5);
    expect(placesQuerySchema.safeParse({ maxDistanceKm: "50" }).success).toBe(false);
  });

  it("falls back to defaults for an empty categories param", () => {
    expect(placesQuerySchema.parse({ categories: "" }).categories).toEqual(
      DEFAULT_PLACES_LAYERS
    );
  });
});

describe("placesQuerySchema - near", () => {
  it("only accepts route or current", () => {
    expect(placesQuerySchema.safeParse({ near: "route" }).success).toBe(true);
    expect(placesQuerySchema.safeParse({ near: "nowhere" }).success).toBe(false);
  });
});

describe("trainSearchQuerySchema", () => {
  it("rejects script-like input", () => {
    expect(trainSearchQuerySchema.safeParse({ q: "<script>" }).success).toBe(false);
  });

  it("coerces and clamps limit", () => {
    expect(trainSearchQuerySchema.parse({ q: "rajdhani", limit: "5" }).limit).toBe(5);
    expect(trainSearchQuerySchema.safeParse({ q: "rajdhani", limit: "50" }).success).toBe(
      false
    );
  });
});

describe("createShareBodySchema", () => {
  it("defaults expiry to 24 hours and clamps to 48", () => {
    expect(createShareBodySchema.parse({ journeyId: "jr_1_2026-12-05" }).expiresInHours).toBe(24);
    expect(
      createShareBodySchema.safeParse({ journeyId: "jr_1_2026-12-05", expiresInHours: 100 })
        .success
    ).toBe(false);
  });
});

describe("updatePreferencesBodySchema", () => {
  it("rejects unknown keys", () => {
    expect(updatePreferencesBodySchema.safeParse({ hacker: true }).success).toBe(false);
  });

  it("accepts a partial mapLayers patch", () => {
    const parsed = updatePreferencesBodySchema.parse({ mapLayers: { water: true } });
    expect(parsed.mapLayers).toEqual({ water: true });
  });

  it("rejects invalid theme values", () => {
    expect(updatePreferencesBodySchema.safeParse({ theme: "neon" }).success).toBe(false);
  });
});

describe("write-body schemas", () => {
  const origin = { code: "NDLS", name: "New Delhi" };
  const destination = { code: "MMCT", name: "Mumbai Central" };

  it("validates favourites", () => {
    const ok = favouriteTrainBodySchema.safeParse({
      trainNumber: "12952",
      trainName: "Rajdhani",
      origin,
      destination,
      addedAt: new Date().toISOString(),
    });
    expect(ok.success).toBe(true);

    const bad = favouriteTrainBodySchema.safeParse({
      trainNumber: "",
      trainName: "Rajdhani",
      origin,
      destination,
    });
    expect(bad.success).toBe(false);
  });

  it("validates recent searches including the journey date", () => {
    const base = {
      trainNumber: "12952",
      trainName: "Rajdhani",
      origin,
      destination,
      lastOpenedAt: new Date().toISOString(),
    };
    expect(recentSearchBodySchema.safeParse({ ...base, journeyDate: "2026-12-05" }).success).toBe(
      true
    );
    expect(recentSearchBodySchema.safeParse({ ...base, journeyDate: "05-12-2026" }).success).toBe(
      false
    );
  });
});
