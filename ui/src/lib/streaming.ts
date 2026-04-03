import type {
  StreamingDashboard,
  StreamingData,
  StreamingDiscoverItem,
  StreamingPreference,
  StreamingProvider,
  StreamingRecommendation,
  StreamingReleaseItem,
  StreamingSourceType,
  StreamingTitle,
  StreamingTitlePriority,
  StreamingTitleStatus,
  StreamingTitleType,
  StreamingWatchProgress,
} from "@/lib/types";

function nowIso() {
  return new Date().toISOString();
}

function createId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function asString(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(Math.max(value, minimum), maximum);
}

const streamingStatuses: StreamingTitleStatus[] = ["watchlist", "in_progress", "watched", "dropped"];
const streamingTypes: StreamingTitleType[] = ["movie", "show"];
const streamingPriorities: StreamingTitlePriority[] = ["low", "medium", "high"];
const streamingSources: StreamingSourceType[] = ["manual", "mock", "synced"];

const discoverCatalog: StreamingDiscoverItem[] = [
  {
    id: "discover_silo",
    title: "Silo",
    type: "show",
    year: 2023,
    genres: ["Sci-Fi", "Mystery", "Drama"],
    provider: "Apple TV+",
    externalRating: "8.1",
    notes: "Slow-burn mystery with strong world building.",
    sourceType: "mock",
  },
  {
    id: "discover_shogun",
    title: "Shogun",
    type: "show",
    year: 2024,
    genres: ["Drama", "History"],
    provider: "Hulu",
    externalRating: "8.7",
    notes: "Prestige historical drama with high production value.",
    sourceType: "mock",
  },
  {
    id: "discover_dune_part_two",
    title: "Dune: Part Two",
    type: "movie",
    year: 2024,
    genres: ["Sci-Fi", "Adventure"],
    provider: "Max",
    externalRating: "8.5",
    notes: "Big-screen sci-fi with strong momentum for movie night.",
    sourceType: "mock",
  },
  {
    id: "discover_bear",
    title: "The Bear",
    type: "show",
    year: 2022,
    genres: ["Drama", "Comedy"],
    provider: "Hulu",
    externalRating: "8.6",
    notes: "Fast, emotional, and easy to keep moving through.",
    sourceType: "mock",
  },
  {
    id: "discover_fall_guy",
    title: "The Fall Guy",
    type: "movie",
    year: 2024,
    genres: ["Action", "Comedy"],
    provider: "Peacock",
    externalRating: "7.0",
    notes: "Lighter action pick for an easy night.",
    sourceType: "mock",
  },
  {
    id: "discover_reacher",
    title: "Reacher",
    type: "show",
    year: 2022,
    genres: ["Action", "Thriller"],
    provider: "Prime Video",
    externalRating: "8.0",
    notes: "Straightforward, high-momentum action series.",
    sourceType: "mock",
  },
  {
    id: "discover_past_lives",
    title: "Past Lives",
    type: "movie",
    year: 2023,
    genres: ["Drama", "Romance"],
    provider: "Paramount+",
    externalRating: "7.8",
    notes: "Character-driven movie if you want something quieter.",
    sourceType: "mock",
  },
  {
    id: "discover_foundation",
    title: "Foundation",
    type: "show",
    year: 2021,
    genres: ["Sci-Fi", "Adventure"],
    provider: "Apple TV+",
    externalRating: "7.6",
    notes: "Ambitious sci-fi with a longer-arc payoff.",
    sourceType: "mock",
  },
];

const releaseCatalog: StreamingReleaseItem[] = [
  {
    id: "release_last_of_us_s2",
    title: "The Last of Us Season 2",
    type: "show",
    year: 2025,
    genres: ["Drama", "Sci-Fi"],
    provider: "Max",
    releaseDate: "2026-04-14",
    notes: "Major returning series worth flagging early.",
    sourceType: "mock",
  },
  {
    id: "release_alien_earth",
    title: "Alien: Earth",
    type: "show",
    year: 2026,
    genres: ["Sci-Fi", "Horror"],
    provider: "Hulu",
    releaseDate: "2026-05-20",
    notes: "Upcoming franchise show with strong discovery appeal.",
    sourceType: "mock",
  },
  {
    id: "release_knives_out_three",
    title: "Wake Up Dead Man",
    type: "movie",
    year: 2026,
    genres: ["Mystery", "Comedy"],
    provider: "Netflix",
    releaseDate: "2026-06-12",
    notes: "Good future movie-night candidate.",
    sourceType: "mock",
  },
  {
    id: "release_andor",
    title: "Andor Season 2",
    type: "show",
    year: 2026,
    genres: ["Sci-Fi", "Drama"],
    provider: "Disney+",
    releaseDate: "2026-07-08",
    notes: "Flagged for viewers who like prestige sci-fi.",
    sourceType: "mock",
  },
];

export function createDefaultStreamingPreferences(): StreamingPreference {
  return {
    favoriteGenres: [],
    preferredProviders: [],
    preferredTypes: ["movie", "show"],
    minimumYear: 2000,
    minimumRating: 0,
  };
}

export function createDefaultWatchProgress(overrides?: Partial<StreamingWatchProgress>): StreamingWatchProgress {
  return {
    seasonsWatched: 0,
    currentSeason: 1,
    currentEpisode: 1,
    progressNotes: "",
    lastWatchedAt: "",
    ...overrides,
  };
}

export function createDefaultStreamingTitle(): StreamingTitle {
  return {
    id: createId("stream"),
    title: "",
    type: "movie",
    year: new Date().getFullYear(),
    genres: [],
    provider: "",
    status: "watchlist",
    externalRating: "",
    userRating: 0,
    liked: null,
    priority: "medium",
    notes: "",
    watchProgress: createDefaultWatchProgress(),
    rewatch: false,
    dateAdded: nowIso(),
    dateWatched: "",
    sourceType: "manual",
  };
}

export function createDefaultStreamingData(): StreamingData {
  return {
    titles: [],
    preferences: createDefaultStreamingPreferences(),
    updatedAt: nowIso(),
  };
}

export function normalizeStreamingPreference(input?: Partial<StreamingPreference>): StreamingPreference {
  const fallback = createDefaultStreamingPreferences();
  const preferredTypes = Array.isArray(input?.preferredTypes)
    ? input.preferredTypes.filter((value): value is StreamingTitleType => streamingTypes.includes(value))
    : fallback.preferredTypes;

  return {
    favoriteGenres: Array.isArray(input?.favoriteGenres)
      ? input.favoriteGenres.filter((genre): genre is string => typeof genre === "string" && genre.trim().length > 0)
      : fallback.favoriteGenres,
    preferredProviders: Array.isArray(input?.preferredProviders)
      ? input.preferredProviders.filter((provider): provider is string => typeof provider === "string" && provider.trim().length > 0)
      : fallback.preferredProviders,
    preferredTypes: preferredTypes.length > 0 ? preferredTypes : fallback.preferredTypes,
    minimumYear: clamp(Math.round(asNumber(input?.minimumYear, fallback.minimumYear)), 1950, new Date().getFullYear() + 2),
    minimumRating: clamp(asNumber(input?.minimumRating, fallback.minimumRating), 0, 10),
  };
}

export function normalizeWatchProgress(input?: Partial<StreamingWatchProgress>): StreamingWatchProgress {
  const fallback = createDefaultWatchProgress();
  return {
    seasonsWatched: Math.max(0, Math.round(asNumber(input?.seasonsWatched, fallback.seasonsWatched))),
    currentSeason: Math.max(1, Math.round(asNumber(input?.currentSeason, fallback.currentSeason))),
    currentEpisode: Math.max(1, Math.round(asNumber(input?.currentEpisode, fallback.currentEpisode))),
    progressNotes: asString(input?.progressNotes),
    lastWatchedAt: asString(input?.lastWatchedAt),
  };
}

export function normalizeStreamingTitle(input: Partial<StreamingTitle>): StreamingTitle {
  return {
    id: input.id || createId("stream"),
    title: asString(input.title, "Untitled").trim() || "Untitled",
    type: streamingTypes.includes(input.type as StreamingTitleType) ? (input.type as StreamingTitleType) : "movie",
    year: clamp(Math.round(asNumber(input.year, new Date().getFullYear())), 1900, new Date().getFullYear() + 2),
    genres: Array.isArray(input.genres)
      ? input.genres.filter((genre): genre is string => typeof genre === "string" && genre.trim().length > 0)
      : [],
    provider: asString(input.provider),
    status: streamingStatuses.includes(input.status as StreamingTitleStatus) ? (input.status as StreamingTitleStatus) : "watchlist",
    externalRating: asString(input.externalRating),
    userRating: clamp(asNumber(input.userRating, 0), 0, 10),
    liked: input.liked === true ? true : input.liked === false ? false : null,
    priority: streamingPriorities.includes(input.priority as StreamingTitlePriority)
      ? (input.priority as StreamingTitlePriority)
      : "medium",
    notes: asString(input.notes),
    watchProgress: normalizeWatchProgress(input.watchProgress),
    rewatch: Boolean(input.rewatch),
    dateAdded: asString(input.dateAdded, nowIso()),
    dateWatched: asString(input.dateWatched),
    sourceType: streamingSources.includes(input.sourceType as StreamingSourceType)
      ? (input.sourceType as StreamingSourceType)
      : "manual",
  };
}

export function normalizeStreamingData(input?: Partial<StreamingData>): StreamingData {
  const fallback = createDefaultStreamingData();
  return {
    titles: Array.isArray(input?.titles) ? dedupeTitlesById(input.titles.map(normalizeStreamingTitle)) : fallback.titles,
    preferences: normalizeStreamingPreference(input?.preferences),
    updatedAt: asString(input?.updatedAt, nowIso()),
  };
}

function normalizeGenre(value: string) {
  return value.trim().toLowerCase();
}

function titleAlreadyTracked(item: StreamingDiscoverItem, titles: StreamingTitle[]) {
  return titles.some((title) => title.title.toLowerCase() === item.title.toLowerCase() && title.type === item.type);
}

function dedupeTitlesById(titles: StreamingTitle[]) {
  const seen = new Set<string>();
  return titles.filter((title) => {
    if (seen.has(title.id)) {
      return false;
    }

    seen.add(title.id);
    return true;
  });
}

function getLikedGenres(titles: StreamingTitle[]) {
  const counts = new Map<string, number>();
  for (const title of titles) {
    const positiveSignal = title.liked === true || title.userRating >= 7;
    if (!positiveSignal) {
      continue;
    }

    for (const genre of title.genres) {
      const key = normalizeGenre(genre);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }

  return counts;
}

function scoreCatalogItem(item: StreamingDiscoverItem, data: StreamingData) {
  let score = 0;
  const likedGenres = getLikedGenres(data.titles);
  const favoriteGenres = new Set(data.preferences.favoriteGenres.map(normalizeGenre));
  const preferredProviders = new Set(data.preferences.preferredProviders.map((provider) => provider.toLowerCase()));

  for (const genre of item.genres) {
    const key = normalizeGenre(genre);
    if (favoriteGenres.has(key)) {
      score += 4;
    }
    if (likedGenres.has(key)) {
      score += likedGenres.get(key) || 0;
    }
  }

  if (preferredProviders.has(item.provider.toLowerCase())) {
    score += 2;
  }

  if (data.preferences.preferredTypes.includes(item.type)) {
    score += 1;
  }

  if (item.year >= data.preferences.minimumYear) {
    score += 1;
  }

  const externalRating = Number(item.externalRating || 0);
  if (Number.isFinite(externalRating) && externalRating >= data.preferences.minimumRating) {
    score += 1;
  }

  return score;
}

function buildRecommendationReason(item: StreamingDiscoverItem, data: StreamingData) {
  const favoriteGenres = new Set(data.preferences.favoriteGenres.map(normalizeGenre));
  const matchedFavoriteGenres = item.genres.filter((genre) => favoriteGenres.has(normalizeGenre(genre)));

  if (matchedFavoriteGenres.length > 0) {
    return `Matches your saved ${matchedFavoriteGenres.slice(0, 2).join(" / ")} preferences.`;
  }

  const likedGenres = getLikedGenres(data.titles);
  const matchedHistoryGenres = item.genres.filter((genre) => likedGenres.has(normalizeGenre(genre)));
  if (matchedHistoryGenres.length > 0) {
    return `Lines up with genres you usually rate well: ${matchedHistoryGenres.slice(0, 2).join(" / ")}.`;
  }

  const preferredProviders = new Set(data.preferences.preferredProviders.map((provider) => provider.toLowerCase()));
  if (preferredProviders.has(item.provider.toLowerCase())) {
    return `Available on one of your preferred services: ${item.provider}.`;
  }

  if (data.preferences.preferredTypes.includes(item.type)) {
    return `Fits your saved ${item.type === "movie" ? "movie" : "show"} preference.`;
  }

  return "Picked from your saved history and preference filters.";
}

export function buildStreamingRecommendations(data: StreamingData): StreamingRecommendation[] {
  const positiveSignals = data.titles.filter((title) => title.liked === true || title.userRating >= 7);
  if (positiveSignals.length === 0 && data.preferences.favoriteGenres.length === 0) {
    return [];
  }

  return discoverCatalog
    .filter((item) => !titleAlreadyTracked(item, data.titles))
    .map((item) => ({
      id: `rec_${item.id}`,
      title: item.title,
      type: item.type,
      year: item.year,
      genres: item.genres,
      provider: item.provider,
      reason: buildRecommendationReason(item, data),
      matchScore: scoreCatalogItem(item, data),
      sourceType: "mock" as const,
    }))
    .filter((item) => item.matchScore > 0)
    .sort((left, right) => right.matchScore - left.matchScore || right.year - left.year)
    .slice(0, 6);
}

export function buildStreamingDiscover(data: StreamingData): StreamingDiscoverItem[] {
  return [...discoverCatalog]
    .filter((item) => !titleAlreadyTracked(item, data.titles))
    .sort((left, right) => scoreCatalogItem(right, data) - scoreCatalogItem(left, data) || right.year - left.year)
    .slice(0, 8);
}

export function buildStreamingReleases(): StreamingReleaseItem[] {
  return [...releaseCatalog].sort((left, right) => left.releaseDate.localeCompare(right.releaseDate));
}

export function buildStreamingDashboard(
  data: StreamingData,
  providers: StreamingProvider[],
): StreamingDashboard {
  return {
    data,
    providers,
    recommendations: buildStreamingRecommendations(data),
    discover: buildStreamingDiscover(data),
    releases: buildStreamingReleases(),
  };
}
