import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, type RailVistaAppContext } from "../app.js";

describe("@railvista/api", () => {
  let ctx: RailVistaAppContext;

  beforeAll(async () => {
    ctx = await buildApp({ useMockProviders: true });
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it("searches trains and enforces query validation", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/api/v1/trains/search?q=12952",
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.items).toHaveLength(1);
    expect(body.data.items[0].trainNumber).toBe("12952");
    expect(body.meta.requestId).toMatch(/^req_/);

    const invalid = await ctx.app.inject({
      method: "GET",
      url: "/api/v1/trains/search?q=%3Cscript%3E",
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("returns aggregated journey view with position quality, analytics, weather, and places", async () => {
    const journeyRes = await ctx.app.inject({
      method: "GET",
      url: "/api/v1/journeys/12952/2026-12-05",
    });
    expect(journeyRes.statusCode).toBe(200);
    const journeyBody = journeyRes.json();
    expect(journeyBody.data.run.id).toBe("jr_12952_2026-12-05");
    expect(journeyBody.data.nextStop.station.code).toBe("BRC");
    expect(journeyBody.data.distance.progressPercent).toBeGreaterThan(50);

    const analyticsRes = await ctx.app.inject({
      method: "GET",
      url: "/api/v1/journeys/jr_12952_2026-12-05/analytics",
    });
    expect(analyticsRes.statusCode).toBe(200);
    expect(analyticsRes.json().data.elevation.samples.length).toBeGreaterThan(5);
    // Delay trend is computed only from genuinely observed snapshots. A brand
    // new journey therefore reports "insufficient_data" rather than a trend
    // fabricated from synthetic backdated samples.
    expect(analyticsRes.json().data.delay.trend).toBe("insufficient_data");
    expect(analyticsRes.json().data.delay.samples.length).toBeLessThan(3);

    const weatherRes = await ctx.app.inject({
      method: "GET",
      url: "/api/v1/journeys/jr_12952_2026-12-05/weather",
    });
    expect(weatherRes.statusCode).toBe(200);
    expect(weatherRes.json().data.points.length).toBeGreaterThanOrEqual(2);

    const placesRes = await ctx.app.inject({
      method: "GET",
      url: "/api/v1/journeys/jr_12952_2026-12-05/places?categories=water,bridge",
    });
    expect(placesRes.statusCode).toBe(200);
    expect(placesRes.json().data.items.length).toBeGreaterThan(0);
  });

  it("handles diverted & stale train runs truthfully", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/api/v1/journeys/12622/2026-12-05",
    });
    expect(res.statusCode).toBe(200);
    const data = res.json().data;
    expect(data.run.status).toBe("diverted");
    expect(data.run.freshness).toBe("stale");
    expect(data.run.exceptions.length).toBe(1);
    expect(data.position.speedKmh).toBeNull();
  });

  it("supports share link creation, resolution, and revocation", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/api/v1/shares",
      headers: { "x-session-id": "sess_1" },
      payload: { journeyId: "jr_12952_2026-12-05", expiresInHours: 12 },
    });
    expect(createRes.statusCode).toBe(201);
    const { token } = createRes.json().data;

    const resolveRes = await ctx.app.inject({
      method: "GET",
      url: `/api/v1/shares/${token}`,
    });
    expect(resolveRes.statusCode).toBe(200);
    expect(resolveRes.json().data.journey.run.train.number).toBe("12952");

    // Anonymous revocation must be rejected (regression: omitting the header
    // used to bypass the ownership check entirely).
    const anonymousRevoke = await ctx.app.inject({
      method: "DELETE",
      url: `/api/v1/shares/${token}`,
    });
    expect(anonymousRevoke.statusCode).toBe(401);

    // A different session must not be able to revoke someone else's link.
    const foreignRevoke = await ctx.app.inject({
      method: "DELETE",
      url: `/api/v1/shares/${token}`,
      headers: { "x-session-id": "sess_other" },
    });
    expect(foreignRevoke.statusCode).toBe(403);

    const stillLive = await ctx.app.inject({
      method: "GET",
      url: `/api/v1/shares/${token}`,
    });
    expect(stillLive.statusCode).toBe(200);

    const revokeRes = await ctx.app.inject({
      method: "DELETE",
      url: `/api/v1/shares/${token}`,
      headers: { "x-session-id": "sess_1" },
    });
    expect(revokeRes.statusCode).toBe(200);

    const afterRevoke = await ctx.app.inject({
      method: "GET",
      url: `/api/v1/shares/${token}`,
    });
    expect(afterRevoke.statusCode).toBe(404);
    expect(afterRevoke.json().error.code).toBe("SHARE_EXPIRED");
  });

  it("deduplicates tracking subscribers per active run", async () => {
    const received: string[] = [];
    const unsub1 = await ctx.trackingService.subscribe("jr_12952_2026-12-05", (e) => {
      received.push(`1:${e.type}`);
    });
    const unsub2 = await ctx.trackingService.subscribe("jr_12952_2026-12-05", (e) => {
      received.push(`2:${e.type}`);
    });
    expect(ctx.trackingService.getActiveTrackerCount()).toBe(1);
    expect(ctx.trackingService.getActiveSubscriberCount("jr_12952_2026-12-05")).toBe(2);

    await ctx.trackingService.pollAndBroadcast("jr_12952_2026-12-05");
    expect(received).toContain("1:journey.updated");
    expect(received).toContain("2:journey.updated");

    unsub1();
    unsub2();
    expect(ctx.trackingService.getActiveTrackerCount()).toBe(0);
  });

  it("scopes CORS headers to allowed origins", async () => {
    const allowed = await ctx.app.inject({
      method: "GET",
      url: "/api/v1/trains/search?q=12952",
      headers: { origin: "http://localhost:3000" },
    });
    expect(allowed.statusCode).toBe(200);
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:3000");

    const blocked = await ctx.app.inject({
      method: "GET",
      url: "/api/v1/trains/search?q=12952",
      headers: { origin: "https://evil.example" },
    });
    // The request still succeeds server-side, but no CORS grant is issued.
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("exposes dependency state from /health", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    const data = res.json().data;
    expect(data.storage).toBe("in_memory");
    expect(data.mode).toBe("fixture");
    expect(data.providers.train).toBe("fixture");
  });

  it("validates account write payloads behind an identity header", async () => {
    const anonymous = await ctx.app.inject({ method: "GET", url: "/api/v1/me" });
    expect(anonymous.statusCode).toBe(401);

    const invalid = await ctx.app.inject({
      method: "POST",
      url: "/api/v1/me/favourites",
      headers: { "x-user-id": "user-1" },
      payload: { trainNumber: "" },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.code).toBe("VALIDATION_ERROR");

    const valid = await ctx.app.inject({
      method: "POST",
      url: "/api/v1/me/favourites",
      headers: { "x-user-id": "user-1" },
      payload: {
        trainNumber: "12952",
        trainName: "Rajdhani",
        origin: { code: "NDLS", name: "New Delhi" },
        destination: { code: "MMCT", name: "Mumbai Central" },
        addedAt: new Date().toISOString(),
      },
    });
    expect(valid.statusCode).toBe(200);
    expect(valid.json().data.items).toHaveLength(1);
  });
});
