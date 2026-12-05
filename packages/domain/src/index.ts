import type {
  DelaySample,
  DelayTrendDirection,
  Freshness,
  JourneyStop,
  RouteSummary,
  TrainRun,
} from "@railvista/contracts";

export function normalizeTrainNumber(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function resolveJourneyDate(
  input?: string | Date | null,
  timeZone = "Asia/Kolkata"
): string {
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  const date = input instanceof Date ? input : input ? new Date(input) : new Date();
  if (Number.isNaN(date.getTime())) {
    return formatDateInTimeZone(new Date(), timeZone);
  }
  return formatDateInTimeZone(date, timeZone);
}

function formatDateInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatStationTime(
  isoTimestamp: string | null | undefined,
  timeZone = "Asia/Kolkata"
): string | null {
  if (!isoTimestamp) return null;
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(parsed);
}

export function calculateProgress(
  coveredKm: number | null | undefined,
  totalKm: number | null | undefined
): number | null {
  if (
    coveredKm == null ||
    totalKm == null ||
    !Number.isFinite(coveredKm) ||
    !Number.isFinite(totalKm) ||
    totalKm <= 0
  ) {
    return null;
  }
  return Math.min(100, Math.max(0, (coveredKm / totalKm) * 100));
}

export function calculateRemainingDistance(
  coveredKm: number | null | undefined,
  totalKm: number | null | undefined
): number | null {
  if (
    coveredKm == null ||
    totalKm == null ||
    !Number.isFinite(coveredKm) ||
    !Number.isFinite(totalKm) ||
    totalKm < 0
  ) {
    return null;
  }
  return Math.max(0, Number((totalKm - coveredKm).toFixed(2)));
}

export function classifyFreshness(
  lastUpdatedAt: string | null | undefined,
  nowMs = Date.now(),
  thresholds = { freshSeconds: 90, agingSeconds: 180 }
): Freshness {
  if (!lastUpdatedAt) return "unavailable";
  const updatedMs = new Date(lastUpdatedAt).getTime();
  if (Number.isNaN(updatedMs)) return "unavailable";
  const ageSeconds = Math.max(0, (nowMs - updatedMs) / 1000);
  if (ageSeconds <= thresholds.freshSeconds) return "fresh";
  if (ageSeconds <= thresholds.agingSeconds) return "aging";
  return "stale";
}

export function formatRelativeAge(
  isoTimestamp: string | null | undefined,
  nowMs = Date.now()
): string {
  if (!isoTimestamp) return "Update time unavailable";
  const updatedMs = new Date(isoTimestamp).getTime();
  if (Number.isNaN(updatedMs)) return "Update time unavailable";
  const ageSeconds = Math.max(0, Math.floor((nowMs - updatedMs) / 1000));
  if (ageSeconds < 5) return "Updated just now";
  if (ageSeconds < 60) return `Updated ${ageSeconds} sec ago`;
  const ageMinutes = Math.floor(ageSeconds / 60);
  if (ageMinutes < 60) return `Updated ${ageMinutes} min ago`;
  const ageHours = Math.floor(ageMinutes / 60);
  return `Updated ${ageHours} hr ago`;
}

export function deriveDelayTrend(
  samples: DelaySample[],
  thresholdMinutes = 3
): DelayTrendDirection {
  const ordered = [...samples]
    .filter((s) => Number.isFinite(s.delayMinutes) && !Number.isNaN(new Date(s.observedAt).getTime()))
    .sort((a, b) => new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime());

  if (ordered.length < 3) {
    return "insufficient_data";
  }

  const splitIndex = Math.max(1, Math.floor(ordered.length / 2));
  const priorWindow = ordered.slice(0, splitIndex);
  const recentWindow = ordered.slice(splitIndex);

  const avg = (items: DelaySample[]) =>
    items.reduce((sum, item) => sum + item.delayMinutes, 0) / items.length;

  const delta = avg(recentWindow) - avg(priorWindow);
  if (delta <= -thresholdMinutes) return "improving";
  if (delta >= thresholdMinutes) return "worsening";
  return "stable";
}

export function selectForecastForArrival<T extends { timestamp: string }>(
  forecasts: T[],
  etaIso: string | null | undefined,
  maxDeltaMinutes = 180
): {
  forecast: T | null;
  etaAligned: boolean;
  alignmentNote: string | null;
} {
  if (forecasts.length === 0) {
    return {
      forecast: null,
      etaAligned: false,
      alignmentNote: "Forecast unavailable",
    };
  }
  if (!etaIso) {
    return {
      forecast: forecasts[0] ?? null,
      etaAligned: false,
      alignmentNote: "ETA unavailable; showing nearest forecast window",
    };
  }
  const etaMs = new Date(etaIso).getTime();
  if (Number.isNaN(etaMs)) {
    return {
      forecast: forecasts[0] ?? null,
      etaAligned: false,
      alignmentNote: "ETA unavailable; showing nearest forecast window",
    };
  }

  let best: T | null = null;
  let bestDiffMs = Infinity;

  for (const item of forecasts) {
    const itemMs = new Date(item.timestamp).getTime();
    if (Number.isNaN(itemMs)) continue;
    const diff = Math.abs(itemMs - etaMs);
    if (diff < bestDiffMs) {
      bestDiffMs = diff;
      best = item;
    }
  }

  if (!best) {
    return {
      forecast: null,
      etaAligned: false,
      alignmentNote: "Forecast unavailable",
    };
  }

  const diffMinutes = bestDiffMs / 60000;
  const etaAligned = diffMinutes <= maxDeltaMinutes;
  return {
    forecast: best,
    etaAligned,
    alignmentNote: etaAligned
      ? null
      : "Forecast time differs from estimated arrival",
  };
}

export function sanitizeProviderText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildRouteSummary(
  run: TrainRun,
  stops: JourneyStop[],
  totalDistanceKm: number | null
): RouteSummary {
  const halts = stops.filter((s) => s.isHalt);
  const firstStop = halts[0];
  const lastStop = halts[halts.length - 1];

  let estimatedDurationMinutes: number | null = null;
  const startIso = firstStop?.scheduledDeparture ?? firstStop?.scheduledArrival;
  const endIso = lastStop?.estimatedArrival ?? lastStop?.scheduledArrival;
  if (startIso && endIso) {
    const diffMs = new Date(endIso).getTime() - new Date(startIso).getTime();
    if (Number.isFinite(diffMs) && diffMs > 0) {
      estimatedDurationMinutes = Math.round(diffMs / 60000);
    }
  }

  const majorSegments: string[] = [];
  if (halts.length >= 3) {
    const mid = halts[Math.floor(halts.length / 2)];
    if (mid) {
      majorSegments.push(`${run.train.origin.name} → ${mid.station.name}`);
      majorSegments.push(`${mid.station.name} → ${run.train.destination.name}`);
    }
  } else {
    majorSegments.push(`${run.train.origin.name} → ${run.train.destination.name}`);
  }

  return {
    origin: run.train.origin,
    destination: run.train.destination,
    totalDistanceKm,
    haltCount: halts.length,
    estimatedDurationMinutes,
    status: run.status,
    majorSegments,
  };
}

export function formatDelayLabel(delayMinutes: number | null | undefined, status: TrainRun["status"]): string {
  if (status === "cancelled") return "Cancelled";
  if (status === "partially_cancelled") return "Partially cancelled";
  if (status === "diverted") {
    return delayMinutes != null && delayMinutes > 0
      ? `Diverted · ${delayMinutes} min late`
      : "Diverted";
  }
  if (status === "completed") return "Completed";
  if (status === "not_running") return "Not running";
  if (delayMinutes == null) return "Status unavailable";
  if (delayMinutes < -1) return `${Math.abs(delayMinutes)} min early`;
  if (delayMinutes <= 5) return delayMinutes === 0 ? "On time" : `On time (${delayMinutes} min)`;
  return `${delayMinutes} min late`;
}
