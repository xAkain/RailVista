import type {
  ApiErrorResponse,
  ApiResponse,
  GeoFeature,
  GeoFeatureCategory,
  JourneyAnalytics,
  JourneyRoute,
  JourneyView,
  PublicSharedJourney,
  RouteWeatherResponse,
  ShareLinkPayload,
  TrainSearchResult,
} from "@railvista/contracts";

// Always use the same-origin endpoint. The Next.js rewrite proxies it to the
// API server, so a stale NEXT_PUBLIC_API_BASE_URL (often localhost in old .env
// files) cannot send browser requests to an unreachable host.
const API_BASE = "/api/v1";

const DEFAULT_TIMEOUT_MS = 15_000;

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly retryable: boolean,
    public readonly status?: number
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

async function readJsonBody(res: Response): Promise<unknown> {
  if (res.status === 204 || res.headers.get("content-length") === "0") {
    return null;
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) {
    // e.g. an HTML error page from a proxy: do not attempt to parse it.
    await res.text().catch(() => undefined);
    return null;
  }
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof (value as { error?: unknown }).error === "object"
  );
}

function isApiResponse(value: unknown): value is ApiResponse<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "data" in value &&
    "meta" in value
  );
}

async function fetchApi<T>(path: string, init?: RequestInit): Promise<T> {
  const { signal: callerSignal, ...rest } = init ?? {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort();
    else callerSignal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    // Preserve caller cancellation so debounced searches don't report a false
    // outage when the user types another character before the request finishes.
    if (controller.signal.aborted && callerSignal?.aborted) {
      throw new DOMException("The request was aborted", "AbortError");
    }
    // Network failure, DNS failure, CORS rejection or timeout.
    throw new ApiClientError(
      "UPSTREAM_UNAVAILABLE",
      "Could not reach the RailVista API. Check that the API server is running and reachable.",
      true
    );
  } finally {
    clearTimeout(timer);
  }

  const body = await readJsonBody(res);

  if (!res.ok || isApiErrorResponse(body)) {
    const err = isApiErrorResponse(body) ? body.error : null;
    throw new ApiClientError(
      err?.code ?? (res.status === 404 ? "NOT_FOUND" : "UPSTREAM_UNAVAILABLE"),
      err?.message ?? `Request failed with status ${res.status}`,
      err?.retryable ?? (res.status >= 500 || res.status === 429),
      res.status
    );
  }

  if (!isApiResponse(body)) {
    throw new ApiClientError(
      "UPSTREAM_UNAVAILABLE",
      "The API returned an unexpected response shape.",
      true,
      res.status
    );
  }

  return body.data as T;
}

export function searchTrainsApi(
  query: string,
  signal?: AbortSignal
): Promise<{ items: TrainSearchResult[] }> {
  return fetchApi(`/trains/search?q=${encodeURIComponent(query)}&limit=10`, {
    signal,
  });
}

export function getJourneyApi(
  trainNumber: string,
  journeyDate: string
): Promise<JourneyView> {
  return fetchApi(
    `/journeys/${encodeURIComponent(trainNumber)}/${encodeURIComponent(journeyDate)}`
  );
}

export function getJourneyRouteApi(journeyId: string): Promise<JourneyRoute> {
  return fetchApi(`/journeys/${encodeURIComponent(journeyId)}/route`);
}

export function refreshJourneyApi(journeyId: string): Promise<JourneyView> {
  return fetchApi(`/journeys/${encodeURIComponent(journeyId)}/refresh`, {
    method: "POST",
    body: JSON.stringify({ force: false }),
  });
}

export function getJourneyLiveSnapshotApi(
  journeyId: string,
  signal?: AbortSignal
): Promise<JourneyView> {
  return fetchApi(`/journeys/${encodeURIComponent(journeyId)}/live`, { signal });
}

export function getJourneyAnalyticsApi(
  journeyId: string
): Promise<JourneyAnalytics> {
  return fetchApi(`/journeys/${encodeURIComponent(journeyId)}/analytics`);
}

export function getJourneyWeatherApi(
  journeyId: string
): Promise<RouteWeatherResponse> {
  return fetchApi(`/journeys/${encodeURIComponent(journeyId)}/weather`);
}

export function getJourneyPlacesApi(
  journeyId: string,
  categories: GeoFeatureCategory[]
): Promise<{ items: GeoFeature[]; attribution: string; disclaimer: string }> {
  return fetchApi(
    `/journeys/${encodeURIComponent(journeyId)}/places?categories=${encodeURIComponent(categories.join(","))}`
  );
}

export function createShareApi(
  journeyId: string,
  sessionId: string
): Promise<ShareLinkPayload> {
  return fetchApi("/shares", {
    method: "POST",
    headers: { "x-session-id": sessionId },
    body: JSON.stringify({ journeyId, expiresInHours: 24 }),
  });
}

export function getShareApi(token: string): Promise<PublicSharedJourney> {
  return fetchApi(`/shares/${encodeURIComponent(token)}`);
}

export function getJourneyStreamUrl(journeyId: string): string {
  return `${API_BASE}/journeys/${encodeURIComponent(journeyId)}/stream`;
}
