import { createHmac, randomBytes } from "node:crypto";
import type { PublicSharedJourney, ShareLinkPayload } from "@railvista/contracts";
import type { JourneyService } from "../journey/journey-service.js";
import { parseJourneyId } from "../journey/journey-service.js";

interface StoredShare {
  tokenHash: string;
  journeyId: string;
  ownerSessionId: string;
  expiresAtMs: number;
  revokedAt: string | null;
}

export class ShareService {
  private readonly sharesByHash = new Map<string, StoredShare>();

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
    const token = randomBytes(24).toString("base64url");
    const tokenHash = this.hashToken(token);
    const expiresAtMs = Date.now() + Math.min(48, Math.max(1, expiresInHours)) * 3600_000;

    this.sharesByHash.set(tokenHash, {
      tokenHash,
      journeyId,
      ownerSessionId,
      expiresAtMs,
      revokedAt: null,
    });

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

  revokeShare(token: string, requesterSessionId?: string): boolean {
    const tokenHash = this.hashToken(token);
    const record = this.sharesByHash.get(tokenHash);
    if (!record) return false;
    if (requesterSessionId && record.ownerSessionId !== requesterSessionId) {
      return false;
    }
    record.revokedAt = new Date().toISOString();
    return true;
  }
}
