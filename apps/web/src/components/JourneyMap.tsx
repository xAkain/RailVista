"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Compass,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Navigation,
  Plus,
} from "lucide-react";
import type { GeoFeature, JourneyStop, JourneyView } from "@railvista/contracts";
import { splitRouteAtProgress } from "@railvista/geo";

export interface JourneyMapProps {
  journey: JourneyView;
  places?: GeoFeature[];
  mapTheme?: "dark" | "light";
  reducedMotion?: boolean;
  onSelectStop?: (stop: JourneyStop) => void;
}

function createMapStyle(mapTheme: "dark" | "light") {
  const maptilerKey = process.env.NEXT_PUBLIC_MAPTILER_KEY;
  if (maptilerKey) {
    const styleName = mapTheme === "dark" ? "dataviz-dark" : "dataviz-light";
    return `https://api.maptiler.com/maps/${styleName}/style.json?key=${maptilerKey}`;
  }

  // Open CARTO dark/light raster basemap style for MapLibre when MapTiler key is omitted
  const tileUrl =
    mapTheme === "dark"
      ? "https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png"
      : "https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png";

  return {
    version: 8 as const,
    sources: {
      basemap: {
        type: "raster" as const,
        tiles: [tileUrl],
        tileSize: 256,
        attribution: "© OpenStreetMap contributors © CARTO",
      },
    },
    layers: [
      {
        id: "basemap-layer",
        type: "raster" as const,
        source: "basemap",
      },
    ],
  };
}

export function JourneyMap({
  journey,
  places = [],
  mapTheme = "dark",
  reducedMotion = false,
  onSelectStop,
}: JourneyMapProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);

  const [followTrain, setFollowTrain] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const route = journey.route;
  const coveredKm = journey.distance?.coveredKm ?? 0;

  const split = useMemo(() => {
    if (!route) return null;
    return splitRouteAtProgress(route.geometry, coveredKm);
  }, [route, coveredKm]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current || !route) return;
    let disposed = false;

    const init = async () => {
      try {
        const maplibregl = (await import("maplibre-gl")).default;
        if (disposed || !mapContainerRef.current) return;

        const map = new maplibregl.Map({
          container: mapContainerRef.current,
          style: createMapStyle(mapTheme) as unknown as string,
          center: journey.position?.coordinate
            ? [journey.position.coordinate.lng, journey.position.coordinate.lat]
            : [76.5, 22.8],
          zoom: 5.8,
          attributionControl: false,
        });

        map.addControl(
          new maplibregl.AttributionControl({ compact: true }),
          "bottom-left"
        );

        map.on("dragstart", () => setFollowTrain(false));
        map.on("wheel", () => setFollowTrain(false));

        map.on("load", () => {
          if (disposed) return;

          map.addSource("route-remaining", {
            type: "geojson",
            data: {
              type: "Feature",
              properties: {},
              geometry: split?.remaining ?? route.geometry,
            },
          });

          map.addSource("route-completed", {
            type: "geojson",
            data: {
              type: "Feature",
              properties: {},
              geometry: split?.completed ?? route.geometry,
            },
          });

          map.addLayer({
            id: "route-remaining-line",
            type: "line",
            source: "route-remaining",
            paint: {
              "line-color": "#64748b",
              "line-width": 3,
              "line-dasharray": [2, 2],
              "line-opacity": 0.8,
            },
          });

          map.addLayer({
            id: "route-completed-glow",
            type: "line",
            source: "route-completed",
            paint: {
              "line-color": "#3b82f6",
              "line-width": 10,
              "line-opacity": reducedMotion ? 0.18 : 0.28,
              "line-blur": 4,
            },
          });

          map.addLayer({
            id: "route-completed-line",
            type: "line",
            source: "route-completed",
            paint: {
              "line-color": "#3b82f6",
              "line-width": 4,
              "line-opacity": 0.95,
            },
          });

          const stationFeatures = route.stops
            .filter((s) => s.station.coordinate)
            .map((s) => ({
              type: "Feature" as const,
              properties: {
                code: s.station.code,
                name: s.station.name,
                role:
                  s.sequence === journey.nextStop?.sequence
                    ? "next"
                    : s.sequence === journey.currentStop?.sequence
                      ? "current"
                      : "stop",
              },
              geometry: {
                type: "Point" as const,
                coordinates: [s.station.coordinate!.lng, s.station.coordinate!.lat],
              },
            }));

          map.addSource("stations", {
            type: "geojson",
            data: { type: "FeatureCollection", features: stationFeatures },
          });

          map.addLayer({
            id: "stations-circle",
            type: "circle",
            source: "stations",
            paint: {
              "circle-radius": [
                "match",
                ["get", "role"],
                "next",
                7,
                "current",
                6,
                4,
              ],
              "circle-color": [
                "match",
                ["get", "role"],
                "next",
                "#f59e0b",
                "current",
                "#3b82f6",
                "#cbd5e1",
              ],
              "circle-stroke-width": 2,
              "circle-stroke-color": "#0c121b",
            },
          });

          map.addLayer({
            id: "stations-label",
            type: "symbol",
            source: "stations",
            layout: {
              "text-field": ["get", "name"],
              "text-size": 11,
              "text-offset": [0, 1.2],
              "text-anchor": "top",
            },
            paint: {
              "text-color": mapTheme === "dark" ? "#e2e8f0" : "#1e293b",
              "text-halo-color": mapTheme === "dark" ? "#0c121b" : "#ffffff",
              "text-halo-width": 1.5,
            },
          });

          map.on("click", "stations-circle", (ev) => {
            const code = ev.features?.[0]?.properties?.code;
            const found = route.stops.find((s) => s.station.code === code);
            if (found && onSelectStop) onSelectStop(found);
          });

          map.addSource("train-marker", {
            type: "geojson",
            data: {
              type: "FeatureCollection",
              features: journey.position?.coordinate
                ? [
                    {
                      type: "Feature",
                      properties: {},
                      geometry: {
                        type: "Point",
                        coordinates: [
                          journey.position.coordinate.lng,
                          journey.position.coordinate.lat,
                        ],
                      },
                    },
                  ]
                : [],
            },
          });

          map.addLayer({
            id: "train-marker-outer",
            type: "circle",
            source: "train-marker",
            paint: {
              "circle-radius": 11,
              "circle-color":
                journey.run.freshness === "stale" ? "#b7791f" : "#2563eb",
              "circle-stroke-width": 3,
              "circle-stroke-color": "#ffffff",
            },
          });

          // Fit bounds initially
          const coords = route.geometry.coordinates;
          if (coords.length >= 2) {
            const bounds = new maplibregl.LngLatBounds(coords[0], coords[0]);
            for (const c of coords) bounds.extend(c);
            map.fitBounds(bounds, { padding: 48, duration: 0 });
          }

          setMapReady(true);
        });

        map.on("error", () => {
          // Keep non-WebGL / tile fallback usable if basemap fails
        });

        mapRef.current = map;
      } catch {
        setWebglFailed(true);
      }
    };

    void init();

    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // Initialize map once per route + mapTheme
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.routeHash, mapTheme]);

  // Incremental updates when live telemetry ticks
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !split) return;

    const completedSrc = map.getSource("route-completed") as
      | import("maplibre-gl").GeoJSONSource
      | undefined;
    const remainingSrc = map.getSource("route-remaining") as
      | import("maplibre-gl").GeoJSONSource
      | undefined;
    const trainSrc = map.getSource("train-marker") as
      | import("maplibre-gl").GeoJSONSource
      | undefined;

    completedSrc?.setData({
      type: "Feature",
      properties: {},
      geometry: split.completed,
    });
    remainingSrc?.setData({
      type: "Feature",
      properties: {},
      geometry: split.remaining,
    });

    if (journey.position?.coordinate) {
      trainSrc?.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: {
              type: "Point",
              coordinates: [
                journey.position.coordinate.lng,
                journey.position.coordinate.lat,
              ],
            },
          },
        ],
      });

      if (followTrain) {
        map.easeTo({
          center: [
            journey.position.coordinate.lng,
            journey.position.coordinate.lat,
          ],
          duration: reducedMotion ? 0 : 650,
        });
      }
    }
  }, [journey.position, split, followTrain, mapReady, reducedMotion]);

  const toggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      await wrapperRef.current.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  };

  const controlStyle: React.CSSProperties = {
    width: "36px",
    height: "36px",
    borderRadius: "8px",
    border: "1px solid rgba(255,255,255,0.16)",
    backgroundColor: "rgba(15, 23, 42, 0.86)",
    color: "#f8fafc",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  };

  return (
    <div
      ref={wrapperRef}
      className="rv-map-shell"
      style={{
        position: "relative",
        borderRadius: isFullscreen ? "0px" : "var(--radius-panel)",
        overflow: "hidden",
        backgroundColor: "var(--map-bg)",
        border: "1px solid var(--border)",
      }}
    >
      {!route || webglFailed ? (
        <StaticRouteFallback journey={journey} onSelectStop={onSelectStop} />
      ) : (
        <div
          ref={mapContainerRef}
          aria-label={`Live journey map for ${journey.run.train.number} ${journey.run.train.name}`}
          style={{ width: "100%", height: "100%" }}
        />
      )}

      {/* Position source & quality pill */}
      <div
        style={{
          position: "absolute",
          top: "12px",
          left: "12px",
          zIndex: 5,
          display: "flex",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <span
          style={{
            padding: "5px 10px",
            borderRadius: "9999px",
            backgroundColor: "rgba(15, 23, 42, 0.86)",
            border: "1px solid rgba(255,255,255,0.14)",
            color: "#e2e8f0",
            fontSize: "12px",
            fontWeight: 500,
          }}
        >
          {journey.position?.source === "provider_gps"
            ? "Provider live telemetry"
            : journey.position?.source === "station_fallback"
              ? "Location based on station data"
              : "Location estimated from route progress"}
        </span>
        {route?.geometrySource === "station_fallback" ? (
          <span
            style={{
              padding: "5px 10px",
              borderRadius: "9999px",
              backgroundColor: "rgba(183, 121, 31, 0.9)",
              color: "#ffffff",
              fontSize: "12px",
              fontWeight: 500,
            }}
          >
            Approximate station-to-station route
          </span>
        ) : null}
      </div>

      {/* Floating Map Controls */}
      <div
        style={{
          position: "absolute",
          top: "12px",
          right: "12px",
          zIndex: 5,
          display: "flex",
          flexDirection: "column",
          gap: "6px",
          alignItems: "flex-end",
        }}
      >
        <button
          type="button"
          aria-pressed={followTrain}
          onClick={() => {
            setFollowTrain((v) => !v);
            if (journey.position?.coordinate && mapRef.current) {
              mapRef.current.easeTo({
                center: [
                  journey.position.coordinate.lng,
                  journey.position.coordinate.lat,
                ],
                zoom: Math.max(mapRef.current.getZoom(), 6.5),
                duration: reducedMotion ? 0 : 500,
              });
            }
          }}
          style={{
            height: "36px",
            padding: "0 12px",
            borderRadius: "9999px",
            border: "1px solid rgba(255,255,255,0.2)",
            backgroundColor: followTrain
              ? "var(--accent)"
              : "rgba(15, 23, 42, 0.86)",
            color: "#ffffff",
            fontSize: "12px",
            fontWeight: 500,
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            cursor: "pointer",
          }}
        >
          <Navigation size={13} aria-hidden="true" />
          <span>{followTrain ? "Following train" : "Follow train"}</span>
        </button>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <button
            type="button"
            aria-label="Zoom in"
            style={controlStyle}
            onClick={() => mapRef.current?.zoomIn()}
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            style={controlStyle}
            onClick={() => mapRef.current?.zoomOut()}
          >
            <Minus size={16} />
          </button>
          <button
            type="button"
            aria-label="Reset 2D compass north"
            style={controlStyle}
            onClick={() => mapRef.current?.resetNorthPitch()}
          >
            <Compass size={16} />
          </button>
          <button
            type="button"
            aria-label="Toggle map legend"
            style={controlStyle}
            onClick={() => setShowLegend((v) => !v)}
          >
            <Layers size={16} />
          </button>
          <button
            type="button"
            aria-label={isFullscreen ? "Exit fullscreen map" : "Enter fullscreen map"}
            style={controlStyle}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>

      {showLegend ? (
        <div
          style={{
            position: "absolute",
            bottom: "38px",
            right: "12px",
            zIndex: 6,
            backgroundColor: "rgba(15, 23, 42, 0.92)",
            border: "1px solid rgba(255,255,255,0.16)",
            borderRadius: "10px",
            padding: "10px 12px",
            color: "#e2e8f0",
            fontSize: "12px",
            display: "grid",
            gap: "6px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                width: "18px",
                height: "3px",
                backgroundColor: "#3b82f6",
                display: "inline-block",
              }}
            />
            <span>Completed route</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                width: "18px",
                borderTop: "2px dashed #64748b",
                display: "inline-block",
              }}
            />
            <span>Remaining route</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "9999px",
                backgroundColor: "#f59e0b",
                display: "inline-block",
              }}
            />
            <span>Next station</span>
          </div>
          {places.length > 0 ? (
            <div style={{ color: "#94a3b8" }}>
              {places.length} mapped nearby features loaded
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function StaticRouteFallback({
  journey,
  onSelectStop,
}: {
  journey: JourneyView;
  onSelectStop?: (stop: JourneyStop) => void;
}) {
  const stops = journey.route?.stops.filter((s) => s.isHalt) ?? [];
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        padding: "56px 20px 20px",
        overflowY: "auto",
        color: "#e2e8f0",
      }}
    >
      <div style={{ fontSize: "13px", color: "#94a3b8", marginBottom: "12px" }}>
        Interactive WebGL map unavailable. Showing accessible route sequence fallback.
      </div>
      <div style={{ display: "grid", gap: "8px" }}>
        {stops.map((stop) => (
          <button
            key={stop.sequence}
            type="button"
            onClick={() => onSelectStop?.(stop)}
            style={{
              textAlign: "left",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid rgba(255,255,255,0.12)",
              backgroundColor: "rgba(30, 41, 59, 0.7)",
              color: "#f8fafc",
              display: "flex",
              justifyContent: "space-between",
              cursor: "pointer",
            }}
          >
            <span>
              {stop.station.name} ({stop.station.code})
            </span>
            <span className="rv-tabular" style={{ color: "#94a3b8", fontSize: "12px" }}>
              {stop.distanceFromOriginKm ?? "—"} km · {stop.status}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
