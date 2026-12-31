import test from "node:test";
import assert from "node:assert/strict";
import {
  searchTitles,
  searchMovieIndex,
  resolvePosters,
  catalogPage,
  matchesCategory,
  retryCatalog,
  upcomingTelevision,
  titleSearchSources,
} from "../src/services/catalog";
import { posterUrls, imageUrl } from "../src/core/artwork";
import { searchCore } from "../src/core/shared";
import type { Title } from "../src/core/types";

const movie: Title = {
  id: "imdb:tt15671028",
  imdb: "tt15671028",
  title: "No Hard Feelings",
  type: "movie",
  year: 2023,
  genres: [],
};
const suggestion = {
  id: "tt15671028",
  l: "No Hard Feelings",
  qid: "movie",
  y: 2023,
  rank: 1552,
  i: { imageUrl: "https://m.media-amazon.com/images/M/poster._V1_.jpg" },
};
function reply(data: unknown) {
  return Promise.resolve(new Response(JSON.stringify(data)));
}

test("movie index recovers No Hard Feelings and other films when the primary catalog is unavailable", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("media-imdb.com"))
      return reply({
        d: [
          suggestion,
          { ...suggestion, id: "tt0151804", l: "Office Space", y: 1999 },
        ],
      });
    if (url.includes("cinemeta")) throw new Error("catalog outage");
    return reply(url.includes("tvmaze") ? [] : { data: [] });
  });
  const result = await searchTitles("No Hard Feelings");
  assert.ok(
    result.items.some(
      (item) => item.imdb === movie.imdb && item.year === 2023 && item.cover,
    ),
  );
  assert.ok(result.items.some((item) => item.imdb === "tt0151804"));
  assert.ok(
    result.warnings.some((warning) => warning.includes("Movie catalog")),
  );
});

test("movie index uses actual media types, IDs, years and popularity; ignores people/episodes/games", async (t) => {
  let request = "";
  t.mock.method(globalThis, "fetch", async (url: string) => {
    request = url;
    return reply({
      d: [
        suggestion,
        { ...suggestion, id: "nm123", qid: "name" },
        { ...suggestion, id: "tt2", qid: "tvEpisode" },
        { ...suggestion, id: "tt3", qid: "videoGame" },
        { ...suggestion, id: "tt4", qid: "tvMovie" },
      ],
    });
  });
  const result = await searchMovieIndex("  No   Hard Feelings  ");
  assert.equal(result.length, 2);
  assert.ok(request.endsWith("/n/No%20Hard%20Feelings.json"));
  assert.equal(result[0].popularityRank, 1552);
  assert.equal(
    result[0].cover,
    "https://m.media-amazon.com/images/M/poster._V1_SX400.jpg",
  );
});

test("catalog and index results deduplicate by identity without merging different release years", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("media-imdb.com"))
      return reply({
        d: [suggestion, { ...suggestion, id: "tt8892064", y: 2020 }],
      });
    if (url.includes("cinemeta"))
      return reply({
        metas: [
          {
            id: suggestion.id,
            name: suggestion.l,
            type: "movie",
            year: "2023",
          },
        ],
      });
    return reply(url.includes("tvmaze") ? [] : { data: [] });
  });
  const result = await searchTitles(movie.title);
  assert.equal(result.items.length, 2);
  assert.ok(result.items.every((item) => item.cover));
  assert.equal(result.items.filter((item) => item.year === 2023).length, 1);
  assert.equal(
    [...result.items].sort((a, b) => searchCore.compare(a, b, movie.title))[0]
      .year,
    2023,
  );
});

test("a fast movie source resolves while an unrelated catalog is still pending", async (t) => {
  let finishAnime!: (response: Response) => void;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("kitsu"))
      return new Promise<Response>((resolve) => {
        finishAnime = resolve;
      });
    if (url.includes("media-imdb.com")) return reply({ d: [suggestion] });
    return reply({ metas: [] });
  });
  const anime = titleSearchSources[3].search(movie.title);
  const films = await titleSearchSources[1].search(movie.title);
  assert.equal(films[0].imdb, movie.imdb);
  finishAnime(new Response('{"data":[]}'));
  await anime;
});

test("poster recovery accepts only the same IMDb ID, preserving remakes and namesakes", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("cinemeta")) throw new Error("outage");
    return reply({
      d: [
        {
          ...suggestion,
          id: "tt8892064",
          y: 2020,
          i: { imageUrl: "https://images.example/wrong-film.jpg" },
        },
        suggestion,
      ],
    });
  });
  const urls = await resolvePosters(movie);
  assert.ok(urls.some((url) => url.includes("poster._V1_SX400")));
  assert.ok(!urls.some((url) => url.includes("wrong-film")));
});

test("poster recovery retrieves alternate television posters, excluding backgrounds", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    reply([
      {
        type: "background",
        resolutions: { original: { url: "https://images.example/banner.jpg" } },
      },
      {
        type: "poster",
        resolutions: {
          medium: { url: "http://images.example/medium.jpg" },
          original: { url: "https://images.example/original.jpg" },
        },
      },
    ]),
  );
  assert.deepEqual(
    await resolvePosters({
      ...movie,
      id: "tvmaze:42",
      imdb: undefined,
      tvmaze: 42,
      type: "series",
    }),
    [
      "https://images.example/medium.jpg",
      "https://images.example/original.jpg",
    ],
  );
});

test("poster candidates are unique, HTTPS and identity based; do not use banners as posters", () => {
  const urls = posterUrls(
    {
      ...movie,
      cover: "http://images.example/a.jpg",
      posterCandidates: [
        "https://images.example/a.jpg",
        "N/A",
        "javascript:bad",
      ],
      banner: "https://images.example/banner.jpg",
    },
    ["https://images.example/b.jpg"],
  );
  assert.deepEqual(urls, [
    "https://images.example/a.jpg",
    "https://images.example/b.jpg",
    "https://images.metahub.space/poster/medium/tt15671028/img",
  ]);
  assert.equal(imageUrl("N/A"), undefined);
  assert.equal(imageUrl(""), undefined);
  assert.equal(
    imageUrl(" https://images.example/a.jpg "),
    "https://images.example/a.jpg",
  );
});

test("Cinemeta uses provider offsets while TVmaze advances the index page", async (t) => {
  const requested: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    requested.push(url);
    if (url.includes("tvmaze"))
      return reply([{ id: 31, name: "A show", premiered: "2026-02-03" }]);
    return reply({ metas: [{ id: "tt1920", name: "A film", type: "movie" }] });
  });
  assert.equal((await catalogPage("movies", 0)).next, 1);
  assert.equal((await catalogPage("movies", 1, undefined, "Sci-Fi")).next, 2);
  const television = await catalogPage("television", 7);
  assert.equal(television.next, 8);
  assert.equal(television.items[0].releaseDate, "2026-02-03");
  assert.ok(requested[1].endsWith("/top/genre=Sci-Fi&skip=1.json"));
  assert.ok(requested[2].endsWith("/shows?page=7"));
});

test("Kitsu keeps both film format and anime category, preserves aliases, and follows continuation", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("page[offset]"), "0");
    assert.ok(parsed.pathname.endsWith("/anime"));
    assert.equal(new Headers(init.headers).get("Accept"), "application/vnd.api+json");
    return reply({
      data: [
        {
          id: "91",
          attributes: {
            canonicalTitle: "Animated Story",
            titles: { en: "An Animated Story", ja_jp: "アニメの物語" },
            subtype: "movie",
            startDate: "2026-02-30",
          },
        },
      ],
      links: { next: "https://kitsu.io/api/edge/anime?page%5Boffset%5D=1" },
    });
  });
  const result = await catalogPage("anime", 0);
  const title = result.items[0];
  assert.equal(result.next, 1);
  assert.equal(title.catalogId, "kitsu-anime:91");
  assert.equal(title.type, "movie");
  assert.equal(title.releaseDate, undefined);
  assert.ok(matchesCategory(title, "movie"));
  assert.ok(matchesCategory(title, "anime"));
  assert.ok(title.alternativeTitles?.includes("アニメの物語"));
});

test("a throttled source observes Retry-After without redialing its host", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response(null, { status: 429, headers: { "Retry-After": "120" } });
  });
  for (let attempt = 0; attempt < 2; attempt++)
    await assert.rejects(catalogPage("anime", 0), (error) => {
      assert.equal(retryCatalog(0, error), false);
      return true;
    });
  assert.equal(calls, 1);
});

test("Upcoming confirms the US schedule date and includes only season-one premieres", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const parsed = new URL(url);
    assert.equal(parsed.pathname, "/schedule");
    assert.equal(parsed.searchParams.get("country"), "US");
    const airdate = parsed.searchParams.get("date");
    const show = { id: 112, name: "Tomorrow's premiere" };
    return reply([
      { show, airdate, season: 1, number: 1 },
      { show, airdate, season: 2, number: 1 },
      { show, airdate: "2026-02-30", season: 1, number: 1 },
    ]);
  });
  const result = await upcomingTelevision();
  assert.equal(result.length, 1);
  assert.ok(result[0].releaseDate);
});
