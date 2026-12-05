"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import type { JourneyView } from "@railvista/contracts";
import { JourneyWorkspace } from "@/components/JourneyWorkspace";
import { TopNavigation } from "@/components/TopNavigation";
import { getJourneyApi } from "@/lib/api-client";

export default function TrainJourneyPage({
  params,
}: {
  params: Promise<{ number: string; date: string }>;
}) {
  const { number, date } = use(params);
  const [journey, setJourney] = useState<JourneyView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getJourneyApi(number, date);
      setJourney(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Live train data is temporarily unavailable."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [number, date]);

  if (loading) {
    return (
      <div style={{ minHeight: "100vh" }}>
        <TopNavigation showSearch />
        <main className="rv-container" style={{ paddingTop: "24px" }}>
          <div className="rv-skeleton" style={{ height: "48px", width: "60%", marginBottom: "20px" }} />
          <div className="rv-journey-grid">
            <div className="rv-skeleton rv-map-shell" />
            <div className="rv-skeleton" style={{ height: "420px" }} />
          </div>
        </main>
      </div>
    );
  }

  if (error || !journey) {
    return (
      <div style={{ minHeight: "100vh" }}>
        <TopNavigation showSearch />
        <main className="rv-container" style={{ paddingTop: "48px", maxWidth: "560px" }}>
          <div
            style={{
              padding: "24px",
              borderRadius: "var(--radius-card)",
              border: "1px solid var(--border)",
              backgroundColor: "var(--surface)",
            }}
          >
            <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 600 }}>
              Journey unavailable
            </h1>
            <p style={{ margin: "8px 0 18px", fontSize: "14px", color: "var(--text-secondary)" }}>
              {error ?? "Could not load this train run."}
            </p>
            <div style={{ display: "flex", gap: "10px" }}>
              <button
                type="button"
                onClick={load}
                style={{
                  padding: "8px 14px",
                  borderRadius: "10px",
                  border: "none",
                  backgroundColor: "var(--accent)",
                  color: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Retry
              </button>
              <Link
                href="/"
                style={{
                  padding: "8px 14px",
                  borderRadius: "10px",
                  border: "1px solid var(--border)",
                  fontSize: "13px",
                  fontWeight: 500,
                }}
              >
                Search another train
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return <JourneyWorkspace initialJourney={journey} />;
}
