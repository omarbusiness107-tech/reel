import assert from "node:assert/strict";
import { test } from "node:test";
import type { Title } from "../src/core/types";
import {
  appendDiscoverPages,
  emptyFeed,
  findGenre,
  takeUnique,
  upcomingCatalogTitles,
} from "../src/services/discovery";

const title = (patch: Partial<Title> = {}): Title => ({
  id: "imdb:tt1111111",
  title: "Example title",
  type: "movie",
  year: 2025,
  genres: ["Drama"],
  ...patch,
});

test("a reserved featured work stays deduplicated across source pages", () => {
  const hero = title({ imdb: "tt1111111" });
  const duplicate = title({ id: "catalog:second", imdb: "tt1111111" });
  const later = title({ id: "imdb:tt2222222", title: "Another title" });
  const adaptation = title({ id: "kitsu-manga:88", type: "manga" });
  const used = [hero];
  assert.deepEqual(takeUnique([duplicate, later, adaptation], used, 4), [
    later,
    adaptation,
  ]);
  assert.deepEqual(takeUnique([hero, later], used, 2), []);
  assert.deepEqual(used, [hero, later, adaptation]);
});

test("genre choices ignore capitalization and upcoming requires valid dates", () => {
  const invalid = title({ releaseDate: "2027-02-31" });
  const missing = title({ genres: ["drama", "Action"] });
  const past = title({ releaseDate: "2026-12-04" });
  const future = title({ releaseDate: "2026-12-08" });
  const nearer = title({ releaseDate: "2026-12-06" });
  assert.equal(findGenre([invalid, missing, future]), "Drama");
  assert.deepEqual(
    upcomingCatalogTitles(
      [future, invalid, missing, past, nearer],
      "2026-12-05",
    ),
    [nearer, future],
  );
});

test("later source pages append new works without changing featured or earlier collections", () => {
  const tuning = {
    saved: [],
    today: "2026-12-05",
    useRatings: false,
    useHistory: false,
  };
  const first = [
    title({ id: "imdb:tt45", title: "First feature" }),
    title({ id: "imdb:tt44", title: "First shelf" }),
  ];
  const firstPage = { id: "movies:0", source: "movies" as const, items: first };
  const before = appendDiscoverPages(emptyFeed(), [firstPage], tuning);
  const secondPage = {
    id: "movies:100",
    source: "movies" as const,
    items: [first[0], title({ id: "imdb:tt91", title: "New work" })],
  };
  const after = appendDiscoverPages(before, [firstPage, secondPage], tuning);
  assert.equal(after.featured, before.featured);
  assert.equal(after.collections[0], before.collections[0]);
  assert.deepEqual(
    after.collections[1].titles.map((item) => item.title),
    ["New work"],
  );
  assert.equal(
    appendDiscoverPages(after, [firstPage, secondPage], tuning),
    after,
  );
});

test("history arriving after public pages adds recommendations without replacing existing sections", () => {
  const saved = [
    title({ id: "imdb:tt920", title: "Watched drama", status: "done" }),
  ];
  const list = Array.from({ length: 42 }, (_, index) =>
    title({
      id: "imdb:tt" + (index + 700),
      title: "Drama " + index,
    }),
  );
  const page = { id: "movies:0", source: "movies" as const, items: list };
  const tuning = { today: "2026-12-05", useRatings: false, useHistory: true };
  const first = appendDiscoverPages(emptyFeed(), [page], {
    ...tuning,
    saved: [],
  });
  const rehydrated = appendDiscoverPages(first, [page], { ...tuning, saved });
  assert.equal(rehydrated.featured, first.featured);
  assert.equal(rehydrated.collections[0], first.collections[0]);
  assert.ok(
    rehydrated.collections.some((collection) => collection.id === "personal"),
  );
});
