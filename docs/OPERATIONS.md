# Operations notes

## Current deployment shape

Single API process, in-memory state, fixture providers by default.

```
web (Next.js :3000) ──► api (Fastify :4000) ──► providers
                              │                    ├── fixtures (default)
                              └── in-memory Maps   └── RailRadar / OpenWeather /
                                                       OpenTopography / Overpass
```

## The persistence gap

`infra/docker/docker-compose.yml` and `infra/migrations/001_initial_schema.sql`
define Postgres/PostGIS + Redis and a 15-table schema, but **no application code
reads `DATABASE_URL` or `REDIS_URL`, and no pg/redis client is installed**. The
schema is inert.

What this means in practice:

| Symptom | Cause |
| --- | --- |
| Delay trend resets to `insufficient_data` after a deploy | `JourneyService.delayHistory` is in-process |
| Elevation profiles are recomputed after a restart | `JourneyService.elevationCache` is in-process |
| Share links 404 after a restart | `ShareService.sharesByHash` is in-process |
| `/api/v1/me/*` accounts vanish after a restart | `UserService.accounts` is in-process |
| Two API replicas disagree about state | No shared store |

`/health` reports `"storage": "in_memory"` so monitors can see this.

### If you add persistence

The migration already models the right tables: `journey_snapshots` (one row per
poll, feeding the delay trend), `elevation_profiles` (keyed by `route_hash`),
`share_links` (`token_hash` BYTEA), `favourites` / `recent_searches` /
`user_preferences`. Wire a repository layer behind the existing service
constructor arguments rather than changing routes.

## Memory bounds

Every in-memory store is bounded so a long-running process cannot be OOM-killed.
All limits live as constants next to their stores:

| Store | Cap | Eviction |
| --- | --- | --- |
| `MemoryCacheStore` | 1000 keys | TTL + LRU |
| `elevationCache` | 500 routes | 7-day TTL + LRU |
| `delayHistory` | 2000 journeys × 60 samples | 48-hour TTL + LRU |
| `sharesByHash` | 5000 shares | 48-hour TTL + LRU |
| `accounts` | 10 000 accounts | 30-day idle TTL + LRU |

Sweepers run on `unref()`ed intervals, so they never keep the process alive.

## Health checks

`GET /health` returns 200 with:

```json
{
  "status": "ok | degraded",
  "mode": "fixture | live",
  "storage": "in_memory",
  "providers": { "train": "fixture", "weather": "fixture", "elevation": "fixture", "places": "fixture" },
  "activeTrackers": 0,
  "uptimeSeconds": 42,
  "shareSecretConfigured": true
}
```

`status: "degraded"` means one or more live providers is missing credentials.

## Shutdown

`SIGTERM`/`SIGINT` trigger `app.close()`, which runs the `onClose` hook and stops
all SSE tracker timers. A 10-second watchdog forces exit if cleanup hangs.

## Production checklist

1. `SHARE_TOKEN_SECRET` — required, ≥ 32 chars, not the dev default. The API
   throws at startup otherwise.
2. `WEB_ORIGIN` — required in production; drives CORS and share-link URLs.
3. `USE_MOCK_PROVIDERS=false` + provider keys, or accept fixture data knowingly.
4. Put the API behind a proxy that **disables response buffering** for
   `/api/v1/journeys/*/stream` (the endpoint sends `X-Accel-Buffering: no` and
   `Cache-Control: no-transform` to help).
5. Decide on persistence before running more than one replica.
