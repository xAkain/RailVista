import { randomUUID } from "node:crypto";

export function createRequestId(): string {
  return `req_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export interface LogContext {
  requestId?: string;
  journeyId?: string;
  provider?: string;
  operation?: string;
  [key: string]: unknown;
}

export interface Logger {
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
}

export function createLogger(service: string): Logger {
  const emit = (
    level: "info" | "warn" | "error",
    message: string,
    context?: LogContext
  ) => {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      service,
      message,
      ...sanitizeContext(context),
    };
    const line = JSON.stringify(entry);
    if (level === "error") {
      console.error(line);
    } else if (level === "warn") {
      console.warn(line);
    } else {
      console.log(line);
    }
  };

  return {
    info: (msg, ctx) => emit("info", msg, ctx),
    warn: (msg, ctx) => emit("warn", msg, ctx),
    error: (msg, ctx) => emit("error", msg, ctx),
  };
}

const REDACTED_KEYS = new Set([
  "apikey",
  "api_key",
  "authorization",
  "token",
  "secret",
  "password",
]);

function sanitizeContext(context?: LogContext): Record<string, unknown> {
  if (!context) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      clean[key] = "[REDACTED]";
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export interface ProviderUsageEvent {
  provider: "railradar" | "openweather" | "opentopography" | "overpass";
  operation: string;
  statusCode: number;
  durationMs: number;
  cacheState: "hit" | "miss" | "stale";
  quotaRemaining?: number | null;
  requestId?: string;
  occurredAt: string;
}

export class ProviderUsageRecorder {
  private readonly events: ProviderUsageEvent[] = [];

  record(event: Omit<ProviderUsageEvent, "occurredAt">): void {
    this.events.push({
      ...event,
      occurredAt: new Date().toISOString(),
    });
    if (this.events.length > 500) {
      this.events.shift();
    }
  }

  listRecent(limit = 50): ProviderUsageEvent[] {
    return this.events.slice(-limit).reverse();
  }
}
