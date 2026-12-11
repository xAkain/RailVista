# RailVista

Map-first live train journey companion for Indian passenger rail. A pnpm
monorepo with a Fastify API and a Next.js web app sharing typed contracts,
domain rules and geo helpers.

## Quick start

```bash
corepack enable            # pnpm 9
pnpm install
cp .env.example .env       # optional; sensible dev defaults apply
pnpm dev                   # builds packages/*, then API :4000 + web :3000
```

Open <http://localhost:3000> and try train **12952** — that fixture is loaded
with the API in fixture mode, so nothing else is required.

`pnpm dev` compiles `packages/*` once before starting the apps. **Both** apps
resolve the shared packages through their built `dist/` entrypoints, so a clean
clone must build them first — without that step the API dies with
`ERR_MODULE_NOT_FOUND` and every web page 500s with
`Module not found: Can't resolve '@railvista/domain'`.

If you are editing a shared package, run `pnpm dev:libs` in a second terminal to
rebuild it on change.

The API runs in **fixture mode by default** (`USE_MOCK_PROVIDERS` is unset →
`true`): every train, route, elevation profile and nearby place comes from
deterministic fixtures in `apps/api/src/modules/providers/fixtures.ts`, so the
app works with no API keys and no network. Set `USE_MOCK_PROVIDERS=false` plus
the provider keys to hit the live HTTP adapters.

**Node 20.12+ is required** (the API uses `process.loadEnvFile`, with a built-in
fallback parser for older runtimes).

## Layout

| Path | Purpose |
| --- | --- |
| `apps/api` | Fastify HTTP API (`/api/v1/*`) — see `apps/api/src/app.ts` |
| `apps/web` | Next.js App Router UI |
| `packages/contracts` | Shared types + Zod request schemas |
| `packages/domain` | Status text, delay trends, freshness rules |
| `packages/geo` | Turf-based route projection, elevation sampling, Overpass |
| `packages/observability` | Structured logger + provider usage recorder |
| `packages/ui` | Shared presentational components and design tokens |
| `infra` | Docker Compose (PostGIS + Redis) and SQL schema — see the caveat below |

## Scripts

```bash
pnpm dev        # build packages/*, then both apps in watch mode
pnpm dev:api    # API only (also builds packages/* first)
pnpm dev:web    # web only (also builds packages/* first)
pnpm dev:libs   # rebuild packages/* on change, for package iteration
pnpm test       # vitest (93 tests across API services, adapters and packages)
pnpm build:libs # emit declaration output for the shared packages only
pnpm typecheck  # build:libs, then tsc --noEmit for every workspace package
pnpm build      # build packages first, then both apps
pnpm verify     # typecheck + test + build (what CI runs)
```

Two ordering notes, both handled for you:

- **Tests** resolve the workspace packages to their TypeScript sources (see
  `vitest.config.ts`), so `pnpm test` works on a fresh clone with no prior build.
- **Typecheck** needs the shared packages to have emitted their `.d.ts` files,
  because `packages/*` reference each other through their built entrypoints.
  `pnpm typecheck` therefore runs `build:libs` first; a bare `tsc` in a
  sub-package on a clean clone would fail to resolve `@railvista/contracts`.

## API surface

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | Reports mode, per-provider state, storage backend |
| GET | `/api/v1/trains/search?q=` | Validated query, max 10 results |
| GET | `/api/v1/journeys/:trainNumber/:date` | Aggregated journey view |
| GET | `/api/v1/journeys/:journeyId/live` | Snapshot without route geometry |
| GET | `/api/v1/journeys/:journeyId/stream` | SSE: `journey.snapshot` / `.updated` / `.stale` / `.disruption` / `.completed` |
| POST | `/api/v1/journeys/:journeyId/refresh` | Force an upstream refresh (rate limited 5/min) |
| GET | `/api/v1/journeys/:journeyId/route` | GeoJSON LineString + stops |
| GET | `/api/v1/journeys/:journeyId/analytics` | Progress, delay trend, elevation profile |
| GET | `/api/v1/journeys/:journeyId/weather` | Current / next / destination forecasts |
| GET | `/api/v1/journeys/:journeyId/places` | Nearby OSM features; `categories` accepts `water,terrain,infrastructure,bridge,tunnel,attraction,settlement` |
| POST | `/api/v1/shares` | Requires `x-session-id` |
| GET | `/api/v1/shares/:token` | Public read-only view |
| DELETE | `/api/v1/shares/:token` | Owner only (`x-session-id`) |
| * | `/api/v1/me/*` | Preferences, favourites, recents; requires `x-user-id` |

### Identity model (interim)

There is no authentication yet. `x-session-id` identifies a share-link owner and
`x-user-id` identifies an account, and the API validates both (1–64 chars of
`[A-Za-z0-9_.:-]`). They are **spoofable client claims**: suitable only for local
development. Any public deployment must replace them with real auth before
per-user data is stored server-side.

## Storage caveat (important)

This build is **in-memory only**. There is no Postgres or Redis client anywhere
in the code; `infra/docker/docker-compose.yml` and
`infra/migrations/001_initial_schema.sql` define a schema that is not yet wired
up, and `DATABASE_URL` / `REDIS_URL` are not read by the API.

Consequences today:

- delay history, elevation profiles, share links and accounts are lost on restart
- state is per-process, so the API cannot scale horizontally
- the API reports `"storage": "in_memory"` from `/health`

All in-memory stores are bounded (TTL + LRU) so a long-running process cannot
grow without limit: journey caches 1000 keys, elevation profiles 500, delay
history 2000 journeys × 60 samples, shares 5000, accounts 10k.

## Production checklist

- `SHARE_TOKEN_SECRET` — the API **refuses to start** in production without a
  unique value of at least 32 characters (`openssl rand -hex 32`).
- `WEB_ORIGIN` — required in production; drives CORS and share URLs.
- `USE_MOCK_PROVIDERS=false` plus real provider keys, or ship knowingly on
  fixtures (the `/health` payload labels the mode either way).
- Persistence is unimplemented — see the caveat above.

## Data attribution

Map data © OpenStreetMap contributors. Weather via OpenWeather. Elevation via
OpenTopography. RailVista is not an official Indian Railways service and all
telemetry may be delayed or approximate.
