"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import type { PublicSharedJourney } from "@railvista/contracts";
import { JourneyWorkspace } from "@/components/JourneyWorkspace";
import { TopNavigation } from "@/components/TopNavigation";
import { getShareApi } from "@/lib/api-client";

export default function SharedJourneyPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [shared, setShared] = useState<PublicSharedJourney | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getShareApi(token)
      .then((data) => {
        if (!cancelled) setShared(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "This shared journey link is no longer available."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (loading) {
    return (
      <div style={{ minHeight: "100vh" }}>
        <TopNavigation readOnlyShare />
        <main className="rv-container" style={{ paddingTop: "24px" }}>
          <div className="rv-skeleton" style={{ height: "48px", width: "55%", marginBottom: "20px" }} />
          <div className="rv-skeleton rv-map-shell" />
        </main>
      </div>
    );
  }

  if (error || !shared) {
    return (
      <div style={{ minHeight: "100vh" }}>
        <TopNavigation readOnlyShare />
        <main className="rv-container" style={{ paddingTop: "48px", maxWidth: "540px" }}>
          <div
            style={{
              padding: "24px",
              borderRadius: "var(--radius-card)",
              border: "1px solid var(--border)",
              backgroundColor: "var(--surface)",
            }}
          >
            <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 600 }}>
              Shared link unavailable
            </h1>
            <p style={{ margin: "8px 0 18px", fontSize: "14px", color: "var(--text-secondary)" }}>
              {error ?? "This share link has expired or been revoked. Search for the train manually on RailVista."}
            </p>
            <Link
              href="/"
              style={{
                display: "inline-block",
                padding: "9px 14px",
                borderRadius: "10px",
                backgroundColor: "var(--accent)",
                color: "#ffffff",
                fontSize: "13px",
                fontWeight: 500,
              }}
            >
              Search trains on RailVista
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <JourneyWorkspace
      initialJourney={shared.journey}
      readOnlyShare
      shareDisclaimer={shared.disclaimer}
    />
  );
}
