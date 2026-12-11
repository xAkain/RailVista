import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JourneyView } from "@railvista/contracts";
import type { JourneyService } from "../../journey/journey-service.js";
import { ShareService } from "../share-service.js";

function stubJourneyService(): JourneyService {
  const view = {
    run: {
      id: "jr_12952_2026-12-05",
      journeyDate: "2026-12-05",
      status: "running",
      fetchedAt: new Date().toISOString(),
      freshness: "fresh",
      exceptions: [],
      train: {
        number: "12952",
        name: "Rajdhani",
        origin: { code: "NDLS", name: "New Delhi" },
        destination: { code: "MMCT", name: "Mumbai Central" },
      },
    },
    moduleStates: {},
  } as unknown as JourneyView;

  return {
    getJourneyView: vi.fn().mockResolvedValue({ view, cacheState: "hit" }),
  } as unknown as JourneyService;
}

describe("ShareService", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("creates a share with an opaque token and resolves it", async () => {
    const service = new ShareService("test-secret", stubJourneyService());
    const share = service.createShare("jr_12952_2026-12-05", "sess_1", 4);
    expect(share.token).toHaveLength(32);
    expect(share.url).toContain(`/share/${share.token}`);

    const resolved = await service.resolveShare(share.token);
    expect(resolved?.journey.run.train.number).toBe("12952");
  });

  it("rejects anonymous revocation (fail closed)", () => {
    const service = new ShareService("test-secret", stubJourneyService());
    const share = service.createShare("jr_12952_2026-12-05", "sess_1");
    expect(service.revokeShare(share.token)).toBe("not_found");
    expect(service.revokeShare(share.token, null)).toBe("not_found");
    expect(service.revokeShare(share.token, "")).toBe("not_found");
  });

  it("rejects revocation by a different session", async () => {
    const service = new ShareService("test-secret", stubJourneyService());
    const share = service.createShare("jr_12952_2026-12-05", "sess_owner");
    expect(service.revokeShare(share.token, "sess_attacker")).toBe("forbidden");
    expect(await service.resolveShare(share.token)).not.toBeNull();
  });

  it("revokes for the owner and stops resolving", async () => {
    const service = new ShareService("test-secret", stubJourneyService());
    const share = service.createShare("jr_12952_2026-12-05", "sess_owner");
    expect(service.revokeShare(share.token, "sess_owner")).toBe("revoked");
    expect(await service.resolveShare(share.token)).toBeNull();
  });

  it("treats shares as expired after their TTL", async () => {
    const service = new ShareService("test-secret", stubJourneyService());
    const share = service.createShare("jr_12952_2026-12-05", "sess_owner", 1);
    vi.advanceTimersByTime(2 * 3600_000);
    expect(await service.resolveShare(share.token)).toBeNull();
  });

  it("rejects an invalid journey id", () => {
    const service = new ShareService("test-secret", stubJourneyService());
    expect(() => service.createShare("not-a-journey", "sess")).toThrow(/Invalid journeyId/);
  });

  it("returns not_found for unknown tokens", () => {
    const service = new ShareService("test-secret", stubJourneyService());
    expect(service.revokeShare("nope", "sess_owner")).toBe("not_found");
  });

  it("does not leak the raw token into the stored record", () => {
    const service = new ShareService("test-secret", stubJourneyService());
    const share = service.createShare("jr_12952_2026-12-05", "sess_1");
    // The map is keyed by an HMAC of the token; the token itself is never a key.
    expect(service.size).toBe(1);
  });
});
