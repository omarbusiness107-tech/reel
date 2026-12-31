import type { Episode, MediaType, Person, Title } from "../core/types";
import { searchCore } from "../core/shared";
import { imageUrl, imdbId } from "../core/artwork";

const CINEMA = "https://v3-cinemeta.strem.io";
const TV = "https://api.tvmaze.com";
const KITSU = "https://kitsu.io/api/edge";
const JSON_API = "application/vnd.api+json";
export const readingCatalogEnabled =
  process.env.EXPO_PUBLIC_ENABLE_READING_CATALOG === "true";

class CatalogHttpError extends Error {
  constructor(readonly status: number) {
    super(
      status === 403
        ? "The provider denied this request (403)."
        : status === 429
          ? "This source is receiving too many requests. Try again shortly."
          : "Catalog request failed (" + status + "). Try again shortly.",
    );
  }
}

const cooldowns = new Map<string, number>();
export function retryCatalog(failureCount: number, error: unknown): boolean {
  return (
    failureCount < 1 &&
    (!(error instanceof CatalogHttpError) || error.status >= 500)
  );
}

function retryTime(value: string | null): number {
  if (value && /^\d+$/.test(value)) return Date.now() + Number(value) * 1000;
  return (value && Date.parse(value)) || Date.now() + 30_000;
}

export async function json<T>(
  url: string,
  signal?: AbortSignal,
  accept = "application/json",
): Promise<T> {
  const host = new URL(url).host;
  if ((cooldowns.get(host) || 0) > Date.now()) throw new CatalogHttpError(429);
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) abort();
  const timer = setTimeout(abort, 12_000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: accept },
    });
    if (!response.ok) {
      if (response.status === 429)
        cooldowns.set(
          host,
          Math.max(
            Date.now() + 1000,
            retryTime(response.headers.get("Retry-After")),
          ),
        );
      throw new CatalogHttpError(response.status);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted)
      throw new Error("This catalog took too long to respond.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

function exactDate(value?: string | null): string | undefined {
  const day = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(value || "")?.[1];
  if (!day) return;
  const at = new Date(day + "T00:00:00Z");
  return Number.isFinite(at.getTime()) && at.toISOString().slice(0, 10) === day
    ? day
    : undefined;
}

function positiveInt(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

export { isReading } from "../core/types";

export function matchesCategory(title: Title, category: MediaType): boolean {
  return (
    title.type === category ||
    (category === "anime" && (title.medium === "anime" || !!title.kitsu)) ||
    (category === "movie" &&
      title.type === "anime" &&
      /^(movie|film)$/i.test(title.format || ""))
  );
}

const text = (value?: string) =>
  (value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"');
const https = imageUrl;
interface TvShow {
  id: number;
  name: string;
  genres: string[];
  premiered?: string;
  summary?: string;
  image?: { original?: string; medium?: string };
  rating?: { average?: number };
  runtime?: number;
  averageRuntime?: number;
  language?: string;
  network?: { country?: { name: string } };
  url?: string;
  type?: string;
  externals?: { imdb?: string };
  weight?: number;
}
interface Meta {
  id?: string;
  imdb_id?: string;
  name: string;
  type: string;
  year?: string;
  releaseInfo?: string;
  poster?: string;
  background?: string;
  description?: string;
  genres?: string[];
  genre?: string[];
  director?: string[];
  cast?: string[];
  imdbRating?: string;
  runtime?: string;
  country?: string;
  released?: string;
}
export function tvTitle(show: TvShow): Title {
  return {
    id: `tvmaze:${show.id}`,
    catalogId: `tvmaze:${show.id}`,
    tvmaze: show.id,
    title: show.name,
    type:
      show.type === "Animation" && show.language === "Japanese"
        ? "anime"
        : "series",
    genres: [
      ...new Set([
        ...(show.genres || []),
        ...(show.type === "Animation" ? ["Animation"] : []),
      ]),
    ],
    year: Number(show.premiered?.slice(0, 4)) || null,
    releaseDate: exactDate(show.premiered),
    cover: https(show.image?.medium || show.image?.original),
    posterCandidates: [
      https(show.image?.original),
      https(show.image?.medium),
    ].filter((url): url is string => !!url),
    synopsis: text(show.summary),
    score: show.rating?.average,
    runtime: show.averageRuntime || show.runtime,
    language: show.language,
    country: show.network?.country?.name,
    sourceUrl: show.url || `${TV}/shows/${show.id}`,
    imdb: show.externals?.imdb,
    popularity: show.weight,
  };
}
export function movieTitle(meta: Meta): Title {
  const id = meta.imdb_id || meta.id || "";
  return {
    id: `imdb:${id}`,
    catalogId: `imdb:${id}`,
    imdb: id,
    title: meta.name,
    type: meta.type === "series" ? "series" : "movie",
    year: Number((meta.year || meta.releaseInfo || "").slice(0, 4)) || null,
    releaseDate: exactDate(meta.released),
    genres: meta.genres || meta.genre || [],
    cover: https(meta.poster),
    banner: https(meta.background),
    synopsis: meta.description,
    creator: meta.director?.join(", "),
    cast: meta.cast,
    score: Number(meta.imdbRating) || null,
    runtime: parseInt(meta.runtime || "", 10) || null,
    country: meta.country,
    sourceUrl: `https://www.imdb.com/title/${id}/`,
  };
}
interface Kitsu {
  id: string;
  attributes: {
    canonicalTitle?: string;
    titles?: Record<string, string | null>;
    abbreviatedTitles?: string[];
    synopsis?: string;
    startDate?: string;
    posterImage?: {
      large?: string;
      medium?: string;
      original?: string;
      small?: string;
    };
    coverImage?: { large?: string; original?: string };
    averageRating?: string;
    userCount?: number;
    ratingFrequencies?: Record<string, string | number>;
    episodeLength?: number;
    episodeCount?: number;
    chapterCount?: number;
    subtype?: string;
    mangaType?: string;
    status?: string;
  };
  relationships?: {
    categories?: { data?: { id: string; type: string }[] };
  };
}

type KitsuKind = "anime" | "manga";
interface KitsuList<T> {
  data: T[];
  links?: { next?: string | null };
  included?: { id: string; type: string; attributes?: { title?: string } }[];
}
function kitsuRequest<T>(
  path: string,
  params: Record<string, string>,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams(params).toString();
  return json<T>(
    KITSU + "/" + path + (query ? "?" + query : ""),
    signal,
    JSON_API,
  );
}

function kitsuTitle(
  record: Kitsu,
  medium: KitsuKind,
  includes?: KitsuList<Kitsu>["included"],
): Title | undefined {
  const a = record.attributes;
  const title = a?.titles?.en || a?.canonicalTitle;
  if (!title || !/^\d+$/.test(record.id)) return;
  const subtype = (a.subtype || a.mangaType || "").toLowerCase();
  if (medium === "manga" && subtype !== "manga" && subtype !== "manhwa") return;
  const id = "kitsu-" + medium + ":" + record.id;
  const alternativeTitles = Array.from(
    new Set([
      a.canonicalTitle,
      ...Object.values(a.titles || {}),
      ...(a.abbreviatedTitles || []),
    ]),
  ).filter((alias): alias is string => !!alias && alias !== title);
  const categories = new Set(
    (record.relationships?.categories?.data || []).map(
      (category) => category.id,
    ),
  );
  const genres = (includes || []).flatMap((item) =>
    item.type === "categories" &&
    categories.has(item.id) &&
    item.attributes?.title
      ? [item.attributes.title]
      : [],
  );
  return {
    id,
    catalogId: id,
    ...(medium === "anime" ? { kitsu: record.id } : { kitsuManga: record.id }),
    title,
    alternativeTitles,
    type:
      medium === "anime"
        ? subtype === "movie"
          ? "movie"
          : "anime"
        : subtype === "manhwa"
          ? "manhwa"
          : "manga",
    medium: medium === "anime" ? "anime" : "published",
    format: subtype || undefined,
    year: Number(a.startDate?.slice(0, 4)) || null,
    releaseDate: exactDate(a.startDate),
    publicationStatus: a.status,
    genres: medium === "anime" ? ["Animation", ...genres] : genres,
    cover: https(
      a.posterImage?.medium || a.posterImage?.small || a.posterImage?.large,
    ),
    posterCandidates: [
      a.posterImage?.large,
      a.posterImage?.original,
      a.posterImage?.small,
    ]
      .map(https)
      .filter((url): url is string => !!url),
    banner: https(a.coverImage?.large || a.coverImage?.original),
    synopsis: text(a.synopsis),
    score: Number(a.averageRating) / 10 || null,
    userCount: positiveInt(a.userCount),
    ratingsCount: positiveInt(
      Object.values(a.ratingFrequencies || {}).reduce<number>(
        (total, count) => total + (positiveInt(count) || 0),
        0,
      ),
    ),
    chapters: positiveInt(a.chapterCount),
    episodeCount: positiveInt(a.episodeCount),
    runtime: positiveInt(a.episodeLength),
    sourceUrl: "https://kitsu.app/" + medium + "/" + record.id,
  };
}

const KITSU_PAGE_SIZE = 20;
async function kitsuPage(
  kind: KitsuKind,
  offset: number,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<CatalogPage> {
  const payload = await kitsuRequest<KitsuList<Kitsu>>(
    kind,
    {
      "page[limit]": String(KITSU_PAGE_SIZE),
      "page[offset]": String(offset),
      ...params,
      include: "categories",
      "fields[categories]": "title",
    },
    signal,
  );
  if (!Array.isArray(payload.data))
    throw new Error("Invalid catalog response.");
  return {
    items: payload.data.flatMap((record) => {
      const title = kitsuTitle(record, kind, payload.included);
      return title ? [title] : [];
    }),
    next:
      payload.links?.next && payload.data.length
        ? offset + payload.data.length
        : undefined,
  };
}

function kitsuIdentity(
  title: Pick<Title, "id" | "catalogId" | "kitsu" | "kitsuManga">,
) {
  const match = /^kitsu-(anime|manga):(\d+)$/.exec(title.catalogId || title.id);
  if (match) return { kind: match[1] as KitsuKind, id: match[2] };
  if (title.kitsuManga && /^\d+$/.test(title.kitsuManga))
    return { kind: "manga" as const, id: title.kitsuManga };
  if (title.kitsu && /^\d+$/.test(title.kitsu))
    return { kind: "anime" as const, id: title.kitsu };
}

export type CatalogSource = "movies" | "television" | "anime" | "reading";
export interface CatalogPage {
  items: Title[];
  next?: number;
}

export const catalogSources: { key: CatalogSource; label: string }[] = [
  { key: "movies", label: "Popular films" },
  { key: "television", label: "Television" },
  { key: "anime", label: "Popular anime" },
  ...(readingCatalogEnabled
    ? [{ key: "reading" as const, label: "Popular reading" }]
    : []),
];

export async function catalogPage(
  source: CatalogSource,
  offset: number,
  signal?: AbortSignal,
  genre?: string,
): Promise<CatalogPage> {
  if (source === "movies") {
    const extras = [
      genre && "genre=" + encodeURIComponent(genre),
      offset > 0 && "skip=" + offset,
    ]
      .filter(Boolean)
      .join("&");
    const data = await json<{ metas?: Meta[] }>(
      CINEMA + "/catalog/movie/top" + (extras ? "/" + extras : "") + ".json",
      signal,
    );
    const metas = data.metas || [];
    return {
      items: metas
        .filter((meta) => /^tt\d+$/.test(meta.imdb_id || meta.id || ""))
        .map(movieTitle),
      next: metas.length ? offset + metas.length : undefined,
    };
  }
  if (source === "television") {
    try {
      const data = await json<TvShow[]>(TV + "/shows?page=" + offset, signal);
      return {
        items: data.map(tvTitle),
        next: data.length ? offset + 1 : undefined,
      };
    } catch (error) {
      // TVmaze returns 404 after the final show-index page.
      if (error instanceof CatalogHttpError && error.status === 404)
        return { items: [] };
      throw error;
    }
  }
  if (source === "reading" && !readingCatalogEnabled) return { items: [] };
  return kitsuPage(
    source === "anime" ? "anime" : "manga",
    offset,
    {
      sort: "-userCount",
      ...(source === "reading" && (genre === "manga" || genre === "manhwa")
        ? { "filter[subtype]": genre }
        : {}),
    },
    signal,
  );
}

export async function trendingAnime(signal?: AbortSignal): Promise<Title[]> {
  const { data } = await kitsuRequest<KitsuList<Kitsu>>(
    "trending/anime",
    { limit: "12" },
    signal,
  );
  return data.flatMap((record) => {
    const title = kitsuTitle(record, "anime");
    return title ? [title] : [];
  });
}

export async function upcomingAnime(signal?: AbortSignal): Promise<Title[]> {
  const { items } = await kitsuPage(
    "anime",
    0,
    { "filter[status]": "upcoming", sort: "startDate" },
    signal,
  );
  return items.filter(
    (title) => title.releaseDate && title.publicationStatus === "upcoming",
  );
}

export async function upcomingTelevision(
  signal?: AbortSignal,
): Promise<Title[]> {
  const local = new Date();
  const tomorrow = new Date(
    Date.UTC(local.getFullYear(), local.getMonth(), local.getDate() + 1),
  )
    .toISOString()
    .slice(0, 10);
  const entries = await json<
    {
      show: TvShow;
      season: number;
      number: number;
      airdate: string;
    }[]
  >(TV + "/schedule?country=US&date=" + tomorrow, signal);
  return entries
    .filter(
      (entry) =>
        entry.season === 1 &&
        entry.number === 1 &&
        exactDate(entry.airdate) === tomorrow,
    )
    .map((entry) => ({ ...tvTitle(entry.show), releaseDate: tomorrow }));
}

export interface CatalogResult {
  items: Title[];
  warnings: string[];
}
interface MovieSuggestion {
  id: string;
  l: string;
  qid?: string;
  q?: string;
  y?: number;
  rank?: number;
  s?: string;
  i?: { imageUrl?: string };
}
export async function searchMovieIndex(
  query: string,
  signal?: AbortSignal,
): Promise<Title[]> {
  const value = query.trim().replace(/\s+/g, " ");
  if (value.length < 2) return [];
  const initial = /^[a-z0-9]/i.exec(value)?.[0].toLowerCase() || "x";
  const data = await json<{ d?: MovieSuggestion[] }>(
    `https://v3.sg.media-imdb.com/suggestion/${initial}/${encodeURIComponent(value)}.json`,
    signal,
  );
  return (data.d || [])
    .filter(
      (item) =>
        /^tt\d+$/.test(item.id) &&
        typeof item.l === "string" &&
        (item.qid
          ? ["movie", "tvMovie", "short", "tvShort", "video"].includes(item.qid)
          : /^(feature|TV movie|short|video)$/i.test(item.q || "")),
    )
    .map((item) => ({
      id: `imdb:${item.id}`,
      catalogId: `imdb:${item.id}`,
      imdb: item.id,
      title: item.l,
      type: "movie",
      year: item.y || null,
      genres: [],
      cover: https(item.i?.imageUrl?.replace(/\._V1_\.jpg$/, "._V1_SX400.jpg")),
      posterCandidates: [https(item.i?.imageUrl)].filter(
        (url): url is string => !!url,
      ),
      popularityRank: item.rank,
      cast: item.s?.split(", ").filter(Boolean),
      sourceUrl: `https://www.imdb.com/title/${item.id}/`,
    }));
}

// The screen queries sources independently: a slow/outage source must not hide
// results already returned by another one. The assistant can still collect all.
interface TitleSearchSource {
  key: string;
  label: string;
  categories: MediaType[];
  search(query: string, signal?: AbortSignal): Promise<Title[]>;
}
const allSearchSources: TitleSearchSource[] = [
  {
    key: "movies",
    categories: ["movie"],
    label: "Movie catalog",
    search: async (query: string, signal?: AbortSignal) => {
      const data = await json<{ metas?: Meta[] }>(
        `${CINEMA}/catalog/movie/top/search=${encodeURIComponent(query.trim())}.json`,
        signal,
      );
      return (data.metas || []).slice(0, 24).map(movieTitle);
    },
  },
  {
    key: "movie-index",
    label: "Movie index",
    categories: ["movie"],
    search: searchMovieIndex,
  },
  {
    key: "television",
    categories: ["series", "anime"],
    label: "Television",
    search: async (query: string, signal?: AbortSignal) => {
      const data = await json<{ show: TvShow }[]>(
        `${TV}/search/shows?q=${encodeURIComponent(query.trim())}`,
        signal,
      );
      return data.slice(0, 20).map((row) => tvTitle(row.show));
    },
  },
  {
    key: "anime",
    label: "Anime catalog",
    categories: ["anime"],
    search: (query: string, signal?: AbortSignal) =>
      kitsuPage("anime", 0, { "filter[text]": query.trim() }, signal).then(
        (page) => page.items,
      ),
  },
  {
    key: "reading",
    label: "Reading catalog",
    categories: ["manga", "manhwa"],
    search: (query: string, signal?: AbortSignal) =>
      kitsuPage("manga", 0, { "filter[text]": query.trim() }, signal).then(
        (page) => page.items,
      ),
  },
];
export const titleSearchSources = allSearchSources.filter(
  (source) => source.key !== "reading" || readingCatalogEnabled,
);
async function collect(
  tasks: Promise<Title[]>[],
  labels: string[],
): Promise<CatalogResult> {
  const result = await Promise.allSettled(tasks);
  const items = result.flatMap((r) =>
    r.status === "fulfilled" ? r.value : [],
  );
  const warnings = result.flatMap((r, i) =>
    r.status === "rejected"
      ? [`${labels[i]} is unavailable. Other sources are still shown.`]
      : [],
  );
  if (result.every((r) => r.status === "rejected"))
    throw new Error(
      "The catalogs could not be reached. Check your connection and retry.",
    );
  return { items: searchCore.dedupe(items), warnings };
}
export async function discover(
  signal?: AbortSignal,
  categories: MediaType[] = ["movie", "series", "anime"],
): Promise<CatalogResult> {
  const sources = catalogSources.filter(({ key }) =>
    key === "movies"
      ? categories.includes("movie")
      : key === "television"
        ? categories.some(
            (category) => category === "series" || category === "anime",
          )
        : key === "anime"
          ? categories.includes("anime")
          : categories.some(
              (category) => category === "manga" || category === "manhwa",
            ),
  );
  if (!sources.length) return { items: [], warnings: [] };
  return collect(
    sources.map(({ key }) => {
      const readingScope = categories.filter(
        (category) => category === "manga" || category === "manhwa",
      );
      const subtype =
        key === "reading" && readingScope.length === 1
          ? readingScope[0]
          : undefined;
      return catalogPage(key, 0, signal, subtype).then(
        (result) => result.items,
      );
    }),
    sources.map(({ label }) => label),
  );
}

export async function searchTitles(
  query: string,
  signal?: AbortSignal,
  categories?: MediaType[],
): Promise<CatalogResult> {
  if (query.trim().length < 2) return { items: [], warnings: [] };
  const sources = categories
    ? titleSearchSources.filter(
        (source) =>
          source.categories.some((category) => categories.includes(category)) ||
          (categories.length === 1 &&
            categories[0] === "movie" &&
            source.key === "anime"),
      )
    : titleSearchSources;
  if (!sources.length) return { items: [], warnings: [] };
  const result = await collect(
    sources.map((source) => source.search(query, signal)),
    sources.map((source) => source.label),
  );
  return categories
    ? {
        ...result,
        items: result.items.filter((title) =>
          categories.some((category) => matchesCategory(title, category)),
        ),
      }
    : result;
}

// Recover only by an existing provider ID. Name-only poster matching can attach
// an unrelated remake/adaptation to a user's saved title.
export async function resolvePosters(
  title: Title,
  signal?: AbortSignal,
): Promise<string[]> {
  const id = imdbId(title);
  let urls: (string | undefined)[] = [];
  if (id) {
    const results = await Promise.allSettled([
      json<{ meta?: Meta }>(
        `${CINEMA}/meta/${title.type === "series" ? "series" : "movie"}/${id}.json`,
        signal,
      ).then((data) => [https(data.meta?.poster)]),
      searchMovieIndex(title.title, signal).then((matches) => {
        const exact = matches.find((item) => item.imdb === id);
        return exact ? [exact.cover, ...(exact.posterCandidates || [])] : [];
      }),
    ]);
    signal?.throwIfAborted();
    urls = results.flatMap((result) =>
      result.status === "fulfilled" ? result.value : [],
    );
  } else {
    const tvId =
      title.tvmaze || /^tvmaze:(\d+)$/.exec(title.catalogId || title.id)?.[1];
    const kitsu = kitsuIdentity(title);
    if (tvId) {
      const images = await json<
        {
          type: string;
          resolutions: { original?: { url: string }; medium?: { url: string } };
        }[]
      >(`${TV}/shows/${tvId}/images`, signal);
      urls = images
        .filter((item) => item.type === "poster")
        .flatMap((item) => [
          https(item.resolutions.medium?.url),
          https(item.resolutions.original?.url),
        ]);
    } else if (kitsu && (kitsu.kind === "anime" || readingCatalogEnabled)) {
      const data = await kitsuRequest<{ data: Kitsu }>(
        kitsu.kind + "/" + kitsu.id,
        {},
        signal,
      );
      const image = data.data.attributes.posterImage;
      urls.push(
        ...[image?.large, image?.medium, image?.original, image?.small].map(
          https,
        ),
      );
    }
  }
  return [...new Set(urls.filter((url): url is string => !!url))];
}
export async function searchPeople(
  query: string,
  signal?: AbortSignal,
): Promise<Person[]> {
  const q = encodeURIComponent(query);
  const [tv, wd] = await Promise.allSettled([
    json<
      { person: { id: number; name: string; image?: { medium?: string } } }[]
    >(`${TV}/search/people?q=${q}`, signal),
    json<{ search: { id: string; label: string; description?: string }[] }>(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${q}&language=en&format=json&origin=*`,
      signal,
    ),
  ]);
  if (tv.status === "rejected" && wd.status === "rejected")
    throw new Error("People search is unavailable.");
  const people: Person[] =
    tv.status === "fulfilled"
      ? tv.value.slice(0, 8).map(({ person: p }) => ({
          id: String(p.id),
          name: p.name,
          image: https(p.image?.medium),
          provider: "tvmaze",
        }))
      : [];
  if (wd.status === "fulfilled")
    for (const p of wd.value.search)
      if (
        /actor|actress|director|filmmaker|screenwriter/i.test(
          p.description || "",
        )
      ) {
        if (!people.some((x) => x.provider === "wikidata" && x.id === p.id))
          people.push({
            id: p.id,
            name: p.label,
            role: p.description,
            provider: "wikidata",
          });
      }
  return people.slice(0, 12);
}
export async function titleDetails(
  id: string,
  seed?: Title,
  signal?: AbortSignal,
): Promise<Title> {
  if (id.startsWith("tvmaze:")) {
    const num = id.slice(7);
    const [show, cast, crew, images] = await Promise.all([
      json<TvShow>(`${TV}/shows/${num}`, signal),
      json<
        { person: { id: number; name: string; image?: { medium?: string } } }[]
      >(`${TV}/shows/${num}/cast`, signal),
      json<{ type: string; person: { id: number; name: string } }[]>(
        `${TV}/shows/${num}/crew`,
        signal,
      ),
      json<{ type: string; resolutions: { original: { url: string } } }[]>(
        `${TV}/shows/${num}/images`,
        signal,
      ).catch(() => []),
    ]);
    const people: Person[] = [
      ...cast.slice(0, 20).map(({ person: p }) => ({
        id: String(p.id),
        name: p.name,
        image: https(p.image?.medium),
        provider: "tvmaze" as const,
      })),
      ...crew
        .filter((p) => /creator|director/i.test(p.type))
        .slice(0, 6)
        .map(({ person: p, type }) => ({
          id: String(p.id),
          name: p.name,
          role: type,
          provider: "tvmaze" as const,
        })),
    ];
    return {
      ...seed,
      ...tvTitle(show),
      people,
      cast: people.filter((p) => !p.role),
      creator: people
        .filter((p) => p.role)
        .map((p) => p.name)
        .join(", "),
      banner: https(
        images.find((i) => i.type === "background")?.resolutions.original.url,
      ),
    };
  }
  if (id.startsWith("imdb:")) {
    const d = await json<{ meta: Meta }>(
      `${CINEMA}/meta/movie/${id.slice(5)}.json`,
      signal,
    );
    return { ...seed, ...movieTitle(d.meta) };
  }
  const kitsu = kitsuIdentity({ ...seed, id });
  if (kitsu && (kitsu.kind === "anime" || readingCatalogEnabled)) {
    const payload = await kitsuRequest<{
      data: Kitsu;
      included?: KitsuList<Kitsu>["included"];
    }>(kitsu.kind + "/" + kitsu.id, { include: "categories" }, signal);
    const result = kitsuTitle(payload.data, kitsu.kind, payload.included);
    if (result)
      return {
        ...seed,
        ...result,
        type: seed?.status ? seed.type : result.type,
      };
  }
  if (seed) return seed;
  throw new Error(
    "This title is unavailable. Open it again from your library.",
  );
}
export async function episodes(
  title: Title,
  signal?: AbortSignal,
): Promise<Episode[]> {
  const tvId =
    title.tvmaze || /^tvmaze:(\d+)$/.exec(title.catalogId || "")?.[1];
  if (!tvId) {
    const kitsu = kitsuIdentity(title);
    if (kitsu?.kind !== "anime") return title.episodeCatalog || [];
    const data = new Map<number, Episode>();
    let offset = 0;
    for (let page = 0; page < 50; page++) {
      const payload = await kitsuRequest<
        KitsuList<{
          attributes: {
            number?: number;
            canonicalTitle?: string;
            titles?: { en?: string };
            airdate?: string;
            length?: number;
          };
        }>
      >(
        "anime/" + kitsu.id + "/episodes",
        {
          "page[limit]": String(KITSU_PAGE_SIZE),
          "page[offset]": String(offset),
        },
        signal,
      );
      for (const { attributes } of payload.data) {
        const number = positiveInt(attributes.number);
        if (!number) continue;
        data.set(number, {
          season: 1,
          number,
          name: attributes.titles?.en || attributes.canonicalTitle,
          airdate: exactDate(attributes.airdate),
          runtime: positiveInt(attributes.length),
        });
      }
      if (!payload.links?.next || !payload.data.length) break;
      offset += payload.data.length;
    }
    return [...data.values()].sort((a, b) => a.number - b.number);
  }
  const data = await json<(Episode & { number: number | null })[]>(
    `${TV}/shows/${tvId}/episodes`,
    signal,
  );
  return data.filter(
    (ep): ep is Episode =>
      Number.isInteger(ep.number) && Number(ep.number) > 0 && ep.season > 0,
  );
}
export async function personDetails(
  provider: string,
  id: string,
  signal?: AbortSignal,
): Promise<{ person: Person; bio: string; works: Title[] }> {
  const { getPersonProfile, getPersonCredits } = await import("./people");
  const profile = await getPersonProfile(
    { provider: provider as Person["provider"], id, name: "" },
    signal,
  );
  return {
    person: profile.person,
    bio: profile.bio,
    works: await getPersonCredits(profile, signal),
  };
}
