export type MediaType =
  | "movie"
  | "series"
  | "anime"
  | "book"
  | "manga"
  | "manhwa";
export const isReading = (type: MediaType) =>
  type === "book" || type === "manga" || type === "manhwa";

export type Status =
  | "want"
  | "suggested"
  | "going"
  | "done"
  | "paused"
  | "dropped"
  | "waiting";
export interface Person {
  id: string;
  name: string;
  image?: string;
  imageCandidates?: string[];
  role?: string;
  provider: "tvmaze" | "wikidata" | "imdb" | "name";
  imdb?: string;
  tvmazeId?: string;
  sourceUrl?: string;
  birthday?: string;
  country?: string;
}
export interface Episode {
  id?: number;
  season: number;
  number: number;
  name?: string;
  airdate?: string;
  airstamp?: string;
  runtime?: number;
}
export interface Title {
  id: string;
  titleId?: string;
  title: string;
  type: MediaType;
  year?: number | null;
  catalogId?: string;
  cover?: string;
  posterCandidates?: string[];
  banner?: string;
  synopsis?: string;
  genres: string[];
  runtime?: number | null;
  score?: number | null;
  popularity?: number;
  popularityRank?: number;
  creator?: string;
  country?: string;
  language?: string;
  cast?: (Person | string)[];
  people?: Person[];
  tvmaze?: number;
  kitsu?: string;
  kitsuManga?: string;
  medium?: "anime" | "published";
  format?: string;
  alternativeTitles?: string[];
  catalogAliases?: string[];
  publicationStatus?: string;
  releaseDate?: string;
  episodeCount?: number;
  chapter?: number;
  chapters?: number;
  page?: number;
  pages?: number;
  userCount?: number;
  ratingsCount?: number;
  wd?: string;
  imdb?: string;
  sourceUrl?: string;
  status?: Status;
  rating?: number;
  fav?: boolean;
  notes?: string;
  tags?: string[];
  watchedEpisodes?: string[] | null;
  season?: number;
  episode?: number;
  added?: number;
  updated?: number;
  finished?: number | null;
  episodeCatalog?: Episode[];
  seasonGuide?: { number: number; episodes: number[] }[];
  recId?: string;
  inLibrary?: boolean;
  matchScore?: number;
  why?: string;
}
export interface WatchEvent {
  id: string;
  titleId: string;
  season: number | null;
  episode: number | null;
  watchedAt: string;
  mediaType: MediaType;
  eventType: string;
  runtimeMinutes: number | null;
  chapter?: number | null;
  page?: number | null;
  readingStart?: number | null;
}
export interface Intent {
  source: string;
  mediaType: string;
  resultCount: number;
  people: string[];
  genres: string[];
  desiredMood: string[];
  themes: string[];
  keywords: string[];
  similarTo: string[];
  [key: string]: unknown;
}
export interface RecSession {
  intent: Intent;
  mode: string;
  answers: string[];
  questions: string[];
  shown: string[];
  rejected: string[];
  current: Title | null;
  searchHints: { title: string; type: MediaType }[];
  lastRequest: string;
  useRatings: boolean;
}
