import assert from "node:assert/strict";
import { test } from "node:test";
import { activityLabel, readingTotals } from "../src/core/activity-display";
import type { WatchEvent } from "../src/core/types";

const base = {
  id: "event",
  titleId: "title",
  season: null,
  episode: null,
  watchedAt: "2026-11-01T12:00:00Z",
  runtimeMinutes: null,
};

test("reading labels show actual units and preserve unknown ranges", () => {
  assert.equal(
    activityLabel({
      ...base,
      mediaType: "manhwa",
      eventType: "chapter_read",
      chapter: 18,
      readingStart: 14,
    }),
    "Read chapters 14–18",
  );
  assert.equal(
    activityLabel({
      ...base,
      mediaType: "book",
      eventType: "pages_read",
      page: 6,
      readingStart: 6,
    }),
    "Read page 6",
  );
  assert.equal(
    activityLabel({
      ...base,
      mediaType: "manga",
      eventType: "chapter_read",
      chapter: 2,
      readingStart: 3,
    }),
    "Reading progress",
  );
  assert.equal(
    activityLabel({
      ...base,
      mediaType: "series",
      eventType: "rewatch",
      season: 2,
      episode: 4,
    }),
    "S2 E4 · Rewatched",
  );
});

test("reading totals count chapters, pages, and reading sessions separately", () => {
  const events: WatchEvent[] = [
    {
      ...base,
      mediaType: "manga",
      eventType: "chapter_read",
      chapter: 8,
      readingStart: 3,
    },
    {
      ...base,
      mediaType: "book",
      eventType: "pages_read",
      page: 42,
      readingStart: 40,
    },
    {
      ...base,
      mediaType: "manhwa",
      eventType: "chapter_read",
      chapter: 2,
      readingStart: 5,
    },
    { ...base, mediaType: "movie", eventType: "movie_watched" },
  ];
  assert.deepEqual(readingTotals(events), {
    chapters: 6,
    pages: 3,
    sessions: 3,
  });
});

test("movies never show season or episode labels", () => {
  const base: WatchEvent = {
    id: "movie",
    titleId: "saved-film",
    watchedAt: "2026-12-05T12:00:00Z",
    mediaType: "movie",
    eventType: "movie_watched",
    season: 2,
    episode: 3,
    runtimeMinutes: null,
  };
  assert.equal(activityLabel(base), "Watched");
  assert.equal(
    activityLabel({
      ...base,
      mediaType: "series",
      season: null,
      episode: null,
    }),
    "Watched",
  );
});
