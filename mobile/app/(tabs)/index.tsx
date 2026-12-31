import React, { useMemo, useRef, useState } from "react";
import { FlatList, ScrollView, View } from "react-native";
import {
  type InfiniteData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { router } from "expo-router";
import { Image } from "expo-image";
import type { Title } from "../../src/core/types";
import { posterUrls } from "../../src/core/artwork";
import { localDay } from "../../src/core/dates";
import {
  type CatalogPage,
  catalogPage,
  matchesCategory,
  readingCatalogEnabled,
  retryCatalog,
  trendingAnime,
  upcomingAnime,
  upcomingTelevision,
} from "../../src/services/catalog";
import {
  SOURCE_LABELS,
  appendDiscoverPages,
  emptyFeed,
  type Source,
} from "../../src/services/discovery";
import { useLibrary } from "../../src/services/hooks";
import { useApp } from "../../src/providers/AppProvider";
import { useTheme } from "../../src/theme";
import {
  Page,
  Copy,
  Section,
  Button,
  Loading,
  usePageLayout,
} from "../../src/components/ui";
import { Shelf } from "../../src/components/TitleCard";
import { Spotlight, SpotlightSkeleton } from "../../src/components/Spotlight";
import { ContinueShelf } from "../../src/components/ContinueShelf";

function SourceRetry({
  label,
  error,
  retry,
}: {
  label: string;
  error: unknown;
  retry: () => void;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 8,
        paddingTop: 8,
        borderTopWidth: 1,
        borderColor: c.line,
      }}
    >
      <View accessibilityRole="alert" style={{ flex: 1, minWidth: 120 }}>
        <Copy kind="small" style={{ fontWeight: "700" }}>
          {label}
        </Copy>
        <Copy kind="small" style={{ color: c.secondary }}>
          {error instanceof Error
            ? error.message
            : "This source did not respond."}
        </Copy>
      </View>
      <Button
        label={"Retry " + label.toLowerCase()}
        variant="quiet"
        onPress={retry}
      />
    </View>
  );
}
const EMPTY_TITLES: Title[] = [];

function fetchSourcePage(source: Source, offset: number, signal: AbortSignal) {
  return source === "manga" || source === "manhwa"
    ? catalogPage("reading", offset, signal, source)
    : catalogPage(source, offset, signal);
}

function useSource(source: Source, enabled: boolean) {
  const query = useInfiniteQuery({
    queryKey: ["discover-source", source],
    enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      fetchSourcePage(source, pageParam, signal),
    staleTime: 30 * 60 * 1000,
    getNextPageParam: (page, pages, previous, offsets) => {
      if (
        page.next === undefined ||
        page.next === previous ||
        offsets.includes(page.next)
      )
        return;
      const key = page.items.map((title) => title.id).join("|");
      if (
        key &&
        pages
          .slice(0, -1)
          .some(
            (oldPage) =>
              oldPage.items.map((title) => title.id).join("|") === key,
          )
      )
        return;
      return page.next;
    },
    retry: retryCatalog,
    refetchOnMount: false,
  });
  return { ...query, source, enabled };
}

export default function Discover() {
  const { preferences, session } = useApp();
  // Reset section order when eligibility or the account changes.
  const scope = [
    session?.user.id,
    preferences.contentCategories.join(","),
    preferences.useRatings,
    preferences.useHistory,
  ].join("|");
  return <DiscoverFeed key={scope} />;
}

function DiscoverFeed() {
  const c = useTheme();
  const { content, gutter, fontScale } = usePageLayout();
  const { preferences, session } = useApp();
  const client = useQueryClient();
  const library = useLibrary();
  const saved = library.data ?? EMPTY_TITLES;
  const selected = preferences.contentCategories;
  const movies = useSource("movies", selected.includes("movie"));
  const tv = useSource(
    "television",
    selected.includes("series") || selected.includes("anime"),
  );
  const anime = useSource("anime", selected.includes("anime"));
  const manga = useSource(
    "manga",
    readingCatalogEnabled && selected.includes("manga"),
  );
  const manhwa = useSource(
    "manhwa",
    readingCatalogEnabled && selected.includes("manhwa"),
  );
  const active = [movies, tv, anime, manga, manhwa].filter(
    (source) => source.enabled,
  );
  const tvPremieres = useQuery({
    queryKey: ["discover-upcoming", "US"],
    enabled: tv.enabled,
    queryFn: ({ signal }) => upcomingTelevision(signal),
    staleTime: 10 * 60 * 1000,
    retry: retryCatalog,
  });
  const animePremieres = useQuery({
    queryKey: ["discover-upcoming", "anime"],
    enabled: anime.enabled,
    queryFn: ({ signal }) => upcomingAnime(signal),
    staleTime: 30 * 60 * 1000,
    retry: retryCatalog,
  });
  const trends = useQuery({
    queryKey: ["discover-trending", "anime"],
    enabled: anime.enabled,
    queryFn: ({ signal }) => trendingAnime(signal),
    staleTime: 30 * 60 * 1000,
    retry: retryCatalog,
  });
  const { data: moviesData } = movies;
  const { data: tvData } = tv;
  const { data: animeData } = anime;
  const { data: mangaData } = manga;
  const { data: manhwaData } = manhwa;
  const incoming = useMemo(() => {
    const batches = [
      ["movies", movies.enabled ? moviesData : undefined],
      ["television", tv.enabled ? tvData : undefined],
      ["anime", anime.enabled ? animeData : undefined],
      ["manga", manga.enabled ? mangaData : undefined],
      ["manhwa", manhwa.enabled ? manhwaData : undefined],
    ] as const;
    const pages = batches.flatMap(([source, data]) =>
      (data?.pages ?? []).map((page, index) => ({
        id: source + ":" + data?.pageParams[index],
        source,
        items: page.items.filter((title) =>
          selected.some((type) => matchesCategory(title, type)),
        ),
      })),
    );
    const upcoming = [
      ...(tv.enabled ? (tvPremieres.data ?? []) : []),
      ...(anime.enabled ? (animePremieres.data ?? []) : []),
    ].filter((title) => selected.some((type) => matchesCategory(title, type)));
    return [
      ...pages,
      ...(upcoming.length
        ? [
            {
              id:
                "special:upcoming:" +
                upcoming.map((title) => title.id).join(","),
              source: "upcoming" as const,
              items: upcoming,
            },
          ]
        : []),
      ...(anime.enabled && trends.data?.length
        ? [
            {
              id: "special:trends",
              source: "trends" as const,
              items: trends.data,
            },
          ]
        : []),
    ];
  }, [
    tvPremieres.data,
    animePremieres.data,
    trends.data,
    movies.enabled,
    tv.enabled,
    anime.enabled,
    manga.enabled,
    manhwa.enabled,
    moviesData,
    tvData,
    animeData,
    mangaData,
    manhwaData,
    selected,
  ]);
  const [feed, setFeed] = useState(emptyFeed);
  const [refreshing, setRefreshing] = useState(false);
  const [observed, setObserved] = useState<{
    incoming: typeof incoming;
    signals: Title[];
  }>();
  const [refreshFailures, setRefreshFailures] = useState<
    Partial<Record<Source, unknown>>
  >({});
  const signals =
    preferences.useRatings || preferences.useHistory ? saved : EMPTY_TITLES;
  const autoPage = useRef(false);
  const shelfOffsets = useRef(new Map<string, number>());
  if (incoming !== observed?.incoming || signals !== observed.signals) {
    setObserved({ incoming, signals });
    setFeed((current) =>
      appendDiscoverPages(current, incoming, {
        saved: signals,
        today: localDay(new Date()),
        useRatings: preferences.useRatings,
        useHistory: preferences.useHistory,
      }),
    );
  }

  const next = active.filter((source) => source.hasNextPage && !source.isError);
  const busy = active.some((source) => source.isFetchingNextPage);
  const pending = active.some(
    (source) => source.isPending && source.isFetching,
  );
  function loadMore() {
    if (busy || refreshing) return;
    void Promise.all(
      next.map((source) => source.fetchNextPage({ cancelRefetch: false })),
    ).then((results) => {
      const images = results
        .flatMap((result) => result.data?.pages.at(-1)?.items.slice(0, 2) ?? [])
        .filter((title) =>
          selected.some((type) => matchesCategory(title, type)),
        )
        .flatMap((title) => posterUrls(title).slice(0, 1))
        .slice(0, 4);
      if (images.length) void Image.prefetch(images, "disk").catch(() => {});
    });
  }
  async function refreshSource(source: Source) {
    const result = await client.fetchQuery({
      queryKey: ["discover-refresh", source],
      queryFn: ({ signal }) => fetchSourcePage(source, 0, signal),
      retry: retryCatalog,
      gcTime: 0,
    });
    client.setQueryData<InfiniteData<CatalogPage, number>>(
      ["discover-source", source],
      { pages: [result], pageParams: [0] },
    );
  }

  async function retryRefresh(source: Source) {
    try {
      await refreshSource(source);
      setRefreshFailures((current) => ({ ...current, [source]: undefined }));
      setFeed(emptyFeed());
      setObserved(undefined);
    } catch (error) {
      setRefreshFailures((current) => ({ ...current, [source]: error }));
    }
  }

  async function refresh() {
    if (refreshing) return;
    setRefreshing(true);
    autoPage.current = false;
    try {
      await Promise.all(
        active.map((source) =>
          client.cancelQueries({
            queryKey: ["discover-source", source.source],
          }),
        ),
      );
      const results = await Promise.allSettled(
        active.map((source) => refreshSource(source.source)),
      );
      const failed: Partial<Record<Source, unknown>> = {};
      results.forEach((result, index) => {
        if (result.status === "rejected")
          failed[active[index].source] = result.reason;
      });
      setRefreshFailures(failed);
      if (tv.enabled) void tvPremieres.refetch();
      if (anime.enabled) {
        void animePremieres.refetch();
        void trends.refetch();
      }
      if (results.some((result) => result.status === "fulfilled")) {
        shelfOffsets.current.clear();
        setFeed(emptyFeed());
        setObserved(undefined);
      }
      if (session) void library.refetch();
    } finally {
      setRefreshing(false);
    }
  }

  const slots =
    fontScale >= 1.5
      ? 1.8
      : content >= 800
        ? 5.25
        : content >= 560
          ? 4.25
          : 2.55;
  const cardWidth = Math.floor((content - 12 * Math.floor(slots)) / slots);
  return (
    <Page scroll={false}>
      <FlatList
        data={feed.collections}
        keyExtractor={(collection) => collection.id}
        initialNumToRender={3}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: gutter,
          paddingTop: 0,
          paddingBottom: 36,
          width: "100%",
          maxWidth: 1200,
          alignSelf: "center",
        }}
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        onScrollBeginDrag={() => {
          autoPage.current = true;
        }}
        onEndReachedThreshold={0.45}
        onEndReached={() => {
          if (autoPage.current && next.length && !busy) {
            autoPage.current = false;
            loadMore();
          }
        }}
        ListHeaderComponent={
          <View style={{ marginHorizontal: -gutter, marginBottom: 20 }}>
            {feed.featured ? (
              <Spotlight key={feed.featured.id} title={feed.featured} />
            ) : pending ? (
              <SpotlightSkeleton />
            ) : null}
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={{ marginBottom: 26, gap: 22 }}>
            <Section title={item.label}>
              <Shelf
                titles={item.titles}
                width={cardWidth}
                label={item.label}
                offset={shelfOffsets.current.get(item.id)}
                onOffset={(offset) => shelfOffsets.current.set(item.id, offset)}
                caption={
                  item.mode === "dates"
                    ? (title) =>
                        new Date(
                          title.releaseDate + "T12:00:00",
                        ).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })
                    : undefined
                }
              />
            </Section>
            {index === 0 ? (
              <ContinueShelf titles={saved} showLibraryLink showActivityLink />
            ) : null}
            {index === 0 ? (
              <Section
                title="Browse by mood"
                action={{
                  label: "Content interests",
                  onPress: () =>
                    router.navigate({
                      pathname: "/(tabs)/profile",
                      params: { section: "interests" },
                    }),
                }}
              >
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {[
                    "Comforting",
                    "Thoughtful",
                    "Suspenseful",
                    "Funny",
                    "Imaginative",
                  ].map((mood) => (
                    <Button
                      key={mood}
                      label={mood}
                      variant="secondary"
                      onPress={() =>
                        router.navigate({
                          pathname: "/(tabs)/ask",
                          params: { prompt: "Something " + mood.toLowerCase() },
                        })
                      }
                    />
                  ))}
                </ScrollView>
              </Section>
            ) : null}
          </View>
        )}
        ListFooterComponent={
          <View style={{ gap: 12 }}>
            {feed.collections.length === 0 ? (
              <>
                <ContinueShelf
                  titles={saved}
                  showLibraryLink
                  showActivityLink
                />
                <Button
                  label="Content interests"
                  variant="quiet"
                  onPress={() =>
                    router.navigate({
                      pathname: "/(tabs)/profile",
                      params: { section: "interests" },
                    })
                  }
                />
              </>
            ) : null}
            {active
              .filter((source) => refreshFailures[source.source])
              .map((source) => (
                <SourceRetry
                  key={"refresh:" + source.source}
                  label={SOURCE_LABELS[source.source]}
                  error={refreshFailures[source.source]}
                  retry={() => void retryRefresh(source.source)}
                />
              ))}
            {active
              .filter(
                (source) => source.isError && !refreshFailures[source.source],
              )
              .map((source) => (
                <SourceRetry
                  key={source.source}
                  label={SOURCE_LABELS[source.source]}
                  error={source.error}
                  retry={() =>
                    void (source.isFetchNextPageError
                      ? source.fetchNextPage()
                      : source.refetch())
                  }
                />
              ))}
            {tv.enabled && tvPremieres.isError ? (
              <SourceRetry
                label="U.S. TV premieres"
                error={tvPremieres.error}
                retry={() => void tvPremieres.refetch()}
              />
            ) : null}
            {anime.enabled && animePremieres.isError ? (
              <SourceRetry
                label="Anime premieres"
                error={animePremieres.error}
                retry={() => void animePremieres.refetch()}
              />
            ) : null}
            {anime.enabled && trends.isError ? (
              <SourceRetry
                label="Anime trends"
                error={trends.error}
                retry={() => void trends.refetch()}
              />
            ) : null}
            {busy ? (
              <Loading label="Finding more titles…" />
            ) : next.length ? (
              <Button
                label="Load more"
                variant="secondary"
                onPress={loadMore}
              />
            ) : (
              !pending &&
              !active.some((source) => source.isError) && (
                <Copy kind="small" style={{ color: c.secondary }}>
                  {feed.featured
                    ? "You’ve reached the end of these collections."
                    : "No titles for your current interests."}
                </Copy>
              )
            )}
          </View>
        }
      />
    </Page>
  );
}
