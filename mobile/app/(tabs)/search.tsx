import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, View, Pressable, ActivityIndicator } from "react-native";
import { useLocalSearchParams } from "expo-router";
import {
  useQuery,
  useQueries,
  type UseQueryResult,
} from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { titleSearchSources, searchPeople, matchesCategory, readingCatalogEnabled, retryCatalog } from "../../src/services/catalog";
import { useLibrary } from "../../src/services/hooks";
import { searchCore } from "../../src/core/shared";
import { useTheme } from "../../src/theme";
import { useApp } from "../../src/providers/AppProvider";
import {
  Page,
  usePageLayout,
  Copy,
  Field,
  Chips,
  Loading,
  ErrorNote,
  State,
  Button,
} from "../../src/components/ui";
import { TitleRow, openPerson } from "../../src/components/TitleCard";
import type { Title, Person, MediaType } from "../../src/core/types";
const filters = [
  { value: "interests", label: "My interests" },
  { value: "all", label: "All categories" },
  { value: "movie", label: "Films" },
  { value: "series", label: "TV" },
  { value: "anime", label: "Anime" },
  { value: "manga", label: "Manga" },
  { value: "manhwa", label: "Manhwa" },
  { value: "people", label: "People" },
  { value: "library", label: "My library" },
] as const;
type Row = { kind: "title"; value: Title } | { kind: "person"; value: Person };
export default function Search() {
  const { session } = useApp();
  const params = useLocalSearchParams<{ q?: string }>();
  return (
    <SearchResults
      key={`${session?.user.id || "guest"}:${params.q || ""}`}
      initialQuery={params.q || ""}
    />
  );
}
function SearchResults({ initialQuery }: { initialQuery: string }) {
  const c = useTheme();
  const { gutter } = usePageLayout();
  const { session, preferences } = useApp();
  const [text, setText] = useState(initialQuery);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]["value"]>("interests");
  const [recent, setRecent] = useState<string[]>([]);
  const library = useLibrary();
  const recentKey = `reel.mobile.recent.v1.${session?.user.id || "guest"}`;
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(recentKey).then((s) => {
      if (s && active) {
        try {
          const list = JSON.parse(s);
          if (Array.isArray(list))
            setRecent(list.filter((v) => typeof v === "string").slice(0, 8));
        } catch {}
      }
    });
    return () => {
      active = false;
    };
  }, [recentKey]);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);
  const categories = preferences.contentCategories;
  const availableFilters = filters.filter(
    ({ value }) =>
      (value !== "manga" && value !== "manhwa") ||
      readingCatalogEnabled ||
      (library.data || []).some((title) => title.type === value),
  );
  const activeSources = useMemo(
    () =>
      titleSearchSources.filter((source) => {
        if (filter === "library" || filter === "people") return false;
        if (filter === "all") return true;
        if (filter === "interests")
          return source.categories.some((category) => categories.includes(category));
        // Anime films are eligible in the explicit Films scope as well.
        return source.categories.includes(filter) || (filter === "movie" && source.key === "anime");
      }),
    [categories, filter],
  );
  const combine = useCallback((sourceResults: UseQueryResult<Title[], Error>[]) => ({
    items: sourceResults.flatMap((result) => result.data || []),
    failures: sourceResults.flatMap((result, index) =>
      result.isError ? [{ label: activeSources[index].label, retry: result.refetch, error: result.error }] : [],
    ),
    loading: sourceResults.some((result) => result.isPending),
  }), [activeSources]);
  const titles = useQueries({
    queries: activeSources.map((source) => ({
      queryKey: ["search-source", source.key, query],
      enabled: query.length >= 2,
      queryFn: ({ signal }: { signal: AbortSignal }) => source.search(query, signal),
      retry: retryCatalog,
      staleTime: 120_000,
    })),
    combine,
  });
  const includePeople = filter === "all" || filter === "interests" || filter === "people";
  const people = useQuery({
    queryKey: ["people-search", query],
    enabled: query.length >= 2 && includePeople,
    queryFn: ({ signal }) => searchPeople(query, signal),
    retry: retryCatalog,
  });
  const results = useMemo(() => {
    if (query.length < 2) return [];
    const q = searchCore.normalize(query);
    const local = (library.data || []).filter((t) =>
      [t.title, ...(t.alternativeTitles || [])].some((name) =>
        searchCore.normalize(name).includes(q),
      ),
    ).map((title) => ({ ...title }));
    const combined =
      filter === "library"
        ? local
        : searchCore.dedupe([...local, ...titles.items.map((title) => ({ ...title }))], {
            preferred: new Set(local),
          });
    const rows: Row[] = combined
      .filter((t) => {
        if (filter === "all" || filter === "library") return true;
        if (filter === "people") return false;
        if (filter === "interests")
          return !!t.status || categories.some((category) => matchesCategory(t, category));
        return matchesCategory(t, filter as MediaType);
      })
      .sort((a, b) => searchCore.compare(a, b, query))
      .map((value) => ({ kind: "title", value }));
    const names: Row[] = includePeople
      ? (people.data || []).map((value) => ({ kind: "person", value }))
      : [];
    const exactPerson = names.some(
      (r) => r.kind === "person" && searchCore.normalize(r.value.name) === q,
    );
    return exactPerson ? [...names, ...rows] : [...rows, ...names];
  }, [query, filter, titles.items, people.data, library.data, categories, includePeople]);
  async function remember() {
    const value = text.trim();
    if (value.length < 2) return;
    const next = [value, ...recent.filter((s) => s !== value)].slice(0, 8);
    setRecent(next);
    await AsyncStorage.setItem(recentKey, JSON.stringify(next));
  }
  const waitingForDebounce = text.trim() !== query;
  const shownResults = waitingForDebounce ? [] : results;
  const loading =
    query.length >= 2 &&
    (titles.loading || (includePeople && people.isPending));
  return (
    <Page scroll={false}>
      <View
        style={{
          padding: gutter,
          gap: 8,
          width: "100%",
          maxWidth: 920,
          alignSelf: "center",
        }}
      >
        <Copy kind="headline" accessibilityRole="header">
          Search
        </Copy>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Field
            style={{ flex: 1 }}
            value={text}
            onChangeText={setText}
            placeholder="Titles, actors, directors…"
            accessibilityLabel="Search titles, actors and directors"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => void remember()}
          />
          {text ? (
            <Button
              label="Clear search"
              iconOnly
              icon="close"
              variant="quiet"
              onPress={() => {
                setText("");
                setQuery("");
              }}
            />
          ) : null}
        </View>
        <Chips values={availableFilters} value={filter} onChange={setFilter} />
      </View>
      {text.trim().length < 2 ? (
        <View style={{ paddingHorizontal: gutter, flex: 1 }}>
          {recent.length ? (
            <>
              <Copy kind="label" style={{ color: c.muted }}>
                RECENT SEARCHES
              </Copy>
              {recent.map((q) => (
                <Button
                  key={q}
                  label={q}
                  variant="quiet"
                  icon="time-outline"
                  onPress={() => setText(q)}
                />
              ))}
              <Button
                label="Clear recent searches"
                variant="quiet"
                onPress={() => {
                  setRecent([]);
                  void AsyncStorage.removeItem(recentKey);
                }}
              />
            </>
          ) : (
            <State
              title="Start with a spark"
              body="A title you loved. A director you follow. Find where the story goes next."
              state="curious"
            />
          )}
        </View>
      ) : (
        <FlatList
          data={shownResults}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(r) =>
            `${r.kind}:${r.kind === "title" ? r.value.id : r.value.provider + ":" + r.value.id}`
          }
          contentContainerStyle={{
            paddingHorizontal: gutter,
            paddingBottom: 28,
          }}
          ListHeaderComponent={
            <>
              {loading ? (
                results.length ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      paddingVertical: 12,
                    }}
                  >
                    <ActivityIndicator size="small" color={c.accent} />
                    <Copy kind="small" style={{ color: c.muted }}>
                      Searching remaining sources…
                    </Copy>
                  </View>
                ) : (
                  <Loading label="Searching the catalogs…" />
                )
              ) : null}
              <ErrorNote
                error={includePeople ? people.error : null}
                retry={() => void people.refetch()}
              />
              {!waitingForDebounce && titles.failures.map(({ label, retry, error }) => (
                <View key={label} style={{ paddingVertical: 4 }}>
                  <Button
                    label={label + " · Retry"}
                    icon="refresh"
                    variant="quiet"
                    onPress={() => void retry()}
                  />
                  <Copy kind="small" style={{ color: c.muted }}>
                    {error instanceof Error ? error.message : "This catalog is unavailable."}
                  </Copy>
                </View>
              ))}
            </>
          }
          ListEmptyComponent={
            !loading &&
            !waitingForDebounce &&
            titles.failures.length === 0 &&
            (!includePeople || !people.error) ? (
              <State
                title="No matches yet"
                body="Try a shorter title, another spelling or a person’s full name."
              />
            ) : undefined
          }
          renderItem={({ item }) =>
            item.kind === "title" ? (
              <TitleRow
                title={item.value}
                subtitle={item.value.status ? "In your library" : undefined}
              />
            ) : (
              <Pressable
                onPress={() => {
                  void remember();
                  openPerson(item.value);
                }}
                accessibilityRole="button"
                style={{
                  minHeight: 76,
                  paddingVertical: 14,
                  borderBottomWidth: 1,
                  borderBottomColor: c.line,
                  gap: 5,
                }}
              >
                <Copy style={{ fontWeight: "700" }}>{item.value.name}</Copy>
                <Copy kind="small" style={{ color: c.muted }}>
                  PERSON · {item.value.role || "Film & television"}
                </Copy>
              </Pressable>
            )
          }
        />
      )}
    </Page>
  );
}
