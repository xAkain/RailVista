"use client";

import React, { useMemo, useState } from "react";
import {
  CloudRain,
  Compass,
  Droplets,
  Landmark,
  MapPin,
  Mountain,
  Sun,
  Wind,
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

export type WorkspaceTab = "overview" | "timeline" | "elevation" | "delay" | "companion";

export interface AnalyticsSectionProps {
  journey: JourneyView;
  analytics: JourneyAnalytics | null;
  weather: RouteWeatherResponse | null;
  places: GeoFeature[];
  placesDisclaimer?: string;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  mapLayers: MapLayerPreferences;
  onToggleLayer: (key: keyof MapLayerPreferences) => void;
  onSelectStop: (stop: JourneyStop) => void;
  units: "metric" | "imperial";
}

function formatTemp(celsius: number, units: "metric" | "imperial"): string {
  if (units === "imperial") {
    return `${Math.round((celsius * 9) / 5 + 32)}°F`;
  }
  return `${Math.round(celsius)}°C`;
}

function formatDist(km: number | null | undefined, units: "metric" | "imperial"): string {
  if (km == null) return "—";
  if (units === "imperial") {
    return `${(km * 0.621371).toFixed(1)} mi`;
  }
  return `${km.toFixed(1)} km`;
}

export function AnalyticsSection({
  journey,
  analytics,
  weather,
  places,
  placesDisclaimer,
  activeTab,
  onTabChange,
  mapLayers,
  onToggleLayer,
  onSelectStop,
  units,
}: AnalyticsSectionProps) {
  const [showPassThrough, setShowPassThrough] = useState(false);
  const [elevationMode, setElevationMode] = useState<"chart" | "table">("chart");
  const [delayMode, setDelayMode] = useState<"chart" | "table">("chart");

  const tabs: { id: WorkspaceTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "timeline", label: "Timeline" },
    { id: "elevation", label: "Elevation" },
    { id: "delay", label: "Delay" },
    { id: "companion", label: "Companion" },
  ];

  const stops = journey.route?.stops ?? [];
  const visibleStops = useMemo(
    () => (showPassThrough ? stops : stops.filter((s) => s.isHalt)),
    [stops, showPassThrough]
  );
  const hiddenCount = stops.length - stops.filter((s) => s.isHalt).length;

  return (
    <section aria-label="Journey analytics and travel companion" style={{ marginTop: "24px" }}>
      {/* Segmented Tab Bar */}
      <div
        role="tablist"
        aria-label="Journey workspace sections"
        style={{
          display: "inline-flex",
          flexWrap: "wrap",
          gap: "4px",
          padding: "4px",
          borderRadius: "12px",
          backgroundColor: "var(--surface-muted)",
          border: "1px solid var(--border)",
          marginBottom: "20px",
        }}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onTabChange(tab.id)}
              style={{
                padding: "8px 14px",
                borderRadius: "8px",
                border: "none",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: 500,
                backgroundColor: active ? "var(--surface)" : "transparent",
                color: active ? "var(--text-primary)" : "var(--text-secondary)",
                boxShadow: active ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="rv-analytics-grid">
        {/* Left column: Timeline, Elevation, Delay */}
        <div style={{ display: "grid", gap: "20px" }}>
          {(activeTab === "overview" || activeTab === "timeline") && (
            <div
              style={{
                backgroundColor: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-card)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                }}
              >
                <div>
                  <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                    Station Timeline
                  </h2>
                  <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--text-secondary)" }}>
                    Scheduled vs actual/estimated times in IST
                  </p>
                </div>
                {hiddenCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowPassThrough((v) => !v)}
                    style={{
                      padding: "6px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--border)",
                      backgroundColor: "var(--surface-muted)",
                      fontSize: "12px",
                      fontWeight: 500,
                      cursor: "pointer",
                    }}
                  >
                    {showPassThrough
                      ? "Hide pass-through points"
                      : `Show ${hiddenCount} pass-through points`}
                  </button>
                ) : null}
              </div>

              {visibleStops.length === 0 ? (
                <div style={{ padding: "20px", fontSize: "13px", color: "var(--text-secondary)" }}>
                  Station timetable is unavailable for this run.
                </div>
              ) : (
                <div>
                  {visibleStops.map((stop, idx) => {
                    const isNext = stop.sequence === journey.nextStop?.sequence;
                    const isCurrent = stop.sequence === journey.currentStop?.sequence;
                    const schedTime = formatStationTime(
                      stop.scheduledArrival ?? stop.scheduledDeparture
                    );
                    const liveTime = formatStationTime(
                      stop.actualArrival ??
                        stop.actualDeparture ??
                        stop.estimatedArrival ??
                        stop.estimatedDeparture
                    );
                    return (
                      <button
                        key={stop.sequence}
                        type="button"
                        onClick={() => onSelectStop(stop)}
                        style={{
                          width: "100%",
                          textAlign: "left",
                          padding: "12px 20px",
                          border: "none",
                          borderBottom:
                            idx === visibleStops.length - 1
                              ? "none"
                              : "1px solid var(--border)",
                          borderLeft: isNext
                            ? "3px solid var(--accent)"
                            : isCurrent
                              ? "3px solid var(--success)"
                              : "3px solid transparent",
                          backgroundColor: isNext ? "var(--accent-soft)" : "transparent",
                          cursor: "pointer",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "12px",
                        }}
                      >
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span style={{ fontSize: "14px", fontWeight: 600 }}>
                              {stop.station.name} ({stop.station.code})
                            </span>
                            {isNext ? (
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  color: "var(--accent)",
                                }}
                              >
                                Next
                              </span>
                            ) : isCurrent ? (
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  color: "var(--success)",
                                }}
                              >
                                Current
                              </span>
                            ) : null}
                          </div>
                          <div
                            className="rv-tabular"
                            style={{
                              fontSize: "12px",
                              color: "var(--text-secondary)",
                              marginTop: "2px",
                            }}
                          >
                            {formatDist(stop.distanceFromOriginKm, units)} · {stop.status.replace("_", " ")}
                            {stop.platform ? ` · PF ${stop.platform}` : ""}
                          </div>
                        </div>

                        <div className="rv-tabular" style={{ textAlign: "right" }}>
                          <div style={{ fontSize: "13px", fontWeight: 600 }}>
                            {liveTime ?? schedTime ?? "—"}
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                            {schedTime && liveTime && schedTime !== liveTime
                              ? `Sched ${schedTime} (${stop.provenance.replace("_", " ")})`
                              : stop.provenance.replace("_", " ")}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {(activeTab === "overview" || activeTab === "elevation") && (
            <div
              style={{
                backgroundColor: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-card)",
                padding: "16px 20px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: "12px",
                  marginBottom: "14px",
                }}
              >
                <div>
                  <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                    Route Elevation Profile
                  </h2>
                  <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--text-secondary)" }}>
                    {analytics?.elevation.disclaimer ??
                      "Elevation is approximate and based on terrain data."}
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="Elevation view mode"
                  style={{
                    display: "inline-flex",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                    overflow: "hidden",
                  }}
                >
                  {(["chart", "table"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setElevationMode(mode)}
                      style={{
                        padding: "5px 10px",
                        border: "none",
                        fontSize: "12px",
                        fontWeight: 500,
                        cursor: "pointer",
                        backgroundColor:
                          elevationMode === mode ? "var(--surface-muted)" : "transparent",
                      }}
                    >
                      {mode === "chart" ? "Chart" : "Table"}
                    </button>
                  ))}
                </div>
              </div>

              {!analytics || analytics.elevation.samples.length === 0 ? (
                <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  Elevation profile is not available for this route yet.
                </div>
              ) : elevationMode === "chart" ? (
                <>
                  <ElevationSvgChart
                    samples={analytics.elevation.samples}
                    coveredKm={journey.distance?.coveredKm ?? null}
                  />
                  <div
                    className="rv-tabular"
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "16px",
                      marginTop: "12px",
                      fontSize: "12px",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span>
                      Highest reached:{" "}
                      <strong>
                        {analytics.elevation.highestReachedM != null
                          ? `${analytics.elevation.highestReachedM} m (approx)`
                          : "Unavailable"}
                      </strong>
                    </span>
                    <span>
                      Route maximum:{" "}
                      <strong>
                        {analytics.elevation.routeMaxM != null
                          ? `${analytics.elevation.routeMaxM} m`
                          : "Unavailable"}
                      </strong>
                    </span>
                    <span>Dataset: {analytics.elevation.dataset}</span>
                  </div>
                </>
              ) : (
                <div style={{ maxHeight: "240px", overflowY: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                        <th style={{ padding: "6px 8px" }}>Distance</th>
                        <th style={{ padding: "6px 8px" }}>Approx Terrain Elevation</th>
                      </tr>
                    </thead>
                    <tbody className="rv-tabular">
                      {analytics.elevation.samples.map((s) => (
                        <tr key={s.distanceKm} style={{ borderBottom: "1px solid var(--border)" }}>
                          <td style={{ padding: "6px 8px" }}>{formatDist(s.distanceKm, units)}</td>
                          <td style={{ padding: "6px 8px" }}>
                            {s.elevationM != null ? `${s.elevationM} m` : "Unavailable"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {(activeTab === "overview" || activeTab === "delay") && (
            <div
              style={{
                backgroundColor: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-card)",
                padding: "16px 20px",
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
                  <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                    Delay Evolution
                  </h2>
                  <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--text-secondary)" }}>
                    {analytics?.delay.trend === "insufficient_data"
                      ? "Collecting observed telemetry snapshots"
                      : `Trend: ${analytics?.delay.trend ?? "—"} (${analytics?.delay.samples.length ?? 0} samples)`}
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="Delay view mode"
                  style={{
                    display: "inline-flex",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                    overflow: "hidden",
                  }}
                >
                  {(["chart", "table"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDelayMode(mode)}
                      style={{
                        padding: "5px 10px",
                        border: "none",
                        fontSize: "12px",
                        fontWeight: 500,
                        cursor: "pointer",
                        backgroundColor:
                          delayMode === mode ? "var(--surface-muted)" : "transparent",
                      }}
                    >
                      {mode === "chart" ? "Chart" : "Table"}
                    </button>
                  ))}
                </div>
              </div>

              {!analytics || analytics.delay.samples.length === 0 ? (
                <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  No delay history snapshots observed yet.
                </div>
              ) : delayMode === "chart" ? (
                <DelaySvgChart samples={analytics.delay.samples} />
              ) : (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                      <th style={{ padding: "6px 8px" }}>Observed At</th>
                      <th style={{ padding: "6px 8px" }}>Delay (min)</th>
                    </tr>
                  </thead>
                  <tbody className="rv-tabular">
                    {analytics.delay.samples.map((s) => (
                      <tr key={s.observedAt} style={{ borderBottom: "1px solid var(--border)" }}>
                        <td style={{ padding: "6px 8px" }}>
                          {formatStationTime(s.observedAt) ?? s.observedAt}
                        </td>
                        <td style={{ padding: "6px 8px" }}>+{s.delayMinutes} min</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>

        {/* Right column: Travel Companion (Weather & Nearby Places) */}
        {(activeTab === "overview" || activeTab === "companion") && (
          <div style={{ display: "grid", gap: "20px" }}>
            <div
              style={{
                backgroundColor: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-card)",
                padding: "16px 20px",
              }}
            >
              <div style={{ marginBottom: "12px" }}>
                <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                  Route Weather
                </h2>
                <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--text-secondary)" }}>
                  {weather?.attribution ?? "Forecasts aligned to station estimates"}
                </p>
              </div>

              {!weather || weather.points.length === 0 ? (
                <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  Weather data is currently unavailable. Live train tracking is unaffected.
                </div>
              ) : (
                <div style={{ display: "grid", gap: "10px" }}>
                  {weather.points.map((pt) => (
                    <div
                      key={`${pt.stationRole}_${pt.locationLabel}`}
                      style={{
                        padding: "12px",
                        borderRadius: "10px",
                        border: "1px solid var(--border)",
                        backgroundColor: "var(--surface-muted)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--accent)" }}>
                            {pt.stationRole === "current"
                              ? "NEAR CURRENT STATION"
                              : pt.stationRole === "next"
                                ? "NEXT STATION FORECAST"
                                : "DESTINATION FORECAST"}
                          </div>
                          <div style={{ fontSize: "14px", fontWeight: 600 }}>
                            {pt.locationLabel}
                          </div>
                        </div>
                        <div
                          className="rv-tabular"
                          style={{
                            fontSize: "22px",
                            fontWeight: 600,
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          {pt.condition.toLowerCase().includes("rain") ? (
                            <CloudRain size={18} aria-hidden="true" />
                          ) : (
                            <Sun size={18} aria-hidden="true" />
                          )}
                          <span>{formatTemp(pt.temperatureC, units)}</span>
                        </div>
                      </div>
                      <div
                        className="rv-tabular"
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "12px",
                          marginTop: "8px",
                          fontSize: "12px",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <span>{pt.condition}</span>
                        {pt.humidityPercent != null ? (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            <Droplets size={12} aria-hidden="true" /> {pt.humidityPercent}%
                          </span>
                        ) : null}
                        {pt.windKph != null ? (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            <Wind size={12} aria-hidden="true" /> {pt.windKph} km/h
                          </span>
                        ) : null}
                        {pt.forecastFor ? (
                          <span>For {formatStationTime(pt.forecastFor) ?? pt.forecastFor}</span>
                        ) : null}
                      </div>
                      {!pt.etaAligned && pt.alignmentNote ? (
                        <div style={{ fontSize: "11px", color: "var(--warning)", marginTop: "4px" }}>
                          {pt.alignmentNote}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Nearby Mapped Features */}
            <div
              style={{
                backgroundColor: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-card)",
                padding: "16px 20px",
              }}
            >
              <div style={{ marginBottom: "12px" }}>
                <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                  Nearby Mapped Places
                </h2>
                <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--text-secondary)" }}>
                  {placesDisclaimer ??
                    "Mapped nearby features from OpenStreetMap along the rail corridor."}
                </p>
              </div>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "6px",
                  marginBottom: "14px",
                }}
              >
                {(
                  [
                    { key: "water", label: "Water" },
                    { key: "terrain", label: "Terrain" },
                    { key: "infrastructure", label: "Bridges & Tunnels" },
                    { key: "attractions", label: "Attractions" },
                  ] as const
                ).map((chip) => {
                  const active = mapLayers[chip.key];
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onToggleLayer(chip.key)}
                      style={{
                        padding: "5px 10px",
                        borderRadius: "9999px",
                        border: "1px solid",
                        borderColor: active ? "var(--accent)" : "var(--border)",
                        backgroundColor: active ? "var(--accent-soft)" : "var(--surface)",
                        color: active ? "var(--accent)" : "var(--text-secondary)",
                        fontSize: "12px",
                        fontWeight: 500,
                        cursor: "pointer",
                      }}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {places.length === 0 ? (
                <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  No mapped places found in this area for the selected layers.
                </div>
              ) : (
                <div>
                  {places.map((place, idx) => (
                    <div
                      key={`${place.osmType}_${place.osmId}`}
                      style={{
                        padding: "10px 0",
                        borderBottom:
                          idx === places.length - 1 ? "none" : "1px solid var(--border)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "12px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <span style={{ color: "var(--text-secondary)" }}>
                          {categoryIcon(place.category)}
                        </span>
                        <div>
                          <div style={{ fontSize: "13px", fontWeight: 600 }}>{place.name}</div>
                          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                            Mapped nearby feature · {place.category} · {place.attribution}
                          </div>
                        </div>
                      </div>
                      <span
                        className="rv-tabular"
                        style={{ fontSize: "12px", color: "var(--text-secondary)", whiteSpace: "nowrap" }}
                      >
                        {place.distanceFromRouteKm != null
                          ? `${formatDist(place.distanceFromRouteKm, units)} from route`
                          : "Near route"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function categoryIcon(cat: GeoFeatureCategory) {
  switch (cat) {
    case "water":
      return <Droplets size={16} aria-hidden="true" />;
    case "terrain":
      return <Mountain size={16} aria-hidden="true" />;
    case "attraction":
      return <Landmark size={16} aria-hidden="true" />;
    case "bridge":
    case "tunnel":
      return <Compass size={16} aria-hidden="true" />;
    default:
      return <MapPin size={16} aria-hidden="true" />;
  }
}

function ElevationSvgChart({
  samples,
  coveredKm,
}: {
  samples: JourneyAnalytics["elevation"]["samples"];
  coveredKm: number | null;
}) {
  const valid = samples.filter((s) => s.elevationM != null);
  if (valid.length < 2) return null;

  const w = 560;
  const h = 150;
  const maxDist = Math.max(...valid.map((s) => s.distanceKm), 1);
  const maxElev = Math.max(...valid.map((s) => s.elevationM ?? 0), 100);

  const pts = valid.map((s) => {
    const x = (s.distanceKm / maxDist) * w;
    const y = h - 16 - ((s.elevationM ?? 0) / maxElev) * (h - 32);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const areaPath = `M 0,${h} L ${pts.join(" L ")} L ${w},${h} Z`;
  const linePath = `M ${pts.join(" L ")}`;
  const markerX = coveredKm != null ? (Math.min(coveredKm, maxDist) / maxDist) * w : null;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label="Route terrain elevation profile chart"
      style={{ width: "100%", height: "150px", display: "block" }}
    >
      <path d={areaPath} fill="var(--accent-soft)" />
      <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth="2.5" />
      {markerX != null ? (
        <line
          x1={markerX}
          y1={4}
          x2={markerX}
          y2={h}
          stroke="var(--warning)"
          strokeWidth="2"
          strokeDasharray="4 3"
        />
      ) : null}
    </svg>
  );
}

function DelaySvgChart({
  samples,
}: {
  samples: JourneyAnalytics["delay"]["samples"];
}) {
  if (samples.length < 2) return null;
  const w = 560;
  const h = 120;
  const maxDelay = Math.max(...samples.map((s) => s.delayMinutes), 15);
  const pts = samples.map((s, idx) => {
    const x = (idx / Math.max(1, samples.length - 1)) * (w - 20) + 10;
    const y = h - 16 - (Math.max(0, s.delayMinutes) / maxDelay) * (h - 32);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label="Train delay evolution chart"
      style={{ width: "100%", height: "120px", display: "block" }}
    >
      <path d={`M ${pts.join(" L ")}`} fill="none" stroke="var(--warning)" strokeWidth="2.5" />
      {samples.map((s, idx) => {
        const x = (idx / Math.max(1, samples.length - 1)) * (w - 20) + 10;
        const y = h - 16 - (Math.max(0, s.delayMinutes) / maxDelay) * (h - 32);
        return <circle key={s.observedAt} cx={x} cy={y} r="3.5" fill="var(--warning)" />;
      })}
    </svg>
  );
}
