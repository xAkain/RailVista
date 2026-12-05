"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight, Clock, Star, Trash2, X } from "lucide-react";
import { resolveJourneyDate } from "@railvista/domain";
import { SearchCombobox } from "@/components/SearchCombobox";
import { TopNavigation } from "@/components/TopNavigation";
import { useAppState } from "@/hooks/use-preferences";

export default function DashboardPage() {
  const { favourites, toggleFavourite, recents, removeRecent, clearRecents } =
    useAppState();
  const todayIst = resolveJourneyDate(new Date(), "Asia/Kolkata");

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <TopNavigation />

      <main
        className="rv-container"
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: "clamp(36px, 8vh, 80px)",
          paddingBottom: "64px",
        }}
      >
        <div style={{ width: "100%", maxWidth: "680px" }}>
          <h1
            style={{
              margin: 0,
              fontSize: "clamp(24px, 3vw, 28px)",
              fontWeight: 600,
              lineHeight: 1.2,
              letterSpacing: "-0.02em",
            }}
          >
            Track a train
          </h1>
          <p
            style={{
              margin: "8px 0 24px",
              fontSize: "15px",
              color: "var(--text-secondary)",
            }}
          >
            Search by train number or name to inspect live running status, route
            progress, and station forecasts.
          </p>

          <SearchCombobox autoFocus />

          {favourites.length === 0 && recents.length === 0 ? (
            <div
              style={{
                marginTop: "32px",
                padding: "16px 20px",
                borderRadius: "var(--radius-card)",
                border: "1px solid var(--border)",
                backgroundColor: "var(--surface-muted)",
                fontSize: "13px",
                color: "var(--text-secondary)",
              }}
            >
              Try searching by a train number (e.g.{" "}
              <span className="rv-tabular" style={{ fontWeight: 600 }}>
                12952
              </span>
              ) or train name (e.g.{" "}
              <span style={{ fontWeight: 600 }}>Shatabdi</span>). Your saved
              favourites and recent searches appear here.
            </div>
          ) : null}

          {/* Favourite Trains */}
          {favourites.length > 0 ? (
            <section
              aria-label="Favourite trains"
              style={{ marginTop: "36px" }}
            >
              <h2
                style={{
                  margin: "0 0 8px",
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                }}
              >
                Favourite trains
              </h2>
              <div style={{ borderTop: "1px solid var(--border)" }}>
                {favourites.map((fav) => (
                  <div
                    key={fav.trainNumber}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "12px 4px",
                      borderBottom: "1px solid var(--border)",
                      gap: "12px",
                    }}
                  >
                    <Link
                      href={`/train/${encodeURIComponent(fav.trainNumber)}/${todayIst}`}
                      style={{
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                      }}
                    >
                      <Star
                        size={16}
                        fill="var(--accent)"
                        color="var(--accent)"
                        aria-hidden="true"
                      />
                      <div>
                        <div style={{ fontSize: "14px", fontWeight: 600 }}>
                          <span className="rv-tabular">{fav.trainNumber}</span> ·{" "}
                          {fav.trainName}
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                          {fav.origin.name} ({fav.origin.code}) →{" "}
                          {fav.destination.name} ({fav.destination.code})
                        </div>
                      </div>
                    </Link>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <button
                        type="button"
                        aria-label={`Remove ${fav.trainNumber} from favourites`}
                        onClick={() => toggleFavourite(fav)}
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "var(--text-muted)",
                          cursor: "pointer",
                          padding: "6px",
                        }}
                      >
                        <X size={15} />
                      </button>
                      <Link
                        href={`/train/${encodeURIComponent(fav.trainNumber)}/${todayIst}`}
                        aria-label={`Open ${fav.trainNumber}`}
                        style={{ color: "var(--text-muted)", display: "inline-flex" }}
                      >
                        <ChevronRight size={16} />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Recent Searches */}
          {recents.length > 0 ? (
            <section
              aria-label="Recent searches"
              style={{ marginTop: "32px" }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "8px",
                }}
              >
                <h2
                  style={{
                    margin: 0,
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  Recent searches
                </h2>
                <button
                  type="button"
                  onClick={clearRecents}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "var(--text-muted)",
                    fontSize: "12px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    cursor: "pointer",
                  }}
                >
                  <Trash2 size={12} aria-hidden="true" />
                  <span>Clear all</span>
                </button>
              </div>

              <div style={{ borderTop: "1px solid var(--border)" }}>
                {recents.map((item) => (
                  <div
                    key={`${item.trainNumber}_${item.journeyDate}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "12px 4px",
                      borderBottom: "1px solid var(--border)",
                      gap: "12px",
                    }}
                  >
                    <Link
                      href={`/train/${encodeURIComponent(item.trainNumber)}/${item.journeyDate}`}
                      style={{
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                      }}
                    >
                      <Clock
                        size={15}
                        color="var(--text-muted)"
                        aria-hidden="true"
                      />
                      <div>
                        <div style={{ fontSize: "14px", fontWeight: 600 }}>
                          <span className="rv-tabular">{item.trainNumber}</span> ·{" "}
                          {item.trainName}
                        </div>
                        <div
                          className="rv-tabular"
                          style={{ fontSize: "12px", color: "var(--text-secondary)" }}
                        >
                          {item.origin.code} → {item.destination.code} ·{" "}
                          {item.journeyDate}
                        </div>
                      </div>
                    </Link>
                    <button
                      type="button"
                      aria-label={`Remove ${item.trainNumber} from recent searches`}
                      onClick={() => removeRecent(item.trainNumber, item.journeyDate)}
                      style={{
                        border: "none",
                        background: "transparent",
                        color: "var(--text-muted)",
                        cursor: "pointer",
                        padding: "6px",
                      }}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </main>

      <footer
        className="rv-container"
        style={{
          paddingTop: "16px",
          paddingBottom: "24px",
          borderTop: "1px solid var(--border)",
          fontSize: "12px",
          color: "var(--text-muted)",
          textAlign: "center",
        }}
      >
        Independent passenger rail journey companion. Running status and ETAs depend on upstream telemetry.
      </footer>
    </div>
  );
}
