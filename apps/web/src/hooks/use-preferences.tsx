"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  FavouriteTrainItem,
  RecentSearchItem,
  UserPreferences,
} from "@railvista/contracts";

const PREFS_KEY = "railvista:preferences:v1";
const RECENTS_KEY = "railvista:recents:v1";
const FAVS_KEY = "railvista:favourites:v1";
const SESSION_KEY = "railvista:session:v1";

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "light",
  mapTheme: "dark",
  units: "metric",
  reducedMotion: false,
  mapLayers: {
    water: true,
    terrain: false,
    infrastructure: true,
    attractions: true,
    settlements: false,
    weather: true,
  },
  language: "en",
};

interface ToastMessage {
  id: string;
  text: string;
}

interface AppStateContextValue {
  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  recents: RecentSearchItem[];
  addRecent: (item: RecentSearchItem) => void;
  removeRecent: (trainNumber: string, journeyDate: string) => void;
  clearRecents: () => void;
  favourites: FavouriteTrainItem[];
  toggleFavourite: (item: FavouriteTrainItem) => boolean;
  isFavourite: (trainNumber: string) => boolean;
  sessionId: string;
  toast: (text: string) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [recents, setRecents] = useState<RecentSearchItem[]>([]);
  const [favourites, setFavourites] = useState<FavouriteTrainItem[]>([]);
  const [sessionId, setSessionId] = useState<string>("guest");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      const savedPrefs = localStorage.getItem(PREFS_KEY);
      if (savedPrefs) {
        setPreferences({
          ...DEFAULT_PREFERENCES,
          ...JSON.parse(savedPrefs),
        });
      }
      const savedRecents = localStorage.getItem(RECENTS_KEY);
      if (savedRecents) setRecents(JSON.parse(savedRecents));
      const savedFavs = localStorage.getItem(FAVS_KEY);
      if (savedFavs) setFavourites(JSON.parse(savedFavs));

      let sid = localStorage.getItem(SESSION_KEY);
      if (!sid) {
        sid = `sess_${Math.random().toString(36).slice(2, 12)}`;
        localStorage.setItem(SESSION_KEY, sid);
      }
      setSessionId(sid);
    } catch {
      // Ignore storage access failures in restricted environments
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const resolveTheme = () => {
      if (preferences.theme === "system") {
        return window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
      }
      return preferences.theme;
    };
    root.setAttribute("data-theme", resolveTheme());
  }, [preferences.theme]);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => {
      const next: UserPreferences = {
        ...prev,
        ...patch,
        mapLayers: {
          ...prev.mapLayers,
          ...(patch.mapLayers ?? {}),
        },
      };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const addRecent = useCallback((item: RecentSearchItem) => {
    setRecents((prev) => {
      const filtered = prev.filter(
        (r) => !(r.trainNumber === item.trainNumber && r.journeyDate === item.journeyDate)
      );
      const next = [item, ...filtered].slice(0, 10);
      try {
        localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const removeRecent = useCallback((trainNumber: string, journeyDate: string) => {
    setRecents((prev) => {
      const next = prev.filter(
        (r) => !(r.trainNumber === trainNumber && r.journeyDate === journeyDate)
      );
      try {
        localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const clearRecents = useCallback(() => {
    setRecents([]);
    try {
      localStorage.removeItem(RECENTS_KEY);
    } catch {
      // ignore
    }
  }, []);

  const toggleFavourite = useCallback((item: FavouriteTrainItem): boolean => {
    let added = false;
    setFavourites((prev) => {
      const exists = prev.some((f) => f.trainNumber === item.trainNumber);
      const next = exists
        ? prev.filter((f) => f.trainNumber !== item.trainNumber)
        : [item, ...prev].slice(0, 10);
      added = !exists;
      try {
        localStorage.setItem(FAVS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    return added;
  }, []);

  const isFavourite = useCallback(
    (trainNumber: string) => favourites.some((f) => f.trainNumber === trainNumber),
    [favourites]
  );

  const toast = useCallback((text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const value = useMemo<AppStateContextValue>(
    () => ({
      preferences,
      updatePreferences,
      recents,
      addRecent,
      removeRecent,
      clearRecents,
      favourites,
      toggleFavourite,
      isFavourite,
      sessionId,
      toast,
    }),
    [
      preferences,
      updatePreferences,
      recents,
      addRecent,
      removeRecent,
      clearRecents,
      favourites,
      toggleFavourite,
      isFavourite,
      sessionId,
      toast,
    ]
  );

  return (
    <AppStateContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        style={{
          position: "fixed",
          bottom: "20px",
          right: "20px",
          zIndex: 60,
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            style={{
              backgroundColor: "var(--text-primary)",
              color: "var(--bg)",
              padding: "10px 14px",
              borderRadius: "10px",
              fontSize: "13px",
              fontWeight: 500,
              boxShadow: "0 8px 20px rgba(0,0,0,0.16)",
            }}
          >
            {t.text}
          </div>
        ))}
      </div>
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error("useAppState must be used inside AppStateProvider");
  }
  return ctx;
}
