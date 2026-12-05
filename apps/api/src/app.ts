import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import {
  createShareBodySchema,
  journeyParamsSchema,
  placesQuerySchema,
  trainSearchQuerySchema,
  type ApiErrorResponse,
  type ApiResponse,
  type GeoFeatureCategory,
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
    contentSecurityPolicy: false,
  });
  await app.register(cors, {
    origin: [config.webOrigin, "http://127.0.0.1:3000"],
    credentials: true,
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

  app.get("/health", async (req) => {
    return ok(req, {
      status: "ok",
      activeTrackers: trackingService.getActiveTrackerCount(),
      mode: config.useMockProviders ? "fixture" : "live",
    });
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

    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": config.webOrigin,
    });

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

    req.raw.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });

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
    const route = await journeyService.getRoute(journeyId);
    return ok(req, route, { cache: "hit" });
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
      parsedQuery.data.categories as GeoFeatureCategory[],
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
    const sessionId = (req.headers["x-session-id"] as string | undefined) ?? "guest";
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
    const sessionId = req.headers["x-session-id"] as string | undefined;
    const revoked = shareService.revokeShare(token, sessionId);
    if (!revoked) {
      return reply
        .status(404)
        .send(fail(req, "NOT_FOUND", "Share link not found or unauthorized", false));
    }
    return ok(req, { revoked: true });
  });

  // 11. Authenticated User Preferences / Favourites / Recents
  const resolveUserId = (req: { headers: Record<string, unknown> }) =>
    (req.headers["x-user-id"] as string | undefined) ?? "demo-user";

  app.get("/api/v1/me", async (req) => ok(req, userService.getProfile(resolveUserId(req))));
  app.patch("/api/v1/me/preferences", async (req) =>
    ok(req, userService.updatePreferences(resolveUserId(req), (req.body as Record<string, unknown>) ?? {}))
  );
  app.get("/api/v1/me/favourites", async (req) =>
    ok(req, { items: userService.listFavourites(resolveUserId(req)) })
  );
  app.post("/api/v1/me/favourites", async (req) =>
    ok(req, {
      items: userService.addFavourite(
        resolveUserId(req),
        req.body as Parameters<UserService["addFavourite"]>[1]
      ),
    })
  );
  app.delete("/api/v1/me/favourites/:trainNumber", async (req) => {
    const { trainNumber } = req.params as { trainNumber: string };
    return ok(req, { items: userService.removeFavourite(resolveUserId(req), trainNumber) });
  });
  app.get("/api/v1/me/recent-searches", async (req) =>
    ok(req, { items: userService.listRecents(resolveUserId(req)) })
  );
  app.post("/api/v1/me/recent-searches", async (req) =>
    ok(req, {
      items: userService.upsertRecent(
        resolveUserId(req),
        req.body as Parameters<UserService["upsertRecent"]>[1]
      ),
    })
  );
  app.delete("/api/v1/me/recent-searches", async (req) => {
    const q = req.query as { trainNumber?: string; journeyDate?: string };
    return ok(req, {
      items: userService.removeRecent(resolveUserId(req), q.trainNumber, q.journeyDate),
    });
  });

  return { app, trackingService, journeyService, shareService };
}
