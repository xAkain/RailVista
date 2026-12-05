import type {
  FavouriteTrainItem,
  RecentSearchItem,
  UserPreferences,
} from "@railvista/contracts";

interface UserAccountState {
  id: string;
  email: string;
  displayName: string;
  preferences: UserPreferences;
  favourites: FavouriteTrainItem[];
  recentSearches: RecentSearchItem[];
}

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "light",
  mapTheme: "dark",
  units: "metric",
  reducedMotion: false,
  mapLayers: {
    water: false,
    terrain: false,
    infrastructure: false,
    attractions: false,
    settlements: false,
    weather: true,
  },
  language: "en",
};

export class UserService {
  private readonly accounts = new Map<string, UserAccountState>();

  private getOrCreate(userId: string): UserAccountState {
    let account = this.accounts.get(userId);
    if (!account) {
      account = {
        id: userId,
        email: "traveller@railvista.local",
        displayName: "RailVista Traveller",
        preferences: { ...DEFAULT_PREFERENCES, mapLayers: { ...DEFAULT_PREFERENCES.mapLayers } },
        favourites: [],
        recentSearches: [],
      };
      this.accounts.set(userId, account);
    }
    return account;
  }

  getProfile(userId: string) {
    return this.getOrCreate(userId);
  }

  updatePreferences(userId: string, patch: Partial<UserPreferences>): UserPreferences {
    const account = this.getOrCreate(userId);
    account.preferences = {
      ...account.preferences,
      ...patch,
      mapLayers: {
        ...account.preferences.mapLayers,
        ...(patch.mapLayers ?? {}),
      },
    };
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
    return account.favourites;
  }

  removeFavourite(userId: string, trainNumber: string): FavouriteTrainItem[] {
    const account = this.getOrCreate(userId);
    account.favourites = account.favourites.filter(
      (f) => f.trainNumber !== trainNumber
    );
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
      return [];
    }
    account.recentSearches = account.recentSearches.filter(
      (r) =>
        !(
          r.trainNumber === trainNumber &&
          (!journeyDate || r.journeyDate === journeyDate)
        )
    );
    return account.recentSearches;
  }
}
