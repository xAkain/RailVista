"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type {
  AppThemePreference,
  MapThemePreference,
  UnitsPreference,
} from "@railvista/contracts";
import { TopNavigation } from "@/components/TopNavigation";
import { useAppState } from "@/hooks/use-preferences";

export default function SettingsPage() {
  const { preferences, updatePreferences, toast } = useAppState();

  return (
    <div style={{ minHeight: "100vh" }}>
      <TopNavigation showSearch />
      <main className="rv-container" style={{ maxWidth: "720px", paddingTop: "28px", paddingBottom: "48px" }}>
        <Link
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            fontSize: "13px",
            color: "var(--text-secondary)",
            marginBottom: "16px",
          }}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to dashboard</span>
        </Link>

        <h1 style={{ margin: "0 0 20px", fontSize: "24px", fontWeight: 600 }}>
          Settings
        </h1>

        <div
          style={{
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-card)",
            backgroundColor: "var(--surface)",
            overflow: "hidden",
          }}
        >
          {/* App Appearance */}
          <div style={{ padding: "18px 20px", borderBottom: "1px solid var(--border)" }}>
            <div style={{ fontSize: "15px", fontWeight: 600 }}>Application theme</div>
            <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "10px" }}>
              Light shell is default; map stays dark unless overridden below.
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              {(["light", "dark", "system"] as AppThemePreference[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={preferences.theme === mode}
                  onClick={() => {
                    updatePreferences({ theme: mode });
                    toast(`Theme set to ${mode}`);
                  }}
                  style={{
                    padding: "7px 14px",
                    borderRadius: "8px",
                    border: "1px solid",
                    borderColor:
                      preferences.theme === mode ? "var(--accent)" : "var(--border)",
                    backgroundColor:
                      preferences.theme === mode ? "var(--accent-soft)" : "var(--surface)",
                    color:
                      preferences.theme === mode ? "var(--accent)" : "var(--text-primary)",
                    fontSize: "13px",
                    fontWeight: 500,
                    cursor: "pointer",
                    textTransform: "capitalize",
                  }}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Map Style */}
          <div style={{ padding: "18px 20px", borderBottom: "1px solid var(--border)" }}>
            <div style={{ fontSize: "15px", fontWeight: 600 }}>Map cartography theme</div>
            <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "10px" }}>
              Independent from application shell theme.
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              {(["dark", "light"] as MapThemePreference[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={preferences.mapTheme === mode}
                  onClick={() => {
                    updatePreferences({ mapTheme: mode });
                    toast(`Map style set to ${mode}`);
                  }}
                  style={{
                    padding: "7px 14px",
                    borderRadius: "8px",
                    border: "1px solid",
                    borderColor:
                      preferences.mapTheme === mode ? "var(--accent)" : "var(--border)",
                    backgroundColor:
                      preferences.mapTheme === mode ? "var(--accent-soft)" : "var(--surface)",
                    color:
                      preferences.mapTheme === mode ? "var(--accent)" : "var(--text-primary)",
                    fontSize: "13px",
                    fontWeight: 500,
                    cursor: "pointer",
                    textTransform: "capitalize",
                  }}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Units */}
          <div style={{ padding: "18px 20px", borderBottom: "1px solid var(--border)" }}>
            <div style={{ fontSize: "15px", fontWeight: 600 }}>Units</div>
            <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "10px" }}>
              Distance, speed, and temperature formatting.
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              {(
                [
                  { id: "metric", label: "Metric (km, °C)" },
                  { id: "imperial", label: "Imperial (mi, °F)" },
                ] as { id: UnitsPreference; label: string }[]
              ).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  aria-pressed={preferences.units === u.id}
                  onClick={() => {
                    updatePreferences({ units: u.id });
                    toast(`Units set to ${u.id}`);
                  }}
                  style={{
                    padding: "7px 14px",
                    borderRadius: "8px",
                    border: "1px solid",
                    borderColor:
                      preferences.units === u.id ? "var(--accent)" : "var(--border)",
                    backgroundColor:
                      preferences.units === u.id ? "var(--accent-soft)" : "var(--surface)",
                    color:
                      preferences.units === u.id ? "var(--accent)" : "var(--text-primary)",
                    fontSize: "13px",
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reduced Motion */}
          <div
            style={{
              padding: "18px 20px",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div>
              <div style={{ fontSize: "15px", fontWeight: 600 }}>Reduce motion</div>
              <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                Disables marker interpolation and map easing transitions.
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="Reduce motion"
              checked={preferences.reducedMotion}
              onChange={(e) =>
                updatePreferences({ reducedMotion: e.target.checked })
              }
              style={{ width: "18px", height: "18px", cursor: "pointer" }}
            />
          </div>

          {/* Attribution & Disclaimer */}
          <div style={{ padding: "18px 20px", backgroundColor: "var(--surface-muted)" }}>
            <div style={{ fontSize: "14px", fontWeight: 600, marginBottom: "6px" }}>
              Data sources & disclaimer
            </div>
            <p style={{ margin: 0, fontSize: "12px", color: "var(--text-secondary)", lineHeight: 1.6 }}>
              RailVista is an independent passenger travel companion and is not
              affiliated with Indian Railways, CRIS, or IRCTC. Live status,
              route geometry, terrain elevation, weather, and mapped nearby
              places are sourced from RailRadar, MapTiler/MapLibre, OpenWeather,
              OpenTopography, and OpenStreetMap contributors. Confirm critical
              travel decisions via official railway channels.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
