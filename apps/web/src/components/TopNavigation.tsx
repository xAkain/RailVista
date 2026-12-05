"use client";

import React from "react";
import Link from "next/link";
import { Settings, TrainFront } from "lucide-react";
import { SearchCombobox } from "./SearchCombobox";

export interface TopNavigationProps {
  showSearch?: boolean;
  readOnlyShare?: boolean;
}

export function TopNavigation({
  showSearch = false,
  readOnlyShare = false,
}: TopNavigationProps) {
  return (
    <header
      style={{
        height: "68px",
        borderBottom: "1px solid var(--border)",
        backgroundColor: "var(--surface)",
        position: "sticky",
        top: 0,
        zIndex: 30,
      }}
    >
      <div
        className="rv-container"
        style={{
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              fontWeight: 600,
              fontSize: "17px",
              letterSpacing: "-0.01em",
              color: "var(--text-primary)",
            }}
          >
            <span
              style={{
                width: "30px",
                height: "30px",
                borderRadius: "8px",
                backgroundColor: "var(--accent)",
                color: "#ffffff",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <TrainFront size={17} aria-hidden="true" />
            </span>
            <span>RailVista</span>
          </Link>

          {readOnlyShare ? (
            <span
              style={{
                fontSize: "12px",
                fontWeight: 500,
                padding: "3px 8px",
                borderRadius: "9999px",
                backgroundColor: "var(--surface-muted)",
                border: "1px solid var(--border)",
                color: "var(--text-secondary)",
              }}
            >
              Shared Live Journey
            </span>
          ) : null}
        </div>

        {showSearch && !readOnlyShare ? (
          <div style={{ flex: 1, maxWidth: "460px" }}>
            <SearchCombobox compact />
          </div>
        ) : null}

        <nav
          aria-label="Primary navigation"
          style={{ display: "flex", alignItems: "center", gap: "10px" }}
        >
          {readOnlyShare ? (
            <Link
              href="/"
              style={{
                padding: "8px 14px",
                borderRadius: "10px",
                backgroundColor: "var(--accent)",
                color: "#ffffff",
                fontSize: "13px",
                fontWeight: 500,
              }}
            >
              Open RailVista
            </Link>
          ) : (
            <Link
              href="/settings"
              aria-label="Settings"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 12px",
                borderRadius: "10px",
                border: "1px solid var(--border)",
                backgroundColor: "var(--surface)",
                fontSize: "13px",
                fontWeight: 500,
                color: "var(--text-secondary)",
              }}
            >
              <Settings size={15} aria-hidden="true" />
              <span>Settings</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
