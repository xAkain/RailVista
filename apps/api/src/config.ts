import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

let envLoaded = false;

/** Dev-only fallback. In production a real secret is mandatory — see loadConfig(). */
const DEV_SHARE_SECRET = "railvista-dev-share-secret-change-in-prod";
export const MIN_PRODUCTION_SECRET_LENGTH = 32;

function loadEnvFileCompat(filePath: string): void {
  // `process.loadEnvFile` only exists on Node >= 20.12. package.json advertises
  // node >= 20.0.0, so fall back to a tiny synchronous parser on older runtimes
  // instead of silently ignoring .env.
  const loader = (process as NodeJS.Process & {
    loadEnvFile?: (path?: string) => void;
  }).loadEnvFile;
  if (typeof loader === "function") {
    loader(filePath);
    return;
  }
  try {
    const raw = readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  } catch {
    // Missing/unreadable .env is not fatal; defaults apply.
  }
}

function ensureRootEnvLoaded() {
  if (envLoaded) return;
  envLoaded = true;
  const candidates = [
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "../../.env"),
  ];
  for (const filePath of candidates) {
    if (existsSync(filePath)) {
      loadEnvFileCompat(filePath);
      break;
    }
  }
}

export interface AppConfig {
  env: "development" | "test" | "production";
  port: number;
  webOrigin: string;
  useMockProviders: boolean;
  railradarApiKey: string;
  railradarBaseUrl: string;
  openweatherApiKey: string;
  openweatherBaseUrl: string;
  opentopographyApiKey: string;
  opentopographyDataset: string;
  overpassEndpoint: string;
  shareTokenSecret: string;
  pollIntervalMs: number;
}

export function loadConfig(): AppConfig {
  ensureRootEnvLoaded();
  const env =
    process.env.NODE_ENV === "production"
      ? "production"
      : process.env.NODE_ENV === "test"
        ? "test"
        : "development";
  const useMock = process.env.USE_MOCK_PROVIDERS !== "false";
  const shareTokenSecret = process.env.SHARE_TOKEN_SECRET ?? "";

  if (env === "production") {
    // Fail fast: a shipped dev default would let anyone forge share tokens.
    if (!shareTokenSecret || shareTokenSecret === DEV_SHARE_SECRET) {
      throw new Error(
        "SHARE_TOKEN_SECRET must be set to a unique value (>= 32 chars) in production."
      );
    }
    if (shareTokenSecret.length < MIN_PRODUCTION_SECRET_LENGTH) {
      throw new Error(
        `SHARE_TOKEN_SECRET must be at least ${MIN_PRODUCTION_SECRET_LENGTH} characters in production.`
      );
    }
    if (process.env.WEB_ORIGIN === undefined) {
      throw new Error("WEB_ORIGIN must be set in production (CORS + share URLs depend on it).");
    }
  }

  return {
    env,
    port: Number(process.env.PORT ?? 4000),
    webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    useMockProviders: useMock,
    railradarApiKey: process.env.RAILRADAR_API_KEY ?? "",
    railradarBaseUrl: process.env.RAILRADAR_BASE_URL ?? "https://api.railradar.in/v1",
    openweatherApiKey: process.env.OPENWEATHER_API_KEY ?? "",
    openweatherBaseUrl:
      process.env.OPENWEATHER_BASE_URL ?? "https://api.openweathermap.org/data/2.5",
    opentopographyApiKey: process.env.OPENTOPOGRAPHY_API_KEY ?? "",
    opentopographyDataset: process.env.OPENTOPOGRAPHY_DATASET ?? "COP30",
    overpassEndpoint:
      process.env.OVERPASS_ENDPOINT ?? "https://overpass-api.de/api/interpreter",
    shareTokenSecret: shareTokenSecret || DEV_SHARE_SECRET,
    pollIntervalMs: Number(process.env.POLL_INTERVAL_MS ?? 60_000),
  };
}
