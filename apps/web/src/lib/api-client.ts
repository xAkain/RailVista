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

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly retryable: boolean
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

async function fetchApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const json = (await res.json()) as ApiResponse<T> | ApiErrorResponse;
  if (!res.ok || "error" in json) {
    const err = "error" in json ? json.error : null;
    throw new ApiClientError(
      err?.code ?? "UPSTREAM_UNAVAILABLE",
      err?.message ?? "Request failed",
      err?.retryable ?? res.status >= 500
    );
  }
  return json.data;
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
