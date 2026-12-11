import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { PublicSharedJourney, ShareLinkPayload } from "@railvista/contracts";
import { TtlMap } from "../cache/ttl-map.js";
import type { JourneyService } from "../journey/journey-service.js";
import { parseJourneyId } from "../journey/journey-service.js";

interface StoredShare {
  tokenHash: string;
  journeyId: string;
  ownerSessionId: string;
  expiresAtMs: number;
  revokedAt: string | null;
}

export type ShareRevokeResult = "revoked" | "not_found" | "forbidden";

const MAX_SHARES = 5_000;
const ABSOLUTE_MAX_TTL_MS = 48 * 3600_000;

export class ShareService {
  private readonly sharesByHash = new TtlMap<StoredShare>({
    maxEntries: MAX_SHARES,
    sweepIntervalMs: 5 * 60_000,
  });

  constructor(
    private readonly secret: string,
    private readonly journeyService: JourneyService
  ) {}

  private hashToken(token: string): string {
    return createHmac("sha256", this.secret).update(token).digest("hex");
  }

  createShare(
    journeyId: string,
    ownerSessionId: string,
    expiresInHours = 24,
    webOrigin = "http://localhost:3000"
  ): ShareLinkPayload {
    const parsed = parseJourneyId(journeyId);
    if (!parsed) {
      throw new Error("Invalid journeyId");
    }
    const ttlHours = Math.min(48, Math.max(1, expiresInHours));
    const token = randomBytes(24).toString("base64url");
    const tokenHash = this.hashToken(token);
    const expiresAtMs = Date.now() + ttlHours * 3600_000;

    this.sharesByHash.set(
      tokenHash,
      {
        tokenHash,
        journeyId,
        ownerSessionId,
        expiresAtMs,
        revokedAt: null,
      },
      // Retain revoked/expired records for a grace period so repeated resolves
      // return a stable "expired" answer instead of a hard miss.
      ABSOLUTE_MAX_TTL_MS
    );

    return {
      token,
      url: `${webOrigin}/share/${token}`,
      expiresAt: new Date(expiresAtMs).toISOString(),
      journeyId,
    };
  }

  async resolveShare(token: string): Promise<PublicSharedJourney | null> {
    const tokenHash = this.hashToken(token);
    const record = this.sharesByHash.get(tokenHash);
    if (!record || record.revokedAt || Date.now() > record.expiresAtMs) {
      return null;
    }

    const parsed = parseJourneyId(record.journeyId);
    if (!parsed) return null;

    const { view } = await this.journeyService.getJourneyView(
      parsed.trainNumber,
      parsed.journeyDate
    );

    return {
      shareToken: token,
      expiresAt: new Date(record.expiresAtMs).toISOString(),
      journey: view,
      disclaimer:
        "Read-only shared journey view. Data may be delayed and is not an official Indian Railways service.",
    };
  }

  /**
   * Revoke a share link.
   *
   * Fails closed: a caller must present the same session id that created the
   * link. Anonymous callers can never revoke a share (previously, omitting the
   * header bypassed the ownership check entirely).
   */
  revokeShare(token: string, requesterSessionId?: string | null): ShareRevokeResult {
    if (!requesterSessionId) return "not_found";
    const tokenHash = this.hashToken(token);
    const record = this.sharesByHash.get(tokenHash);
    // Do not distinguish "missing" from "not yours" to avoid token probing.
    if (!record) return "not_found";
    if (!this.safeEqual(record.ownerSessionId, requesterSessionId)) return "forbidden";
    if (record.revokedAt) return "revoked";
    record.revokedAt = new Date().toISOString();
    return "revoked";
  }

  /** Number of retained share records (diagnostics/tests). */
  get size(): number {
    return this.sharesByHash.size;
  }

  private safeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  }
}
