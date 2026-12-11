import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import {
  createShareBodySchema,
  expandPlacesLayers,
  favouriteTrainBodySchema,
  journeyParamsSchema,
  placesQuerySchema,
  recentSearchBodySchema,
  trainSearchQuerySchema,
  updatePreferencesBodySchema,
  type ApiErrorResponse,
  type ApiResponse,
  type FavouriteTrainItem,
} from "@railvista/contracts";
import { createLogger, createRequestId, ProviderUsageRecorder } from "@railvista/observability";
import { loadConfig, type AppConfig } from "./config.js";
import { MemoryCacheStore } from "./modules/cache/cache-store.js";
import { JourneyService, parseJourneyId } from "./modules/journey/journey-service.js";
import {
  AdaptiveElevationProvider,
  AdaptiveGeoFeatureProvider,
  AdaptiveWeatherProvider,
  HttpRailRadarProvider,
} from "./modules/providers/adapters.js";
import { ProviderError } from "./modules/providers/interfaces.js";
import { ShareService } from "./modules/shares/share-service.js";
import { TrackingService } from "./modules/tracking/tracking-service.js";
import { UserService } from "./modules/users/user-service.js";

declare module "fastify" {
  interface FastifyRequest {
    requestId: string;
  }
}

export interface RailVistaAppContext {
  app: FastifyInstance;
  trackingService: TrackingService;
  journeyService: JourneyService;
  shareService: ShareService;
}

export async function buildApp(
  overrides?: Partial<AppConfig>
): Promise<RailVistaAppContext> {
  const config = { ...loadConfig(), ...overrides };
  const logger = createLogger("railvista-api");
  const usageRecorder = new ProviderUsageRecorder();
  const cache = new MemoryCacheStore();

  const trainProvider = new HttpRailRadarProvider(config, usageRecorder);
  const weatherProvider = new AdaptiveWeatherProvider(config, usageRecorder);
  const elevationProvider = new AdaptiveElevationProvider(config, usageRecorder);
  const geoFeatureProvider = new AdaptiveGeoFeatureProvider(config, usageRecorder);

  const journeyService = new JourneyService(
    config,
    cache,
    trainProvider,
    weatherProvider,
    elevationProvider,
    geoFeatureProvider
  );
  const trackingService = new TrackingService(journeyService, config.pollIntervalMs);
  const shareService = new ShareService(config.shareTokenSecret, journeyService);
  const userService = new UserService();

  const app = Fastify({ logger: false });

  await app.register(helmet, {
    // The API serves JSON only; it never renders HTML, so a restrictive CSP on
    // API responses would be cosmetic. Keep the rest of helmet's hardening and
    // make the intent explicit rather than leaving CSP silently off.
    contentSecurityPolicy: false,
  });
  const allowedOrigins = new Set([config.webOrigin, "http://127.0.0.1:3000"]);
  await app.register(cors, {
    origin: (origin, cb) => {
      // Non-browser clients (curl, server-to-server) send no Origin header; a
      // disallowed origin is answered without CORS headers rather than with an
      // error, so the browser blocks it and the API does not return a 500.
      cb(null, !origin || allowedOrigins.has(origin));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "x-session-id", "x-user-id"],
  });
  await app.register(rateLimit, {
    max: 120,
    timeWindow: "1 minute",
  });

  app.addHook("onRequest", async (req) => {
    req.requestId = createRequestId();
  });

  app.addHook("onClose", async () => {
    trackingService.shutdown();
  });

  function readSessionId(req: { headers: Record<string, unknown> }): string | null {
    const header = req.headers["x-session-id"];
    if (typeof header !== "string") return null;
    const trimmed = header.trim();
    return /^[A-Za-z0-9_.:-]{1,64}$/.test(trimmed) ? trimmed : null;
  }

  function ok<T>(
    req: { requestId: string },
    data: T,
    meta?: { cache?: "hit" | "miss" | "stale"; stale?: boolean }
  ): ApiResponse<T> {
    return {
      data,
      meta: {
        requestId: req.requestId,
        generatedAt: new Date().toISOString(),
        cache: meta?.cache,
        stale: meta?.stale ?? false,
      },
    };
  }

  function fail(
    req: { requestId: string },
    code: ApiErrorResponse["error"]["code"],
    message: string,
    retryable: boolean,
    retryAfterSeconds?: number
  ): ApiErrorResponse {
    return {
      error: {
        code,
        message,
        retryable,
        retryAfterSeconds,
      },
      meta: {
        requestId: req.requestId,
      },
    };
  }

  app.setErrorHandler((error, req, reply) => {
    if (error instanceof ProviderError) {
      const status =
        error.code === "NOT_FOUND"
          ? 404
          : error.code === "UPSTREAM_RATE_LIMITED"
            ? 429
            : 503;
      return reply
        .status(status)
        .send(
          fail(req, error.code, error.message, error.retryable, error.retryAfterSeconds)
        );
    }
    logger.error("Unhandled API error", {
      requestId: req.requestId,
      error: error instanceof Error ? error.message : String(error),
    });
    return reply
      .status(500)
      .send(fail(req, "INTERNAL_ERROR", "An unexpected error occurred.", true));
  });

  app.get("/health", async (req, reply) => {
    const providers = {
      train: config.useMockProviders ? "fixture" : config.railradarApiKey ? "live" : "unconfigured",
      weather: config.useMockProviders ? "fixture" : config.openweatherApiKey ? "live" : "unconfigured",
      elevation: config.useMockProviders
        ? "fixture"
        : config.opentopographyApiKey
          ? "live"
          : "unconfigured",
      places: config.useMockProviders ? "fixture" : "live",
    };
    // "degraded" means some live provider is missing credentials. It is not a
    // fatal error, so the endpoint still returns 200 and lets probes decide.
    const degraded = Object.values(providers).some((state) => state === "unconfigured");
    // Persistence is intentionally in-memory in this build (no DB/Redis wiring
    // exists yet); report that honestly instead of implying a healthy DB.
    const storage = "in_memory";
    const body = {
      status: degraded ? ("degraded" as const) : ("ok" as const),
      mode: config.useMockProviders ? "fixture" : "live",
      storage,
      providers,
      activeTrackers: trackingService.getActiveTrackerCount(),
      uptimeSeconds: Math.round(process.uptime()),
      shareSecretConfigured: config.shareTokenSecret !== "",
    };
    return reply.status(200).send(ok(req, body));
  });

  // 1. Train Search
  app.get("/api/v1/trains/search", async (req, reply) => {
    const parsed = trainSearchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply
        .status(400)
        .send(
          fail(
            req,
            "VALIDATION_ERROR",
            parsed.error.issues[0]?.message ?? "Invalid search query",
            false
          )
        );
    }
    const { items, cacheState } = await journeyService.searchTrains(
      parsed.data.q,
      parsed.data.limit
    );
    return ok(req, { items }, { cache: cacheState, stale: cacheState === "stale" });
  });

  // 2. Aggregated Journey View
  app.get("/api/v1/journeys/:trainNumber/:date", async (req, reply) => {
    const parsed = journeyParamsSchema.safeParse(req.params);
    if (!parsed.success) {
      return reply
        .status(400)
        .send(
          fail(
            req,
            "VALIDATION_ERROR",
            parsed.error.issues[0]?.message ?? "Invalid journey parameters",
            false
          )
        );
    }
    const { view, cacheState } = await journeyService.getJourneyView(
      parsed.data.trainNumber,
      parsed.data.date
    );
    return ok(req, view, { cache: cacheState, stale: cacheState === "stale" });
  });

  // 3. Live Snapshot
  app.get("/api/v1/journeys/:journeyId/live", async (req, reply) => {
    const { journeyId } = req.params as { journeyId: string };
    const parsed = parseJourneyId(journeyId);
    if (!parsed) {
      return reply
        .status(400)
        .send(fail(req, "VALIDATION_ERROR", "Invalid journey ID", false));
    }
    const { view, cacheState } = await journeyService.getJourneyView(
      parsed.trainNumber,
      parsed.journeyDate,
      { includeRoute: false }
    );
    return ok(req, view, { cache: cacheState, stale: view.run.freshness === "stale" });
  });

  // 4. SSE Live Updates Stream
  app.get("/api/v1/journeys/:journeyId/stream", async (req, reply) => {
    const { journeyId } = req.params as { journeyId: string };
    if (!parseJourneyId(journeyId)) {
      return reply
        .status(400)
        .send(fail(req, "VALIDATION_ERROR", "Invalid journey ID", false));
    }

    // Echo the caller's origin when it is on the allow list instead of always
    // sending WEB_ORIGIN; a hard-coded value silently broke EventSource from
    // any other permitted origin (e.g. http://127.0.0.1:3000).
    const requestOrigin = req.headers.origin;
    const sseOrigin = requestOrigin ?? config.webOrigin;
    const headers: Record<string, string> = {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    };
    if (sseOrigin) {
      headers["Access-Control-Allow-Origin"] = sseOrigin;
      headers["Vary"] = "Origin";
      headers["Access-Control-Allow-Credentials"] = "true";
    }
    reply.hijack();
    reply.raw.writeHead(200, headers);
    reply.raw.write("retry: 3000\n\n");

    const unsubscribe = await trackingService.subscribe(journeyId, (event) => {
      reply.raw.write(`id: ${event.sequence}\n`);
      reply.raw.write(`event: ${event.type}\n`);
      reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
    });

    const heartbeat = setInterval(() => {
      reply.raw.write(
        `event: heartbeat\ndata: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`
      );
    }, 20_000);

    let closed = false;
    const teardown = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      unsubscribe();
    };
    req.raw.on("close", teardown);
    req.raw.on("error", teardown);

    return reply;
  });

  // 5. Controlled Refresh
  app.post(
    "/api/v1/journeys/:journeyId/refresh",
    {
      config: {
        rateLimit: { max: 5, timeWindow: "1 minute" },
      },
    },
    async (req, reply) => {
      const { journeyId } = req.params as { journeyId: string };
      if (!parseJourneyId(journeyId)) {
        return reply
          .status(400)
          .send(fail(req, "VALIDATION_ERROR", "Invalid journey ID", false));
      }
      const view = await trackingService.pollAndBroadcast(journeyId, true);
      return ok(req, view, { cache: "miss", stale: view?.run.freshness === "stale" });
    }
  );

  // 6. Route GeoJSON & Stops
  app.get("/api/v1/journeys/:journeyId/route", async (req, reply) => {
    const { journeyId } = req.params as { journeyId: string };
    if (!parseJourneyId(journeyId)) {
      return reply
        .status(400)
        .send(fail(req, "VALIDATION_ERROR", "Invalid journey ID", false));
    }
    // getRoute is served from the route cache whenever it is warm, but the
    // adapter does not report whether that call was a hit, so do not claim one.
    const route = await journeyService.getRoute(journeyId);
    return ok(req, route);
  });

  // 7. Analytics
  app.get("/api/v1/journeys/:journeyId/analytics", async (req, reply) => {
    const { journeyId } = req.params as { journeyId: string };
    if (!parseJourneyId(journeyId)) {
      return reply
        .status(400)
        .send(fail(req, "VALIDATION_ERROR", "Invalid journey ID", false));
    }
    const analytics = await journeyService.getAnalytics(journeyId);
    return ok(req, analytics);
  });

  // 8. Weather
  app.get("/api/v1/journeys/:journeyId/weather", async (req, reply) => {
    const { journeyId } = req.params as { journeyId: string };
    if (!parseJourneyId(journeyId)) {
      return reply
        .status(400)
        .send(fail(req, "VALIDATION_ERROR", "Invalid journey ID", false));
    }
    const weather = await journeyService.getWeather(journeyId);
    return ok(req, weather);
  });

  // 9. Nearby Geo Places
  app.get("/api/v1/journeys/:journeyId/places", async (req, reply) => {
    const { journeyId } = req.params as { journeyId: string };
    if (!parseJourneyId(journeyId)) {
      return reply
        .status(400)
        .send(fail(req, "VALIDATION_ERROR", "Invalid journey ID", false));
    }
    const parsedQuery = placesQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      return reply
        .status(400)
        .send(fail(req, "VALIDATION_ERROR", "Invalid places query", false));
    }
    const places = await journeyService.getPlaces(
      journeyId,
      expandPlacesLayers(parsedQuery.data.categories),
      parsedQuery.data.maxDistanceKm
    );
    return ok(req, places);
  });

  // 10. Share Links
  app.post("/api/v1/shares", async (req, reply) => {
    const parsed = createShareBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply
        .status(400)
        .send(fail(req, "VALIDATION_ERROR", "Invalid share payload", false));
    }
    const sessionId = readSessionId(req);
    if (!sessionId) {
      return reply
        .status(401)
        .send(
          fail(
            req,
            "UNAUTHORIZED",
            "An x-session-id header is required to create a share link.",
            false
          )
        );
    }
    const share = shareService.createShare(
      parsed.data.journeyId,
      sessionId,
      parsed.data.expiresInHours,
      config.webOrigin
    );
    return reply.status(201).send(ok(req, share));
  });

  app.get("/api/v1/shares/:token", async (req, reply) => {
    const { token } = req.params as { token: string };
    const shared = await shareService.resolveShare(token);
    if (!shared) {
      return reply
        .status(404)
        .send(
          fail(
            req,
            "SHARE_EXPIRED",
            "This shared journey link has expired or been revoked.",
            false
          )
        );
    }
    return ok(req, shared);
  });

  app.delete("/api/v1/shares/:token", async (req, reply) => {
    const { token } = req.params as { token: string };
    const sessionId = readSessionId(req);
    if (!sessionId) {
      // Previously an omitted header skipped the ownership check entirely,
      // letting any anonymous caller revoke any share link.
      return reply
        .status(401)
        .send(
          fail(
            req,
            "UNAUTHORIZED",
            "An x-session-id header is required to revoke a share link.",
            false
          )
        );
    }
    const result = shareService.revokeShare(token, sessionId);
    if (result === "not_found") {
      return reply
        .status(404)
        .send(fail(req, "NOT_FOUND", "Share link not found", false));
    }
    if (result === "forbidden") {
      return reply
        .status(403)
        .send(fail(req, "FORBIDDEN", "You do not own this share link.", false));
    }
    return ok(req, { revoked: true });
  });

  // 11. Authenticated User Preferences / Favourites / Recents
  //
  // Identity is a client-supplied x-user-id header. That is NOT authentication —
  // it is a placeholder until real auth lands — but the endpoints at least
  // refuse anonymous calls (previously every caller silently shared the
  // "demo-user" account) and validate every write.
  function readUserId(req: { headers: Record<string, unknown> }): string | null {
    const header = req.headers["x-user-id"];
    if (typeof header !== "string") return null;
    const trimmed = header.trim();
    return /^[A-Za-z0-9_.:-]{1,64}$/.test(trimmed) ? trimmed : null;
  }

  function requireUser(
    req: { headers: Record<string, unknown> },
    reply: { status: (code: number) => { send: (payload: unknown) => unknown } },
    requestId: string
  ): string | null {
    const userId = readUserId(req);
    if (!userId) {
      reply
        .status(401)
        .send(
          fail(
            { requestId },
            "UNAUTHORIZED",
            "An x-user-id header is required for account endpoints.",
            false
          )
        );
      return null;
    }
    return userId;
  }

  app.get("/api/v1/me", async (req, reply) => {
    const userId = requireUser(req, reply, req.requestId);
    if (!userId) return reply;
    return ok(req, userService.getProfile(userId));
  });

  app.patch("/api/v1/me/preferences", async (req, reply) => {
    const userId = requireUser(req, reply, req.requestId);
    if (!userId) return reply;
    const parsed = updatePreferencesBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply
        .status(400)
        .send(
          fail(
            req,
            "VALIDATION_ERROR",
            parsed.error.issues[0]?.message ?? "Invalid preferences payload",
            false
          )
        );
    }
    return ok(req, userService.updatePreferences(userId, parsed.data));
  });

  app.get("/api/v1/me/favourites", async (req, reply) => {
    const userId = requireUser(req, reply, req.requestId);
    if (!userId) return reply;
    return ok(req, { items: userService.listFavourites(userId) });
  });

  app.post("/api/v1/me/favourites", async (req, reply) => {
    const userId = requireUser(req, reply, req.requestId);
    if (!userId) return reply;
    const parsed = favouriteTrainBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply
        .status(400)
        .send(
          fail(
            req,
            "VALIDATION_ERROR",
            parsed.error.issues[0]?.message ?? "Invalid favourite payload",
            false
          )
        );
    }
    const item: FavouriteTrainItem = {
      trainNumber: parsed.data.trainNumber,
      trainName: parsed.data.trainName,
      origin: parsed.data.origin,
      destination: parsed.data.destination,
      category: parsed.data.category ?? null,
      addedAt: parsed.data.addedAt,
    };
    return ok(req, { items: userService.addFavourite(userId, item) });
  });

  app.delete("/api/v1/me/favourites/:trainNumber", async (req, reply) => {
    const userId = requireUser(req, reply, req.requestId);
    if (!userId) return reply;
    const { trainNumber } = req.params as { trainNumber: string };
    return ok(req, { items: userService.removeFavourite(userId, trainNumber) });
  });

  app.get("/api/v1/me/recent-searches", async (req, reply) => {
    const userId = requireUser(req, reply, req.requestId);
    if (!userId) return reply;
    return ok(req, { items: userService.listRecents(userId) });
  });

  app.post("/api/v1/me/recent-searches", async (req, reply) => {
    const userId = requireUser(req, reply, req.requestId);
    if (!userId) return reply;
    const parsed = recentSearchBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply
        .status(400)
        .send(
          fail(
            req,
            "VALIDATION_ERROR",
            parsed.error.issues[0]?.message ?? "Invalid recent search payload",
            false
          )
        );
    }
    return ok(req, { items: userService.upsertRecent(userId, parsed.data) });
  });

  app.delete("/api/v1/me/recent-searches", async (req, reply) => {
    const userId = requireUser(req, reply, req.requestId);
    if (!userId) return reply;
    const q = req.query as { trainNumber?: string; journeyDate?: string };
    return ok(req, {
      items: userService.removeRecent(userId, q.trainNumber, q.journeyDate),
    });
  });

  return { app, trackingService, journeyService, shareService };
}
