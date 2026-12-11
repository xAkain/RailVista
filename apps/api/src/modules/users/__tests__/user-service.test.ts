import { describe, expect, it } from "vitest";
import type { FavouriteTrainItem, RecentSearchItem } from "@railvista/contracts";
import { DEFAULT_PREFERENCES, UserService } from "../user-service.js";

const favourite: FavouriteTrainItem = {
  trainNumber: "12952",
  trainName: "Rajdhani",
  origin: { code: "NDLS", name: "New Delhi" },
  destination: { code: "MMCT", name: "Mumbai Central" },
  addedAt: new Date().toISOString(),
};

const recent: RecentSearchItem = {
  trainNumber: "12952",
  trainName: "Rajdhani",
  origin: { code: "NDLS", name: "New Delhi" },
  destination: { code: "MMCT", name: "Mumbai Central" },
  journeyDate: "2026-12-05",
  lastOpenedAt: new Date().toISOString(),
};

describe("UserService", () => {
  it("isolates accounts per user id", () => {
    const service = new UserService();
    service.addFavourite("user-a", favourite);
    expect(service.listFavourites("user-a")).toHaveLength(1);
    expect(service.listFavourites("user-b")).toHaveLength(0);
  });

  it("creates accounts lazily with default preferences", () => {
    const service = new UserService();
    const profile = service.getProfile("user-a");
    expect(profile.preferences).toEqual(DEFAULT_PREFERENCES);
    expect(service.size).toBe(1);
  });

  it("merges nested map layer preferences without dropping siblings", () => {
    const service = new UserService();
    const updated = service.updatePreferences("user-a", {
      theme: "dark",
      mapLayers: { water: true },
    } as never);
    expect(updated.theme).toBe("dark");
    expect(updated.mapLayers.water).toBe(true);
    expect(updated.mapLayers.weather).toBe(DEFAULT_PREFERENCES.mapLayers.weather);
  });

  it("dedupes favourites and caps the list", () => {
    const service = new UserService();
    service.addFavourite("user-a", favourite);
    service.addFavourite("user-a", { ...favourite, trainName: "Renamed" });
    const items = service.listFavourites("user-a");
    expect(items).toHaveLength(1);
    expect(items[0]?.trainName).toBe("Renamed");

    for (let i = 0; i < 40; i += 1) {
      service.addFavourite("user-a", { ...favourite, trainNumber: `T${i}` });
    }
    expect(service.listFavourites("user-a").length).toBeLessThanOrEqual(25);
  });

  it("upserts recents by train + date and caps the list", () => {
    const service = new UserService();
    service.upsertRecent("user-a", recent);
    service.upsertRecent("user-a", { ...recent, lastOpenedAt: new Date().toISOString() });
    expect(service.listRecents("user-a")).toHaveLength(1);

    for (let i = 0; i < 20; i += 1) {
      service.upsertRecent("user-a", { ...recent, journeyDate: `2026-12-${String(i + 1).padStart(2, "0")}` });
    }
    expect(service.listRecents("user-a").length).toBeLessThanOrEqual(10);
  });

  it("removes a single recent or clears them all", () => {
    const service = new UserService();
    service.upsertRecent("user-a", recent);
    service.upsertRecent("user-a", { ...recent, journeyDate: "2026-12-06" });
    service.removeRecent("user-a", "12952", "2026-12-05");
    expect(service.listRecents("user-a")).toHaveLength(1);
    service.removeRecent("user-a");
    expect(service.listRecents("user-a")).toHaveLength(0);
  });
});
