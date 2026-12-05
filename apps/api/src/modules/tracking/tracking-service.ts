import type { JourneyStreamEvent, JourneyView } from "@railvista/contracts";
import type { JourneyService } from "../journey/journey-service.js";
import { parseJourneyId } from "../journey/journey-service.js";

type StreamListener = (event: JourneyStreamEvent) => void;

interface ActiveTracker {
  journeyId: string;
  listeners: Set<StreamListener>;
  timer: ReturnType<typeof setInterval> | null;
  sequence: number;
  lastView: JourneyView | null;
}

export class TrackingService {
  private readonly activeTrackers = new Map<string, ActiveTracker>();

  constructor(
    private readonly journeyService: JourneyService,
    private readonly pollIntervalMs = 60_000
  ) {}

  getActiveSubscriberCount(journeyId: string): number {
    return this.activeTrackers.get(journeyId)?.listeners.size ?? 0;
  }

  getActiveTrackerCount(): number {
    return this.activeTrackers.size;
  }

  async subscribe(
    journeyId: string,
    listener: StreamListener
  ): Promise<() => void> {
    const parsed = parseJourneyId(journeyId);
    if (!parsed) {
      throw new Error("Invalid journeyId");
    }

    let tracker = this.activeTrackers.get(journeyId);
    if (!tracker) {
      tracker = {
        journeyId,
        listeners: new Set(),
        timer: null,
        sequence: 0,
        lastView: null,
      };
      this.activeTrackers.set(journeyId, tracker);
    }

    tracker.listeners.add(listener);

    // Deliver immediate snapshot
    const { view } = await this.journeyService.getJourneyView(
      parsed.trainNumber,
      parsed.journeyDate,
      { includeRoute: false }
    );
    tracker.lastView = view;
    tracker.sequence += 1;
    listener({
      type: "journey.snapshot",
      sequence: tracker.sequence,
      timestamp: new Date().toISOString(),
      payload: view,
    });

    if (!tracker.timer) {
      tracker.timer = setInterval(() => {
        void this.pollAndBroadcast(journeyId);
      }, this.pollIntervalMs);
    }

    return () => {
      const current = this.activeTrackers.get(journeyId);
      if (!current) return;
      current.listeners.delete(listener);
      if (current.listeners.size === 0) {
        if (current.timer) clearInterval(current.timer);
        this.activeTrackers.delete(journeyId);
      }
    };
  }

  async pollAndBroadcast(journeyId: string, forceRefresh = false): Promise<JourneyView | null> {
    const parsed = parseJourneyId(journeyId);
    if (!parsed) return null;

    const { view } = await this.journeyService.getJourneyView(
      parsed.trainNumber,
      parsed.journeyDate,
      { includeRoute: false, forceRefresh }
    );

    const tracker = this.activeTrackers.get(journeyId);
    if (tracker) {
      tracker.lastView = view;
      tracker.sequence += 1;
      const eventType =
        view.run.status === "completed"
          ? "journey.completed"
          : view.run.freshness === "stale"
            ? "journey.stale"
            : view.run.exceptions.length > 0
              ? "journey.disruption"
              : "journey.updated";

      const event: JourneyStreamEvent = {
        type: eventType,
        sequence: tracker.sequence,
        timestamp: new Date().toISOString(),
        payload: view,
      };

      for (const listener of tracker.listeners) {
        listener(event);
      }
    }

    return view;
  }

  shutdown(): void {
    for (const tracker of this.activeTrackers.values()) {
      if (tracker.timer) clearInterval(tracker.timer);
    }
    this.activeTrackers.clear();
  }
}
