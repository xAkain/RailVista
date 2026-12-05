"use client";

import { useEffect, useRef, useState } from "react";
import type { JourneyStreamEvent, JourneyView } from "@railvista/contracts";
import { getJourneyStreamUrl } from "@/lib/api-client";

export type StreamConnectionState = "connecting" | "live" | "reconnecting" | "offline";

export function useLiveJourney(
  journeyId: string | null,
  initialJourney: JourneyView | null,
  enabled = true
) {
  const [journey, setJourney] = useState<JourneyView | null>(initialJourney);
  const [connectionState, setConnectionState] =
    useState<StreamConnectionState>("connecting");
  const lastSequenceRef = useRef<number>(0);

  useEffect(() => {
    setJourney(initialJourney);
  }, [initialJourney]);

  useEffect(() => {
    if (!journeyId || !enabled) return;

    let cancelled = false;
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setConnectionState("offline");
        return;
      }

      setConnectionState(attempt === 0 ? "connecting" : "reconnecting");
      source = new EventSource(getJourneyStreamUrl(journeyId));

      const handleEvent = (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data) as JourneyStreamEvent;
          if (parsed.sequence <= lastSequenceRef.current) return;
          lastSequenceRef.current = parsed.sequence;
          attempt = 0;
          setConnectionState("live");
          setJourney((prev) =>
            prev
              ? {
                  ...prev,
                  ...parsed.payload,
                  run: parsed.payload.run ?? prev.run,
                  route: parsed.payload.route ?? prev.route,
                }
              : (parsed.payload as JourneyView)
          );
        } catch {
          // ignore malformed event payload
        }
      };

      source.addEventListener("journey.snapshot", handleEvent);
      source.addEventListener("journey.updated", handleEvent);
      source.addEventListener("journey.stale", handleEvent);
      source.addEventListener("journey.disruption", handleEvent);
      source.addEventListener("journey.completed", handleEvent);

      source.onopen = () => {
        attempt = 0;
        setConnectionState("live");
      };

      source.onerror = () => {
        source?.close();
        if (cancelled) return;
        setConnectionState("reconnecting");
        const backoffSteps = [1000, 2000, 5000, 10000, 20000];
        const baseDelay = backoffSteps[Math.min(attempt, backoffSteps.length - 1)] ?? 20000;
        const jitter = Math.round(Math.random() * 500);
        attempt += 1;
        retryTimer = setTimeout(connect, baseDelay + jitter);
      };
    };

    connect();

    const handleOnline = () => connect();
    const handleOffline = () => setConnectionState("offline");
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      cancelled = true;
      source?.close();
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [journeyId, enabled]);

  return { journey, setJourney, connectionState };
}
