import type {
  FavouriteTrainItem,
  RecentSearchItem,
  UserPreferences,
} from "@railvista/contracts";
import { TtlMap } from "../cache/ttl-map.js";

interface UserAccountState {
  id: string;
  email: string;
  displayName: string;
  preferences: UserPreferences;
  favourites: FavouriteTrainItem[];
  recentSearches: RecentSearchItem[];
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "light",
  mapTheme: "dark",
  units: "metric",
  reducedMotion: false,
  mapLayers: {
    water: false,
    terrain: false,
    infrastructure: false,
    attractions: true,
    settlements: false,
    weather: true,
  },
  language: "en",
};

/**
 * Account records are ephemeral: there is no auth or database yet, so they are
 * kept in a TTL/LRU-bounded map rather than an unbounded one. Idle accounts
 * expire after 30 days; at most 10k accounts are retained.
 */
const ACCOUNT_IDLE_TTL_MS = 30 * 24 * 3600_000;
const MAX_ACCOUNTS = 10_000;

export class UserService {
  private readonly accounts = new TtlMap<UserAccountState>({
    maxEntries: MAX_ACCOUNTS,
    sweepIntervalMs: 10 * 60_000,
  });

  get size(): number {
    return this.accounts.size;
  }

  private getOrCreate(userId: string): UserAccountState {
    const existing = this.accounts.get(userId);
    const account: UserAccountState =
      existing ??
      {
        id: userId,
        email: "traveller@railvista.local",
        displayName: "RailVista Traveller",
        preferences: { ...DEFAULT_PREFERENCES, mapLayers: { ...DEFAULT_PREFERENCES.mapLayers } },
        favourites: [],
        recentSearches: [],
      };
    if (!existing) this.accounts.set(userId, account, ACCOUNT_IDLE_TTL_MS);
    return account;
  }

  /** Persist mutations back into the TTL map so the idle timer restarts. */
  private touch(account: UserAccountState): void {
    this.accounts.set(account.id, account, ACCOUNT_IDLE_TTL_MS);
  }

  getProfile(userId: string) {
    return this.getOrCreate(userId);
  }

  updatePreferences(
    userId: string,
    patch: Partial<Omit<UserPreferences, "mapLayers">> & {
      mapLayers?: Partial<UserPreferences["mapLayers"]>;
    }
  ): UserPreferences {
    const account = this.getOrCreate(userId);
    account.preferences = {
      ...account.preferences,
      ...patch,
      mapLayers: {
        ...account.preferences.mapLayers,
        ...(patch.mapLayers ?? {}),
      },
    };
    this.touch(account);
    return account.preferences;
  }

  listFavourites(userId: string): FavouriteTrainItem[] {
    return this.getOrCreate(userId).favourites;
  }

  addFavourite(userId: string, item: FavouriteTrainItem): FavouriteTrainItem[] {
    const account = this.getOrCreate(userId);
    const filtered = account.favourites.filter(
      (f) => f.trainNumber !== item.trainNumber
    );
    account.favourites = [item, ...filtered].slice(0, 25);
    this.touch(account);
    return account.favourites;
  }

  removeFavourite(userId: string, trainNumber: string): FavouriteTrainItem[] {
    const account = this.getOrCreate(userId);
    account.favourites = account.favourites.filter(
      (f) => f.trainNumber !== trainNumber
    );
    this.touch(account);
    return account.favourites;
  }

  listRecents(userId: string): RecentSearchItem[] {
    return this.getOrCreate(userId).recentSearches;
  }

  upsertRecent(userId: string, item: RecentSearchItem): RecentSearchItem[] {
    const account = this.getOrCreate(userId);
    const filtered = account.recentSearches.filter(
      (r) =>
        !(r.trainNumber === item.trainNumber && r.journeyDate === item.journeyDate)
    );
    account.recentSearches = [item, ...filtered].slice(0, 10);
    this.touch(account);
    return account.recentSearches;
  }

  removeRecent(
    userId: string,
    trainNumber?: string,
    journeyDate?: string
  ): RecentSearchItem[] {
    const account = this.getOrCreate(userId);
    if (!trainNumber) {
      account.recentSearches = [];
      this.touch(account);
      return [];
    }
    account.recentSearches = account.recentSearches.filter(
      (r) =>
        !(
          r.trainNumber === trainNumber &&
          (!journeyDate || r.journeyDate === journeyDate)
        )
    );
    this.touch(account);
    return account.recentSearches;
  }
}
