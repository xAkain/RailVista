"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import type { TrainSearchResult } from "@railvista/contracts";
import { resolveJourneyDate } from "@railvista/domain";
import { searchTrainsApi } from "@/lib/api-client";
import { useAppState } from "@/hooks/use-preferences";

export interface SearchComboboxProps {
  compact?: boolean;
  autoFocus?: boolean;
}

export function SearchCombobox({ compact = false, autoFocus = false }: SearchComboboxProps) {
  const router = useRouter();
  const { addRecent } = useAppState();
  const listboxId = useId();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<TrainSearchResult[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const timer = setTimeout(async () => {
      try {
        const res = await searchTrainsApi(trimmed, controller.signal);
        setResults(res.items);
        setActiveIndex(res.items.length > 0 ? 0 : -1);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError("Search is temporarily unavailable. Please retry.");
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectTrain = (item: TrainSearchResult) => {
    const journeyDate = resolveJourneyDate(new Date(), "Asia/Kolkata");
    addRecent({
      trainNumber: item.trainNumber,
      trainName: item.trainName,
      origin: item.origin,
      destination: item.destination,
      journeyDate,
      lastOpenedAt: new Date().toISOString(),
    });
    setOpen(false);
    router.push(`/train/${encodeURIComponent(item.trainNumber)}/${journeyDate}`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length === 0 ? -1 : (prev + 1) % results.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length === 0 ? -1 : (prev - 1 + results.length) % results.length
      );
    } else if (e.key === "Enter" && open && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault();
      selectTrain(results[activeIndex]);
    }
  };

  const showDropdown = open && query.trim().length > 0;

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: compact ? "460px" : "680px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          height: compact ? "40px" : "48px",
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-card)",
          padding: "0 12px",
          gap: "10px",
        }}
      >
        <Search
          size={18}
          aria-hidden="true"
          style={{ color: "var(--text-muted)", flexShrink: 0 }}
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            showDropdown && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
          }
          aria-label="Search train name or number"
          placeholder="Search train name or number"
          autoFocus={autoFocus}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          style={{
            flex: 1,
            border: "none",
            outline: "none",
            background: "transparent",
            fontSize: compact ? "14px" : "15px",
            minWidth: 0,
          }}
        />
        {loading ? (
          <Loader2
            size={16}
            aria-label="Searching"
            style={{ color: "var(--accent)", flexShrink: 0 }}
          />
        ) : null}
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setResults([]);
              inputRef.current?.focus();
            }}
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: "4px",
              color: "var(--text-muted)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={16} />
          </button>
        ) : null}
      </div>

      {showDropdown ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Train search results"
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            right: 0,
            maxHeight: "420px",
            overflowY: "auto",
            backgroundColor: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-card)",
            boxShadow: "0 12px 28px rgba(17, 24, 39, 0.12)",
            zIndex: 50,
          }}
        >
          {loading && results.length === 0 ? (
            <div style={{ padding: "12px 16px", display: "grid", gap: "10px" }}>
              <div className="rv-skeleton" style={{ height: "18px", width: "70%" }} />
              <div className="rv-skeleton" style={{ height: "18px", width: "55%" }} />
            </div>
          ) : error ? (
            <div
              style={{
                padding: "14px 16px",
                fontSize: "13px",
                color: "var(--danger)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setQuery((q) => `${q} `)}
                style={{
                  border: "1px solid var(--border)",
                  backgroundColor: "var(--surface)",
                  borderRadius: "8px",
                  padding: "4px 10px",
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                Retry
              </button>
            </div>
          ) : results.length === 0 ? (
            <div
              style={{
                padding: "16px",
                fontSize: "13px",
                color: "var(--text-secondary)",
              }}
            >
              No trains found. Check the name or number and try again.
            </div>
          ) : (
            results.map((item, index) => {
              const active = index === activeIndex;
              return (
                <button
                  key={item.trainNumber}
                  id={`${listboxId}-opt-${index}`}
                  role="option"
                  aria-selected={active}
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectTrain(item)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "12px 16px",
                    border: "none",
                    borderBottom:
                      index === results.length - 1 ? "none" : "1px solid var(--border)",
                    backgroundColor: active ? "var(--surface-muted)" : "transparent",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        fontSize: "14px",
                        fontWeight: 600,
                        color: "var(--text-primary)",
                      }}
                    >
                      <span className="rv-tabular">{item.trainNumber}</span>
                      <span>{item.trainName}</span>
                    </div>
                    <div
                      style={{
                        fontSize: "12px",
                        color: "var(--text-secondary)",
                        marginTop: "2px",
                      }}
                    >
                      {item.origin.name} ({item.origin.code}) → {item.destination.name} (
                      {item.destination.code})
                    </div>
                  </div>
                  {item.category ? (
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 500,
                        padding: "3px 8px",
                        borderRadius: "9999px",
                        backgroundColor: "var(--surface-muted)",
                        border: "1px solid var(--border)",
                        color: "var(--text-secondary)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.category}
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
