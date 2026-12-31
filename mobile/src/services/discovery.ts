import type { Title } from "../core/types";
import { validDay } from "../core/dates";
import { recommendations as R, searchCore } from "../core/shared";

export function takeUnique(
  titles: readonly Title[],
  used: Title[],
  count: number,
) {
  const result: Title[] = [];
  if (count <= 0) return result;
  for (const title of titles) {
    if (
      used.some(
        (existing) =>
          existing.id === title.id || searchCore.sameWork(existing, title),
      )
    )
      continue;
    used.push(title);
    result.push(title);
    if (result.length >= count) break;
  }
  return result;
}

export function findGenre(titles: readonly Title[]) {
  const counts = new Map<string, { genre: string; count: number }>();
  for (const title of titles) {
    for (const genre of title.genres) {
      const key = genre.trim().toLowerCase();
      if (!key) continue;
      const value = counts.get(key);
      counts.set(key, { genre, count: (value?.count ?? 0) + 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count)[0]?.genre;
}

export function upcomingCatalogTitles(titles: readonly Title[], today: string) {
  return titles
    .filter(
      (title) =>
        title.releaseDate &&
        validDay(title.releaseDate) &&
        title.releaseDate >= today,
    )
    .sort((a, b) => a.releaseDate!.localeCompare(b.releaseDate!));
}

export const SOURCE_LABELS = {
  movies: "Popular movies",
  television: "Television",
  anime: "Popular anime",
  manga: "Popular manga",
  manhwa: "Popular manhwa",
} as const;
export type Source = keyof typeof SOURCE_LABELS;
type Collection = {
  id: string;
  label: string;
  mode: "shelf" | "dates";
  titles: Title[];
};
type Feed = {
  seenPages: string[];
  featured?: Title;
  collections: Collection[];
  used: Title[];
};

export type DiscoverBatch = {
  id: string;
  source: Source | "upcoming" | "trends";
  items: Title[];
};

export function emptyFeed(): Feed {
  return { seenPages: [], collections: [], used: [] };
}

export function appendDiscoverPages(
  current: Feed,
  incoming: DiscoverBatch[],
  {
    saved,
    today,
    useRatings,
    useHistory,
  }: {
    saved: Title[];
    today: string;
    useRatings: boolean;
    useHistory: boolean;
  },
): Feed {
  const batches = incoming.filter(
    (batch) => !current.seenPages.includes(batch.id),
  );
  const mayPersonalize =
    (useRatings || useHistory) &&
    saved.length > 0 &&
    !current.collections.some((collection) => collection.id === "personal");
  if (!batches.length && !mayPersonalize) return current;
  const used = [...current.used];
  const collections = [...current.collections];
  const batchTitles = batches.flatMap((batch) => batch.items);
  const availableNow = batchTitles.filter(
    (title) => !title.releaseDate || title.releaseDate <= today,
  );
  const featured =
    current.featured ??
    takeUnique(
      [...availableNow].sort((a, b) => Number(!!b.banner) - Number(!!a.banner)),
      used,
      1,
    )[0];

  const rated = saved.filter((title) => (title.rating ?? 0) >= 8);
  const watched = saved.filter(
    (title) => title.status === "done" || title.status === "going",
  );
  const signals =
    useRatings && rated.length >= 3 ? rated : useHistory ? watched : [];
  const affinity = findGenre(signals);
  if (
    affinity &&
    !collections.some((collection) => collection.id === "personal")
  ) {
    const basedOn = R.session("mix", "any");
    basedOn.useRatings = useRatings;
    const eligible = incoming
      .flatMap((batch) => batch.items)
      .filter(
        (title) =>
          (!title.releaseDate || title.releaseDate <= today) &&
          title.genres.some(
            (genre) => genre.toLowerCase() === affinity.toLowerCase(),
          ),
      );
    const candidates = R.rank(
      eligible.map((title) => R.candidate({ ...title })),
      basedOn,
      signals,
    );
    const picks = takeUnique(candidates, [...used, ...saved], 6);
    if (picks.length) {
      used.push(...picks);
      collections.push({
        id: "personal",
        label: "More " + affinity.toLowerCase(),
        titles: picks,
        mode: "shelf",
      });
    }
  }

  const upcomingIndex = collections.findIndex(
    (collection) => collection.id === "upcoming",
  );
  const previousDates = collections[upcomingIndex]?.titles ?? [];
  const dated = takeUnique(
    upcomingCatalogTitles(batchTitles, today),
    used,
    3 - previousDates.length,
  );
  if (dated.length) {
    const collection: Collection = {
      id: "upcoming",
      label: "Coming soon",
      titles: upcomingCatalogTitles([...previousDates, ...dated], today),
      mode: "dates",
    };
    if (upcomingIndex < 0) collections.push(collection);
    else collections[upcomingIndex] = collection;
  }

  const coveredSources = new Set(
    current.seenPages.map((id) => id.split(":")[0]),
  );
  for (const batch of batches) {
    if (batch.source === "upcoming") continue;
    if (batch.source === "trends") {
      const trending = takeUnique(batch.items, used, 8);
      if (trending.length)
        collections.push({
          id: batch.id,
          label: "Trending anime",
          titles: trending,
          mode: "shelf",
        });
      continue;
    }
    const available = batch.items.filter(
      (title) => !title.releaseDate || title.releaseDate <= today,
    );
    if (
      batch.source === "anime" ||
      batch.source === "manga" ||
      batch.source === "manhwa"
    ) {
      const ratedKey = "high-rating:" + batch.source;
      if (!collections.some((collection) => collection.id === ratedKey)) {
        const rated = available
          .filter(
            (title) =>
              (title.ratingsCount ?? 0) >= 250 && (title.score ?? 0) >= 8,
          )
          .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
        const picks = takeUnique(rated, [...used], 5);
        if (picks.length >= 3) {
          used.push(...picks);
          collections.push({
            id: ratedKey,
            label: "Highly rated " + batch.source,
            titles: picks,
            mode: "shelf",
          });
        }
      }
      const gemsKey = "less-known:" + batch.source;
      if (!collections.some((collection) => collection.id === gemsKey)) {
        const lessKnown = available.filter(
          (title) =>
            (title.ratingsCount ?? 0) >= 50 &&
            (title.score ?? 0) >= 7.8 &&
            (title.userCount ?? Infinity) <= 5000,
        );
        const picks = takeUnique(lessKnown, [...used], 5);
        if (picks.length >= 3) {
          used.push(...picks);
          collections.push({
            id: gemsKey,
            label: "Hidden gems in " + batch.source,
            titles: picks,
            mode: "shelf",
          });
        }
      }
    }
    const genre = findGenre(available);
    const showGenre =
      genre && !collections.some((collection) => collection.label === genre);
    const matches = showGenre
      ? available.filter((title) =>
          title.genres.some(
            (item) => item.toLowerCase() === genre.toLowerCase(),
          ),
        )
      : [];
    const initial = !coveredSources.has(batch.source);
    coveredSources.add(batch.source);
    const grouped = initial
      ? takeUnique(available, used, 10)
      : matches.length >= 3
        ? takeUnique(matches, used, 6)
        : [];
    if (grouped.length)
      collections.push({
        id: batch.id + ":rail",
        label: initial ? SOURCE_LABELS[batch.source] : genre!,
        titles: grouped,
        mode: "shelf",
      });
    const remaining = takeUnique(available, used, 24);
    if (remaining.length) {
      const subject = SOURCE_LABELS[batch.source]
        .replace(/^Popular /, "")
        .toLowerCase();
      collections.push({
        id: batch.id + ":browse",
        label: (initial ? "Explore " : "More ") + subject,
        titles: remaining,
        mode: "shelf",
      });
    }
  }
  if (!batches.length && collections.length === current.collections.length)
    return current;
  return {
    featured,
    used,
    collections,
    seenPages: [...current.seenPages, ...batches.map((batch) => batch.id)],
  };
}
