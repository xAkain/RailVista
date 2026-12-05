import React from "react";
import type { Freshness, TrainRunStatus } from "@railvista/contracts";
import { formatDelayLabel, formatRelativeAge } from "@railvista/domain";

export interface StatusPillProps {
  status: TrainRunStatus;
  delayMinutes?: number | null;
}

export function StatusPill({ status, delayMinutes }: StatusPillProps) {
  const label = formatDelayLabel(delayMinutes, status);

  let tone: "success" | "warning" | "danger" | "info" | "neutral" = "neutral";
  let symbol = "•";

  if (status === "cancelled" || status === "partially_cancelled" || status === "diverted") {
    tone = "danger";
    symbol = "▲";
  } else if (status === "completed") {
    tone = "success";
    symbol = "✓";
  } else if (delayMinutes != null && delayMinutes > 5) {
    tone = "warning";
    symbol = "◔";
  } else if (delayMinutes != null && delayMinutes <= 5) {
    tone = "success";
    symbol = "●";
  } else if (status === "scheduled" || status === "running") {
    tone = "info";
    symbol = "○";
  }

  const toneStyles: Record<typeof tone, React.CSSProperties> = {
    success: {
      color: "var(--success)",
      backgroundColor: "var(--success-soft)",
      borderColor: "color-mix(in srgb, var(--success) 25%, transparent)",
    },
    warning: {
      color: "var(--warning)",
      backgroundColor: "var(--warning-soft)",
      borderColor: "color-mix(in srgb, var(--warning) 28%, transparent)",
    },
    danger: {
      color: "var(--danger)",
      backgroundColor: "var(--danger-soft)",
      borderColor: "color-mix(in srgb, var(--danger) 28%, transparent)",
    },
    info: {
      color: "var(--info)",
      backgroundColor: "var(--info-soft)",
      borderColor: "color-mix(in srgb, var(--info) 25%, transparent)",
    },
    neutral: {
      color: "var(--text-secondary)",
      backgroundColor: "var(--surface-muted)",
      borderColor: "var(--border)",
    },
  };

  return (
    <span
      className="rv-tabular"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "4px 10px",
        borderRadius: "9999px",
        border: "1px solid",
        fontSize: "13px",
        fontWeight: 500,
        lineHeight: 1.3,
        ...toneStyles[tone],
      }}
    >
      <span aria-hidden="true" style={{ fontSize: "10px" }}>
        {symbol}
      </span>
      <span>{label}</span>
    </span>
  );
}

export interface FreshnessIndicatorProps {
  freshness: Freshness;
  lastUpdatedAt?: string | null;
}

export function FreshnessIndicator({
  freshness,
  lastUpdatedAt,
}: FreshnessIndicatorProps) {
  const relative = formatRelativeAge(lastUpdatedAt);
  const abs = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZone: "Asia/Kolkata",
      }) + " IST"
    : "Source timestamp unavailable";

  const colorMap: Record<Freshness, string> = {
    fresh: "var(--success)",
    aging: "var(--warning)",
    stale: "var(--warning)",
    unavailable: "var(--text-muted)",
  };

  const prefix =
    freshness === "stale" ? "Stale · " : freshness === "aging" ? "Aging · " : "";

  return (
    <span
      title={`Source observation: ${abs}`}
      aria-label={`${prefix}${relative}. Source time ${abs}`}
      className="rv-tabular"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        fontSize: "12px",
        fontWeight: 500,
        color: freshness === "fresh" ? "var(--text-secondary)" : colorMap[freshness],
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: "7px",
          height: "7px",
          borderRadius: "9999px",
          backgroundColor: colorMap[freshness],
          display: "inline-block",
        }}
      />
      <span>
        {prefix}
        {relative}
      </span>
    </span>
  );
}

export interface MetricCardProps {
  label: string;
  value: string | null;
  supporting?: string;
}

export function MetricCard({ label, value, supporting }: MetricCardProps) {
  return (
    <div
      style={{
        backgroundColor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-card)",
        padding: "14px 16px",
      }}
    >
      <div
        style={{
          fontSize: "12px",
          fontWeight: 500,
          color: "var(--text-secondary)",
          marginBottom: "6px",
        }}
      >
        {label}
      </div>
      <div
        className="rv-tabular"
        style={{
          fontSize: "22px",
          fontWeight: 600,
          lineHeight: 1.15,
          color: value ? "var(--text-primary)" : "var(--text-muted)",
        }}
      >
        {value ?? "Unavailable"}
      </div>
      {supporting ? (
        <div
          style={{
            fontSize: "11px",
            color: "var(--text-muted)",
            marginTop: "6px",
          }}
        >
          {supporting}
        </div>
      ) : null}
    </div>
  );
}
