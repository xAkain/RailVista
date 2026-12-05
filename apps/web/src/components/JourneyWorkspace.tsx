"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  RefreshCw,
  Share2,
  Star,
  X,
} from "lucide-react";
import type {
  GeoFeature,
  GeoFeatureCategory,
  JourneyAnalytics,
  JourneyStop,
  JourneyView,
  MapLayerPreferences,
  RouteWeatherResponse,
} from "@railvista/contracts";
import { formatStationTime } from "@railvista/domain";
import { FreshnessIndicator, MetricCard, StatusPill } from "@railvista/ui";
import {
  createShareApi,
  getJourneyAnalyticsApi,
  getJourneyPlacesApi,
  getJourneyWeatherApi,
  refreshJourneyApi,
} from "@/lib/api-client";
import { useLiveJourney } from "@/hooks/use-live-journey";
import { useAppState } from "@/hooks/use-preferences";
import { AnalyticsSection, type WorkspaceTab } from "./AnalyticsSection";
import { JourneyMap } from "./JourneyMap";
import { TopNavigation } from "./TopNavigation";

export interface JourneyWorkspaceProps {
  initialJourney: JourneyView;
  readOnlyShare?: boolean;
  shareDisclaimer?: string;
}

export function JourneyWorkspace({
  initialJourney,
  readOnlyShare = false,
  shareDisclaimer,
}: JourneyWorkspaceProps) {
  const {
    preferences,
    updatePreferences,
    isFavourite,
    toggleFavourite,
    sessionId,
    toast,
  } = useAppState();

  const { journey, setJourney, connectionState } = useLiveJourney(
    initialJourney.run.id,
    initialJourney,
    true
  );

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [analytics, setAnalytics] = useState<JourneyAnalytics | null>(null);
  const [weather, setWeather] = useState<RouteWeatherResponse | null>(null);
  const [places, setPlaces] = useState<GeoFeature[]>([]);
  const [placesDisclaimer, setPlacesDisclaimer] = useState<string | undefined>();
  const [refreshing, setRefreshing] = useState(false);
  const [selectedStop, setSelectedStop] = useState<JourneyStop | null>(null);

  const currentView = journey ?? initialJourney;
  const journeyId = currentView.run.id;

  // Lazy-load secondary modules without blocking primary journey view
  useEffect(() => {
    let cancelled = false;

    void getJourneyAnalyticsApi(journeyId)
      .then((data) => {
        if (!cancelled) setAnalytics(data);
      })
      .catch(() => undefined);

    void getJourneyWeatherApi(journeyId)
      .then((data) => {
        if (!cancelled) setWeather(data);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [journeyId]);

  useEffect(() => {
    let cancelled = false;
    const cats: GeoFeatureCategory[] = [];
    if (preferences.mapLayers.water) cats.push("water");
    if (preferences.mapLayers.terrain) cats.push("terrain");
    if (preferences.mapLayers.infrastructure) cats.push("bridge", "tunnel");
    if (preferences.mapLayers.attractions) cats.push("attraction");

    if (cats.length === 0) {
      setPlaces([]);
      return;
    }

    void getJourneyPlacesApi(journeyId, cats)
      .then((data) => {
        if (!cancelled) {
          setPlaces(data.items);
          setPlacesDisclaimer(data.disclaimer);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [journeyId, preferences.mapLayers]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedStop(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const updated = await refreshJourneyApi(journeyId);
      setJourney((prev) =>
        prev ? { ...prev, ...updated, route: prev.route ?? updated.route } : updated
      );
      toast("Live status refreshed");
    } catch {
      toast("Unable to refresh right now");
    } finally {
      setRefreshing(false);
    }
  };

  const handleShare = async () => {
    try {
      const share = await createShareApi(journeyId, sessionId);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(share.url);
      }
      toast("Share link copied to clipboard");
    } catch {
      toast("Could not create share link");
    }
  };

  const handleToggleLayer = (key: keyof MapLayerPreferences) => {
    updatePreferences({
      mapLayers: {
        ...preferences.mapLayers,
        [key]: !preferences.mapLayers[key],
      },
    });
  };

  const favActive = isFavourite(currentView.run.train.number);
  const units = preferences.units;
  const distScale = units === "imperial" ? 0.621371 : 1;
  const distUnit = units === "imperial" ? "mi" : "km";

  const locationSummary = currentView.currentStop
    ? currentView.currentStop.status === "at_station"
      ? `At ${currentView.currentStop.station.name}`
      : currentView.nextStop
        ? `Between ${currentView.currentStop.station.name} and ${currentView.nextStop.station.name}`
        : `Last passed ${currentView.currentStop.station.name}`
    : "Live station position unavailable";

  const nextEta = formatStationTime(currentView.nextStop?.estimatedArrival);
  const nextSched = formatStationTime(currentView.nextStop?.scheduledArrival);

  const nextDistanceKm =
    currentView.nextStop?.distanceFromOriginKm != null &&
    currentView.distance?.coveredKm != null
      ? Math.max(
          0,
          currentView.nextStop.distanceFromOriginKm - currentView.distance.coveredKm
        )
      : null;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <TopNavigation showSearch={!readOnlyShare} readOnlyShare={readOnlyShare} />

      <main className="rv-container" style={{ flex: 1, paddingTop: "20px", paddingBottom: "48px" }}>
        {/* Disruption & Stale Notices */}
        {currentView.run.exceptions.length > 0 ? (
          <div
            role="status"
            style={{
              marginBottom: "14px",
              padding: "12px 16px",
              borderRadius: "12px",
              border: "1px solid color-mix(in srgb, var(--danger) 30%, transparent)",
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              fontSize: "13px",
              fontWeight: 500,
            }}
          >
            <AlertTriangle size={17} aria-hidden="true" />
            <span>{currentView.run.exceptions[0]?.message}</span>
          </div>
        ) : null}

        {currentView.run.freshness === "stale" ? (
          <div
            role="status"
            style={{
              marginBottom: "14px",
              padding: "10px 16px",
              borderRadius: "12px",
              border: "1px solid color-mix(in srgb, var(--warning) 30%, transparent)",
              backgroundColor: "var(--warning-soft)",
              color: "var(--warning)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              fontSize: "13px",
              fontWeight: 500,
            }}
          >
            <span>
              Live telemetry is aging or stale. Showing the last known update.
            </span>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              style={{
                padding: "5px 10px",
                borderRadius: "8px",
                border: "1px solid currentColor",
                background: "transparent",
                cursor: "pointer",
                fontSize: "12px",
                fontWeight: 600,
              }}
            >
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        ) : null}

        {/* Journey Identity Header */}
        <section
          aria-label="Train identity and running status"
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "16px",
            paddingBottom: "16px",
            marginBottom: "20px",
            borderBottom: "1px solid var(--border)",
          }}
        >
          <div>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
              <h1
                className="rv-tabular"
                style={{
                  margin: 0,
                  fontSize: "clamp(18px, 2.2vw, 22px)",
                  fontWeight: 600,
                  lineHeight: 1.25,
                }}
              >
                {currentView.run.train.number} · {currentView.run.train.name}
              </h1>
              <StatusPill
                status={currentView.run.status}
                delayMinutes={currentView.run.delayMinutes}
              />
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: "12px",
                marginTop: "6px",
                fontSize: "13px",
                color: "var(--text-secondary)",
              }}
            >
              <span>
                {currentView.run.train.origin.name} ({currentView.run.train.origin.code}) →{" "}
                {currentView.run.train.destination.name} (
                {currentView.run.train.destination.code})
              </span>
              <span aria-hidden="true">·</span>
              <FreshnessIndicator
                freshness={currentView.run.freshness}
                lastUpdatedAt={currentView.run.lastUpdatedAt}
              />
              <span
                className="rv-sr-only"
                aria-live="polite"
              >
                Stream {connectionState}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {!readOnlyShare ? (
              <button
                type="button"
                aria-pressed={favActive}
                onClick={() => {
                  const added = toggleFavourite({
                    trainNumber: currentView.run.train.number,
                    trainName: currentView.run.train.name,
                    origin: currentView.run.train.origin,
                    destination: currentView.run.train.destination,
                    category: currentView.run.train.category ?? null,
                    addedAt: new Date().toISOString(),
                  });
                  toast(added ? "Added to favourites" : "Removed from favourites");
                }}
                style={{
                  height: "40px",
                  padding: "0 12px",
                  borderRadius: "10px",
                  border: "1px solid var(--border)",
                  backgroundColor: favActive ? "var(--accent-soft)" : "var(--surface)",
                  color: favActive ? "var(--accent)" : "var(--text-primary)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "13px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                <Star size={15} fill={favActive ? "currentColor" : "none"} aria-hidden="true" />
                <span>{favActive ? "Saved" : "Favourite"}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              aria-label="Refresh live status"
              style={{
                height: "40px",
                padding: "0 12px",
                borderRadius: "10px",
                border: "1px solid var(--border)",
                backgroundColor: "var(--surface)",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "13px",
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>{refreshing ? "Refreshing" : "Refresh"}</span>
            </button>

            {!readOnlyShare ? (
              <button
                type="button"
                onClick={handleShare}
                style={{
                  height: "40px",
                  padding: "0 14px",
                  borderRadius: "10px",
                  border: "none",
                  backgroundColor: "var(--accent)",
                  color: "#ffffff",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "13px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                <Share2 size={15} aria-hidden="true" />
                <span>Share</span>
              </button>
            ) : null}
          </div>
        </section>

        {/* 12-Column Primary Map + Status Rail */}
        <div className="rv-journey-grid">
          <JourneyMap
            journey={currentView}
            places={places}
            mapTheme={preferences.mapTheme}
            reducedMotion={preferences.reducedMotion}
            onSelectStop={(stop) => setSelectedStop(stop)}
          />

          <aside
            aria-label="Live journey status summary"
            style={{
              backgroundColor: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-panel)",
              padding: "20px",
              display: "grid",
              gap: "16px",
            }}
          >
            <div>
              <div style={{ fontSize: "12px", fontWeight: 500, color: "var(--text-secondary)" }}>
                Current position
              </div>
              <div style={{ fontSize: "18px", fontWeight: 600, marginTop: "4px" }}>
                {locationSummary}
              </div>
            </div>

            <div
              style={{
                padding: "14px",
                borderRadius: "12px",
                backgroundColor: "var(--surface-muted)",
                border: "1px solid var(--border)",
              }}
            >
              <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--accent)" }}>
                NEXT STATION
              </div>
              <div style={{ fontSize: "16px", fontWeight: 600, marginTop: "2px" }}>
                {currentView.nextStop
                  ? `${currentView.nextStop.station.name} (${currentView.nextStop.station.code})`
                  : "No upcoming station"}
              </div>
              <div
                className="rv-tabular"
                style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}
              >
                {nextEta
                  ? `Estimated arrival ${nextEta}`
                  : nextSched
                    ? `Scheduled arrival ${nextSched} (ETA unavailable)`
                    : "Arrival time unavailable"}
                {nextSched && nextEta ? ` · Sched. ${nextSched}` : ""}
              </div>
              {nextDistanceKm != null ? (
                <div
                  className="rv-tabular"
                  style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}
                >
                  {(nextDistanceKm * distScale).toFixed(0)} {distUnit} ahead
                </div>
              ) : null}
            </div>

            {/* Progress Bar */}
            <div>
              <div
                className="rv-tabular"
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "12px",
                  fontWeight: 500,
                  marginBottom: "6px",
                }}
              >
                <span>
                  {currentView.distance
                    ? `${Math.round(currentView.distance.progressPercent)}% complete`
                    : "Calculating progress"}
                </span>
                <span style={{ color: "var(--text-secondary)" }}>
                  {currentView.distance
                    ? `${Math.round(currentView.distance.coveredKm * distScale)} / ${Math.round(currentView.distance.totalKm * distScale)} ${distUnit}`
                    : "—"}
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={Math.round(currentView.distance?.progressPercent ?? 0)}
                aria-valuemin={0}
                aria-valuemax={100}
                style={{
                  height: "8px",
                  borderRadius: "9999px",
                  backgroundColor: "var(--surface-muted)",
                  border: "1px solid var(--border)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${currentView.distance?.progressPercent ?? 0}%`,
                    backgroundColor: "var(--accent)",
                  }}
                />
              </div>
            </div>

            {/* <= 4 Metric Cards */}
            <div className="rv-metric-grid">
              <MetricCard
                label="Distance covered"
                value={
                  currentView.distance
                    ? `${Math.round(currentView.distance.coveredKm * distScale)} ${distUnit}`
                    : null
                }
              />
              <MetricCard
                label="Remaining"
                value={
                  currentView.distance
                    ? `${Math.round(currentView.distance.remainingKm * distScale)} ${distUnit}`
                    : null
                }
              />
              <MetricCard
                label="Current delay"
                value={
                  currentView.run.delayMinutes != null
                    ? currentView.run.delayMinutes === 0
                      ? "0 min"
                      : `+${currentView.run.delayMinutes} min`
                    : null
                }
              />
              <MetricCard
                label="Speed"
                value={
                  currentView.position?.speedKmh != null
                    ? `${Math.round(currentView.position.speedKmh * distScale)} ${units === "imperial" ? "mph" : "km/h"}`
                    : null
                }
                supporting={
                  currentView.position?.speedKmh != null
                    ? "Provider telemetry"
                    : "Not reported"
                }
              />
            </div>
          </aside>
        </div>

        {/* Analytics & Travel Companion */}
        <AnalyticsSection
          journey={currentView}
          analytics={analytics}
          weather={weather}
          places={places}
          placesDisclaimer={placesDisclaimer}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          mapLayers={preferences.mapLayers}
          onToggleLayer={handleToggleLayer}
          onSelectStop={(stop) => setSelectedStop(stop)}
          units={units}
        />

        {readOnlyShare ? (
          <footer
            style={{
              marginTop: "32px",
              paddingTop: "16px",
              borderTop: "1px solid var(--border)",
              fontSize: "12px",
              color: "var(--text-muted)",
            }}
          >
            {shareDisclaimer ??
              "Read-only shared journey link. Data may be delayed and is not an official Indian Railways service."}
          </footer>
        ) : null}
      </main>

      {/* Station Detail Drawer / Bottom Sheet */}
      {selectedStop ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Details for ${selectedStop.station.name}`}
          onClick={() => setSelectedStop(null)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.4)",
            zIndex: 60,
            display: "flex",
            justifyContent: "flex-end",
            alignItems: "flex-end",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "420px",
              backgroundColor: "var(--surface)",
              borderTopLeftRadius: "16px",
              borderTopRightRadius: "16px",
              border: "1px solid var(--border)",
              padding: "20px",
              boxShadow: "0 -12px 32px rgba(0,0,0,0.18)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "12px",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 600 }}>
                  {selectedStop.station.name} ({selectedStop.station.code})
                </h3>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  Stop #{selectedStop.sequence} · {selectedStop.status.replace("_", " ")}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close station details"
                onClick={() => setSelectedStop(null)}
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "8px",
                  border: "1px solid var(--border)",
                  backgroundColor: "var(--surface)",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="rv-tabular" style={{ display: "grid", gap: "8px", fontSize: "13px" }}>
              <div>
                Scheduled arrival:{" "}
                <strong>{formatStationTime(selectedStop.scheduledArrival) ?? "—"}</strong>
              </div>
              <div>
                Actual / Estimated arrival:{" "}
                <strong>
                  {formatStationTime(
                    selectedStop.actualArrival ?? selectedStop.estimatedArrival
                  ) ?? "—"}
                </strong>
              </div>
              <div>
                Platform: <strong>{selectedStop.platform ?? "Not assigned"}</strong>
              </div>
              <div>
                Distance from origin:{" "}
                <strong>
                  {selectedStop.distanceFromOriginKm != null
                    ? `${Math.round(selectedStop.distanceFromOriginKm * distScale)} ${distUnit}`
                    : "—"}
                </strong>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
