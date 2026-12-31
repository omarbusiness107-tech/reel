import React, { useMemo, useState } from "react";
import { Alert, Platform, SectionList, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../src/providers/AppProvider";
import {
  useActivityPages,
  useLibrary,
  useLibraryAction,
} from "../src/services/hooks";
import { changeActivityDate } from "../src/services/library";
import { releaseSubtitle, useDatedReleases } from "../src/services/releases";
import { localDay } from "../src/core/dates";
import {
  activityLabel,
  eventDay,
  isReading,
} from "../src/core/activity-display";
import { useTheme } from "../src/theme";
import {
  Page,
  Copy,
  BackHeader,
  State,
  ErrorNote,
  Loading,
  Button,
  Field,
  Chips,
  usePageLayout,
} from "../src/components/ui";
import { ActivityTimelineRow } from "../src/components/ActivityTimelineRow";
import { SheetFrame } from "../src/components/SheetFrame";
import type { Title, WatchEvent } from "../src/core/types";

type Entry = {
  id: string;
  day: string;
  title?: Title;
  label: string;
  event?: WatchEvent;
};

export default function Activity() {
  const { session, authReady } = useApp();
  if (!authReady)
    return (
      <Page>
        <BackHeader title="Activity" />
        <Loading label="Opening your activity…" />
      </Page>
    );
  return (
    <ActivityScreen
      key={session?.user.id || "guest"}
      accountId={session?.user.id}
    />
  );
}

function ActivityScreen({ accountId }: { accountId?: string }) {
  const c = useTheme();
  const { gutter, content, fontScale } = usePageLayout();
  const library = useLibrary();
  const [mode, setMode] = useState<"history" | "upcoming">("history");
  const [filter, setFilter] = useState<"all" | "watch" | "read">("all");
  const history = useActivityPages(filter);
  const [editing, setEditing] = useState<WatchEvent>();
  const [date, setDate] = useState("");
  const changeDate = useLibraryAction(
    (args: { eventId: string; day: string }, userId: string) =>
      changeActivityDate(args.eventId, args.day, userId),
  );
  const titles = useMemo(
    () => new Map((library.data || []).map((t) => [t.id, t])),
    [library.data],
  );
  const upcomingTitles = useMemo(
    () =>
      (library.data || []).filter((title) =>
        ["going", "waiting", "done", "want"].includes(title.status || ""),
      ),
    [library.data],
  );
  const upcoming = useDatedReleases(
    upcomingTitles,
    !!accountId && mode === "upcoming" && !!library.data,
    accountId,
  );
  const today = localDay(new Date());
  const entries = useMemo<Entry[]>(() => {
    if (mode === "upcoming")
      return (upcoming.data?.result || [])
        .filter(
          (release) =>
            release.day >= today &&
            (filter === "all" ||
              isReading(release.title.type) === (filter === "read")),
        )
        .map((release) => ({
          id: release.id,
          day: release.day,
          title: release.title,
          label: releaseSubtitle(release),
        }));
    const seen = new Set<string>();
    return (history.data?.pages || []).flatMap((page) =>
      page.items.flatMap((event) => {
        if (seen.has(event.id)) return [];
        seen.add(event.id);
        return [
          {
            id: event.id,
            day: eventDay(event),
            title: titles.get(event.titleId),
            label: activityLabel(event),
            event,
          },
        ];
      }),
    );
  }, [filter, history.data, mode, titles, today, upcoming.data]);
  const sections = useMemo(() => {
    const groups = new Map<string, Entry[]>();
    for (const item of entries) {
      const month = item.day.slice(0, 7);
      const group = groups.get(month);
      if (group) group.push(item);
      else groups.set(month, [item]);
    }
    return Array.from(groups, ([month, data]) => ({ month, data }));
  }, [entries]);

  function closeEditor() {
    if (!editing || changeDate.isPending) return;
    if (
      date === eventDay(editing) ||
      (Platform.OS === "web" && globalThis.confirm("Discard unsaved date?"))
    )
      setEditing(undefined);
    else if (Platform.OS !== "web")
      Alert.alert("Discard date change?", undefined, [
        { text: "Keep editing", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => setEditing(undefined),
        },
      ]);
  }
  function editDate(event: WatchEvent) {
    changeDate.reset();
    setEditing(event);
    setDate(eventDay(event));
  }
  if (!accountId)
    return (
      <Page>
        <BackHeader title="Activity" />
        <State
          title="Your story so far"
          body="Sign in to view your watch and reading activity and upcoming releases."
          action={{ label: "Sign in", onPress: () => router.push("/auth") }}
        />
      </Page>
    );
  const query = mode === "history" ? history : upcoming;
  const pending =
    mode === "history"
      ? history.isPending
      : library.isPending || upcoming.isLoading;
  const error = query.error || library.error;
  function refresh() {
    void library.refetch();
    if (mode === "history") void history.refetch();
    else if (library.data) void upcoming.refetch();
  }
  function more() {
    if (mode === "history" && history.hasNextPage && !history.isFetching)
      void history.fetchNextPage();
  }
  return (
    <Page scroll={false}>
      <View
        style={{
          width: "100%",
          maxWidth: 760,
          alignSelf: "center",
          paddingHorizontal: gutter,
          paddingBottom: 4,
          gap: 4,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <BackHeader title="Activity" />
          <Button
            label="Calendar"
            icon="calendar-outline"
            variant="quiet"
            onPress={() => router.push("/calendar")}
          />
        </View>
        <Chips
          wrap
          values={
            [
              { value: "history", label: "History" },
              { value: "upcoming", label: "Upcoming" },
            ] as const
          }
          value={mode}
          onChange={setMode}
        />
        <Chips
          wrap
          values={
            [
              { value: "all", label: "All formats" },
              { value: "watch", label: "Watch" },
              { value: "read", label: "Read" },
            ] as const
          }
          value={filter}
          onChange={setFilter}
        />
      </View>
      <SectionList
        key={mode + ":" + filter}
        sections={sections}
        stickySectionHeadersEnabled={false}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          width: "100%",
          maxWidth: 760,
          alignSelf: "center",
          paddingHorizontal: gutter,
          paddingBottom: 32,
        }}
        refreshing={query.isRefetching || library.isRefetching}
        onRefresh={refresh}
        onEndReached={() => {
          if (!history.isFetchNextPageError) more();
        }}
        onEndReachedThreshold={0.55}
        ListHeaderComponent={
          <>
            <ErrorNote
              error={
                history.isFetchNextPageError && mode === "history"
                  ? library.error
                  : error
              }
              retry={refresh}
            />
            {pending ? (
              <Loading
                label={
                  mode === "history"
                    ? "Loading activity…"
                    : "Checking release dates…"
                }
              />
            ) : null}
            {mode === "upcoming" && !!upcoming.data?.failed ? (
              <View
                style={{ alignSelf: "flex-start", gap: 4, paddingVertical: 8 }}
              >
                <Copy kind="small" style={{ color: c.warning }}>
                  Some episode guides could not be reached.
                </Copy>
                <Button
                  label="Retry guides"
                  variant="quiet"
                  onPress={refresh}
                />
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={
          !pending && !error ? (
            <State
              title={
                mode === "history" ? "No activity yet" : "No confirmed releases"
              }
              body={
                mode === "history"
                  ? "Log a watch or reading session to see it here."
                  : "Reel shows release dates from the titles you saved, when a source provides them."
              }
            />
          ) : undefined
        }
        renderSectionHeader={({ section }) => (
          <Copy
            kind="title"
            accessibilityRole="header"
            style={{ paddingTop: 12, paddingBottom: 10 }}
          >
            {new Date(section.month + "-01T12:00:00").toLocaleDateString(
              undefined,
              { month: "long", year: "numeric" },
            )}
          </Copy>
        )}
        renderItem={({ item, section, index }) => (
          <ActivityTimelineRow
            title={item.title}
            subtitle={item.label}
            date={item.day}
            today={item.day === today}
            first={section.data[index - 1]?.day !== item.day}
            last={index === section.data.length - 1}
            stackDate={fontScale >= 1.5 || content < 290}
            editDate={item.event ? () => editDate(item.event!) : undefined}
          />
        )}
        ListFooterComponent={
          mode === "history" &&
          (history.hasNextPage || history.isFetchNextPageError) ? (
            <View style={{ alignSelf: "center", gap: 8 }}>
              {history.isFetchNextPageError ? (
                <Copy kind="small" style={{ color: c.warning }}>
                  The next page could not be loaded.
                </Copy>
              ) : null}
              <Button
                label={
                  history.isFetchNextPageError
                    ? "Retry next page"
                    : "Load more history"
                }
                variant="secondary"
                loading={history.isFetchingNextPage}
                onPress={more}
              />
            </View>
          ) : undefined
        }
      />
      {editing ? (
        <SheetFrame title="Edit activity date" onClose={closeEditor}>
          <Copy kind="small">Activity date</Copy>
          <Field
            value={date}
            onChangeText={setDate}
            placeholder="YYYY-MM-DD"
            accessibilityLabel="Activity date"
          />
          <ErrorNote error={changeDate.error} />
          <Button
            label="Save date"
            loading={changeDate.isPending}
            onPress={() => {
              void changeDate
                .mutateAsync({ eventId: editing.id, day: date })
                .then(() => setEditing(undefined))
                .catch(() => {});
            }}
          />
          <Button
            label="Cancel"
            variant="quiet"
            disabled={changeDate.isPending}
            onPress={closeEditor}
          />
        </SheetFrame>
      ) : null}
    </Page>
  );
}
