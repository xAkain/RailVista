"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { JourneyStreamEvent, JourneyView } from "@railvista/contracts";
import { getJourneyLiveSnapshotApi, getJourneyStreamUrl } from "@/lib/api-client";

export type StreamConnectionState = "connecting" | "live" | "reconnecting" | "offline";

const MAX_RESYNC_BACKOFF_MS = 30_000;

export function useLiveJourney(
  journeyId: string | null,
  initialJourney: JourneyView | null,
  enabled = true
) {
  const [journey, setJourney] = useState<JourneyView | null>(initialJourney);
  const [connectionState, setConnectionState] =
    useState<StreamConnectionState>("connecting");
  const lastSequenceRef = useRef<number>(0);
  const resyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resyncAttemptRef = useRef(0);

  useEffect(() => {
    setJourney(initialJourney);
  }, [initialJourney]);

  const applyEvent = useCallback((parsed: JourneyStreamEvent) => {
    if (parsed.sequence <= lastSequenceRef.current) return;
    lastSequenceRef.current = parsed.sequence;
    setJourney((prev) =>
      prev
        ? {
            ...prev,
            ...parsed.payload,
            run: parsed.payload.run ?? prev.run,
            route: parsed.payload.route ?? prev.route,
          }
        : ((parsed.payload as JourneyView | undefined) ?? null)
    );
  }, []);

  const resync = useCallback(() => {
    if (!journeyId) return;
    if (resyncTimerRef.current) clearTimeout(resyncTimerRef.current);
    const delay = Math.min(
      MAX_RESYNC_BACKOFF_MS,
      1000 * 2 ** resyncAttemptRef.current
    );
    resyncAttemptRef.current += 1;
    resyncTimerRef.current = setTimeout(() => {
      void getJourneyLiveSnapshotApi(journeyId)
        .then((snapshot) => {
          resyncAttemptRef.current = 0;
          setJourney((prev) =>
            prev
              ? { ...prev, ...snapshot, run: snapshot.run, route: prev.route }
              : snapshot
          );
        })
        .catch(() => {
          // Swallow: an EventSource reconnect or the next attempt will retry.
        });
    }, delay);
  }, [journeyId]);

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
      // Each subscribe opens a new server-side tracker whose sequence restarts
      // at 1, so stale sequence numbers from a previous connection must be
      // dropped or every later event is silently discarded.
      lastSequenceRef.current = 0;
      source = new EventSource(getJourneyStreamUrl(journeyId!));

      const handleEvent = (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data) as JourneyStreamEvent;
          if (
            !parsed ||
            typeof parsed !== "object" ||
            typeof parsed.sequence !== "number"
          ) {
            return;
          }
          if (parsed.sequence <= lastSequenceRef.current) return;
          lastSequenceRef.current = parsed.sequence;
          attempt = 0;
          setConnectionState("live");
          applyEvent(parsed);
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
        const baseDelay =
          backoffSteps[Math.min(attempt, backoffSteps.length - 1)] ?? 20000;
        const jitter = Math.round(Math.random() * 500);
        attempt += 1;
        // Pull a REST snapshot while the stream is down so the UI does not
        // freeze on pre-outage data until the stream reconnects.
        resync();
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
  }, [journeyId, enabled, applyEvent, resync]);

  useEffect(() => {
    return () => {
      if (resyncTimerRef.current) clearTimeout(resyncTimerRef.current);
    };
  }, []);

  return { journey, setJourney, connectionState };
}
