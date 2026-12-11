import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ENV_KEYS = [
  "NODE_ENV",
  "SHARE_TOKEN_SECRET",
  "WEB_ORIGIN",
  "USE_MOCK_PROVIDERS",
  "PORT",
] as const;

async function freshLoadConfig(): Promise<ReturnType<typeof import("../config.js")["loadConfig"]>> {
  vi.resetModules();
  const mod = await import("../config.js");
  return mod.loadConfig();
}

describe("loadConfig", () => {
  const original: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) original[key] = process.env[key];
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  });

  it("refuses to start in production without a share secret", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.SHARE_TOKEN_SECRET;
    process.env.WEB_ORIGIN = "https://railvista.example";
    await expect(freshLoadConfig()).rejects.toThrow(/SHARE_TOKEN_SECRET/);
  });

  it("refuses to start in production with the dev default secret", async () => {
    process.env.NODE_ENV = "production";
    process.env.SHARE_TOKEN_SECRET = "railvista-dev-share-secret-change-in-prod";
    process.env.WEB_ORIGIN = "https://railvista.example";
    await expect(freshLoadConfig()).rejects.toThrow(/SHARE_TOKEN_SECRET/);
  });

  it("refuses short secrets in production", async () => {
    process.env.NODE_ENV = "production";
    process.env.SHARE_TOKEN_SECRET = "too-short";
    process.env.WEB_ORIGIN = "https://railvista.example";
    await expect(freshLoadConfig()).rejects.toThrow(/at least 32/);
  });

  it("requires WEB_ORIGIN in production", async () => {
    process.env.NODE_ENV = "production";
    process.env.SHARE_TOKEN_SECRET = "a".repeat(48);
    delete process.env.WEB_ORIGIN;
    await expect(freshLoadConfig()).rejects.toThrow(/WEB_ORIGIN/);
  });

  it("allows the dev fallback outside production", async () => {
    process.env.NODE_ENV = "development";
    delete process.env.SHARE_TOKEN_SECRET;
    const config = await freshLoadConfig();
    expect(config.env).toBe("development");
    expect(config.shareTokenSecret).toBe("railvista-dev-share-secret-change-in-prod");
  });

  it("defaults to fixture providers unless explicitly disabled", async () => {
    delete process.env.USE_MOCK_PROVIDERS;
    expect((await freshLoadConfig()).useMockProviders).toBe(true);

    process.env.USE_MOCK_PROVIDERS = "false";
    expect((await freshLoadConfig()).useMockProviders).toBe(false);
  });
});
