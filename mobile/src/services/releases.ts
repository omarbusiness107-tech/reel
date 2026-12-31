import { useQuery } from "@tanstack/react-query";
import { localDay, validDay } from "../core/dates";
import type { Episode, Title } from "../core/types";
import { episodes } from "./catalog";

export interface DatedRelease {
  id: string;
  day: string;
  title: Title;
  episode?: Episode;
}

function episodeDay(episode: Episode) {
  if (episode.airstamp && Number.isFinite(Date.parse(episode.airstamp)))
    return localDay(episode.airstamp);
  return episode.airdate && validDay(episode.airdate) ? episode.airdate : null;
}

export function releaseSubtitle(release: DatedRelease) {
  const ep = release.episode;
  if (!ep) return release.title.type === "movie" ? "Film release" : "Premiere";
  return [ep.name, `S${ep.season} E${ep.number}`, "Episode release"]
    .filter(Boolean)
    .join(" · ");
}

export function useDatedReleases(
  titles: Title[],
  enabled: boolean,
  accountId?: string,
) {
  return useQuery({
    queryKey: [
      "dated-guides",
      accountId,
      titles.map((t) => [t.id, t.catalogId, t.tvmaze, t.kitsu, t.releaseDate]),
    ],
    enabled,
    staleTime: 60 * 60 * 1000,
    queryFn: async ({ signal }) => {
      let index = 0;
      const result: DatedRelease[] = [];
      let failed = 0;
      let undated = 0;
      await Promise.all(
        Array.from({ length: Math.min(3, titles.length) }, async () => {
          while (index < titles.length) {
            if (signal.aborted) return;
            const title = titles[index++];
            const day = title.releaseDate;
            const hasPremiere = !!day && validDay(day);
            if (hasPremiere)
              result.push({ id: `${title.id}:release`, title, day });
            if (title.type !== "series" && title.type !== "anime") continue;
            try {
              const guide = await episodes(title, signal);
              let dated = false;
              for (const episode of guide) {
                const date = episodeDay(episode);
                if (!date) continue;
                dated = true;
                result.push({
                  id: `${title.id}:episode:${episode.season}:${episode.number}`,
                  day: date,
                  title,
                  episode,
                });
              }
              if (!dated && !hasPremiere) undated++;
              if (
                hasPremiere &&
                guide.some((ep) => ep.number === 1 && episodeDay(ep) === day)
              ) {
                const duplicate = result.findIndex(
                  (release) => release.id === `${title.id}:release`,
                );
                if (duplicate >= 0) result.splice(duplicate, 1);
              }
            } catch {
              if (!signal.aborted) failed++;
            }
          }
        }),
      );
      result.sort(
        (a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id),
      );
      return { result, failed, undated };
    },
  });
}
