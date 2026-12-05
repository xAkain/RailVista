import { existsSync } from "node:fs";
import { resolve } from "node:path";

let envLoaded = false;

function ensureRootEnvLoaded() {
  if (envLoaded) return;
  envLoaded = true;
  const candidates = [
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "../../.env"),
  ];
  for (const filePath of candidates) {
    if (existsSync(filePath) && typeof process.loadEnvFile === "function") {
      process.loadEnvFile(filePath);
      break;
    }
  }
}

export interface AppConfig {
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
  const useMock = process.env.USE_MOCK_PROVIDERS !== "false";
  return {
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
    shareTokenSecret:
      process.env.SHARE_TOKEN_SECRET ?? "railvista-dev-share-secret-change-in-prod",
    pollIntervalMs: Number(process.env.POLL_INTERVAL_MS ?? 60_000),
  };
}
