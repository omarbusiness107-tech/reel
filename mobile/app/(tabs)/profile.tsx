import React, { useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, Switch, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { readingTotals } from "../../src/core/activity-display";
import { monthBounds } from "../../src/core/dates";
import { tracking } from "../../src/core/shared";
import type { MediaType, Title } from "../../src/core/types";
import { useApp } from "../../src/providers/AppProvider";
import { readingCatalogEnabled } from "../../src/services/catalog";
import { config } from "../../src/services/config";
import { useLibrary, useMonthlyEvents } from "../../src/services/hooks";
import { supabase } from "../../src/services/supabase";
import { useTheme } from "../../src/theme";
import { LibraryCard } from "../../src/components/LibraryCard";
import { SheetFrame } from "../../src/components/SheetFrame";
import {
  Button,
  Chips,
  Copy,
  ErrorNote,
  Loading,
  Page,
  Section,
  usePageLayout,
} from "../../src/components/ui";

type Settings =
  | "Content interests"
  | "Appearance and feedback"
  | "Recommendations"
  | "Account";
const visualCategories: { value: MediaType; label: string }[] = [
  { value: "movie", label: "Movies" },
  { value: "series", label: "TV shows" },
  { value: "anime", label: "Anime" },
];
const readingCategories: { value: MediaType; label: string }[] = [
  { value: "manga", label: "Manga" },
  { value: "manhwa", label: "Manhwa" },
];

function ActionRow({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 52,
        paddingVertical: 8,
        borderBottomColor: c.line,
        borderBottomWidth: 1,
        opacity: pressed ? 0.72 : 1,
      })}
    >
      <Ionicons name={icon} size={21} color={c.muted} accessible={false} />
      <Copy style={{ flex: 1 }}>{label}</Copy>
      <Ionicons
        name="chevron-forward"
        size={18}
        color={c.muted}
        accessible={false}
      />
    </Pressable>
  );
}

function Toggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      <Copy style={{ flex: 1 }}>{label}</Copy>
      <Switch
        accessibilityLabel={label}
        disabled={disabled}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: c.accent, false: c.outline }}
      />
    </View>
  );
}

function PosterRail({ titles }: { titles: Title[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 12 }}
    >
      {titles.map((title) => (
        <LibraryCard key={title.id} title={title} width={124} />
      ))}
    </ScrollView>
  );
}

export default function Profile() {
  const c = useTheme();
  const { fontScale } = usePageLayout();
  const { session, preferences, setPreferences, authError, authReady } =
    useApp();
  const { section: incomingSection } = useLocalSearchParams<{
    section?: string;
  }>();
  const library = useLibrary();
  const { start, end } = monthBounds();
  const history = useMonthlyEvents(start, end);
  const [dialog, setDialog] = useState<Settings>();
  const section =
    incomingSection === "interests" ? "Content interests" : dialog;
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  function closeSettings() {
    setError(undefined);
    setDialog(undefined);
    if (incomingSection) router.setParams({ section: "" });
  }
  function openSettings(next: Settings) {
    setError(undefined);
    setDialog(next);
  }
  async function setting(patch: Parameters<typeof setPreferences>[0]) {
    setError(undefined);
    try {
      await setPreferences(patch);
    } catch (e) {
      setError(e);
    }
  }
  async function signout() {
    setBusy(true);
    setError(undefined);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      closeSettings();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  const monthly = useMemo(() => {
    const events = history.data || [];
    return { ...tracking.overview(events), ...readingTotals(events) };
  }, [history.data]);
  const { favorites, rated } = useMemo(() => {
    const titles = library.data || [];
    return {
      favorites: titles
        .filter((t) => t.fav)
        .sort((a, b) => (b.updated || 0) - (a.updated || 0))
        .slice(0, 8),
      rated: titles
        .filter((t) => (t.rating || 0) > 0)
        .sort(
          (a, b) =>
            (b.rating || 0) - (a.rating || 0) || a.id.localeCompare(b.id),
        )
        .slice(0, 6),
    };
  }, [library.data]);
  const displayName = session?.user.user_metadata?.full_name;
  const identity =
    typeof displayName === "string" && displayName.trim()
      ? displayName.trim()
      : session?.user.email || "Reel account";
  const categories = readingCatalogEnabled
    ? [...visualCategories, ...readingCategories]
    : visualCategories;
  const selectedCategoryCount = categories.filter(({ value }) =>
    preferences.contentCategories.includes(value),
  ).length;
  const metrics = [
    { label: "Films watched", count: monthly.movies },
    { label: "Episodes watched", count: monthly.episodes },
    { label: "Chapters read", count: monthly.chapters },
    ...(monthly.pages ? [{ label: "Pages read", count: monthly.pages }] : []),
  ];
  return (
    <>
      <Page gap={30}>
        <Copy kind="headline" accessibilityRole="header">
          You
        </Copy>
        <View
          style={{
            backgroundColor: c.surface,
            borderRadius: 16,
            padding: 16,
            gap: 14,
          }}
        >
          {session ? (
            <>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
              >
                <View
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: 29,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: c.accentContainer,
                  }}
                >
                  <Copy kind="title" style={{ color: c.onAccentContainer }}>
                    {identity.slice(0, 1).toUpperCase()}
                  </Copy>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Copy kind="title">{identity}</Copy>
                  {library.data ? (
                    <Copy kind="small" style={{ color: c.secondary }}>
                      {library.data.length} saved{" "}
                      {library.data.length === 1 ? "title" : "titles"}
                    </Copy>
                  ) : null}
                </View>
              </View>
              <View style={{ alignSelf: "flex-start" }}>
                <Button
                  label="View activity"
                  icon="time-outline"
                  variant="secondary"
                  onPress={() => router.push("/activity")}
                />
              </View>
            </>
          ) : authReady ? (
            <>
              <Copy kind="title">Your entertainment journal</Copy>
              <Copy kind="small" style={{ color: c.secondary }}>
                Sign in to keep your library, progress, and favorites together.
              </Copy>
              <View style={{ alignSelf: "flex-start" }}>
                <Button
                  label="Sign in / create account"
                  onPress={() => router.push("/auth")}
                />
              </View>
            </>
          ) : (
            <Loading label="Opening your account…" />
          )}
        </View>
        <ErrorNote error={authError} />
        {session ? (
          <>
            <Section
              title="This month"
              action={{
                label: "All insights",
                onPress: () => router.push("/stats"),
              }}
            >
              {history.isPending ? (
                <Loading label="Loading your activity…" />
              ) : null}
              <ErrorNote
                error={history.error}
                retry={() => void history.refetch()}
              />
              {history.data ? (
                <View
                  style={{
                    flexDirection: fontScale >= 1.5 ? "column" : "row",
                    flexWrap: "wrap",
                    gap: 8,
                    backgroundColor: c.surface,
                    borderRadius: 12,
                    padding: 14,
                  }}
                >
                  {metrics.map(({ label, count }) => (
                    <View
                      key={label}
                      style={{
                        flex: 1,
                        flexBasis: fontScale >= 1.5 ? "auto" : 70,
                        minWidth: 0,
                        gap: 3,
                      }}
                    >
                      <Copy
                        kind="metric"
                        style={{ fontSize: 28, lineHeight: 34 }}
                      >
                        {count.toLocaleString()}
                      </Copy>
                      <Copy kind="small" style={{ color: c.secondary }}>
                        {label}
                      </Copy>
                    </View>
                  ))}
                </View>
              ) : null}
            </Section>
            <ErrorNote
              error={library.error}
              retry={() => void library.refetch()}
            />
            {favorites.length ? (
              <Section
                title="Favorites"
                action={{
                  label: "View all",
                  onPress: () =>
                    router.navigate({
                      pathname: "/(tabs)/library",
                      params: { filter: "fav", filterRequest: String(Date.now()) },
                    }),
                }}
              >
                <PosterRail titles={favorites} />
              </Section>
            ) : null}
            <Section title="Your journal">
              <View>
                <ActionRow
                  label="Activity history"
                  icon="time-outline"
                  onPress={() => router.push("/activity")}
                />
                <ActionRow
                  label="Release calendar"
                  icon="calendar-outline"
                  onPress={() => router.push("/calendar")}
                />
                <ActionRow
                  label="Insights"
                  icon="stats-chart-outline"
                  onPress={() => router.push("/stats")}
                />
              </View>
            </Section>
            {rated.length ? (
              <Section title="Top rated">
                <PosterRail titles={rated} />
              </Section>
            ) : null}
          </>
        ) : null}
        <Section title="Settings">
          <View>
            <ActionRow
              label="Content interests"
              icon="options-outline"
              onPress={() => openSettings("Content interests")}
            />
            <ActionRow
              label="Appearance and feedback"
              icon="contrast-outline"
              onPress={() => openSettings("Appearance and feedback")}
            />
            <ActionRow
              label="Recommendations"
              icon="sparkles-outline"
              onPress={() => openSettings("Recommendations")}
            />
            <ActionRow
              label="Account"
              icon="person-circle-outline"
              onPress={() => openSettings("Account")}
            />
          </View>
        </Section>
        <Copy kind="small" style={{ color: c.muted }}>
          {Constants.expoConfig?.version
            ? "Reel " + Constants.expoConfig.version
            : "Reel"}
        </Copy>
      </Page>
      {section ? (
        <SheetFrame
          title={section}
          onClose={() => {
            if (!busy) closeSettings();
          }}
        >
          {section === "Content interests" ? (
            <>
              <Copy kind="small" style={{ color: c.secondary }}>
                Choose at least one category for Discover.
              </Copy>
              {categories.map(({ value, label }) => {
                const selected = preferences.contentCategories.includes(value);
                const lastSelected = selected && selectedCategoryCount === 1;
                return (
                  <Toggle
                    key={value}
                    label={label}
                    value={selected}
                    disabled={lastSelected}
                    onChange={(check) => {
                      void setting({
                        contentCategories: check
                          ? [...preferences.contentCategories, value]
                          : preferences.contentCategories.filter(
                              (category) => category !== value,
                            ),
                      });
                    }}
                  />
                );
              })}
            </>
          ) : section === "Appearance and feedback" ? (
            <>
              <Chips
                wrap
                values={
                  [
                    { value: "dark", label: "After dark" },
                    { value: "light", label: "Matinee" },
                    { value: "system", label: "Use system" },
                  ] as const
                }
                value={preferences.appearance}
                onChange={(appearance) => void setting({ appearance })}
              />
              <Toggle
                label="Haptic feedback when a save succeeds"
                value={preferences.haptics}
                onChange={(haptics) => void setting({ haptics })}
              />
              <Copy kind="small" style={{ color: c.secondary }}>
                Appearance and haptics stay on this device. Motion follows your
                device setting.
              </Copy>
            </>
          ) : section === "Recommendations" ? (
            <>
              <Toggle
                label="Use my ratings"
                value={preferences.useRatings}
                onChange={(useRatings) => void setting({ useRatings })}
              />
              {session ? (
                <Toggle
                  label="Use my watch and reading history in Discover"
                  value={preferences.useHistory}
                  onChange={(useHistory) => void setting({ useHistory })}
                />
              ) : null}
              <Copy kind="small" style={{ color: c.secondary }}>
                Ratings inform recommendations after three scores of 8 or
                higher. Ask Reel chats stay in the current session.
              </Copy>
            </>
          ) : (
            <>
              <Copy>
                Your Reel account works on the website and in the app. Your
                notes are private.
              </Copy>
              <Button
                label="Open Reel website"
                icon="open-outline"
                variant="secondary"
                onPress={() => {
                  void Linking.openURL(
                    config.apiOrigin || "https://reel-navy.vercel.app",
                  ).catch(setError);
                }}
              />
              {session ? (
                <Button
                  label="Sign out"
                  variant="danger"
                  loading={busy}
                  onPress={() => void signout()}
                />
              ) : (
                <Button
                  label="Sign in"
                  onPress={() => {
                    closeSettings();
                    router.push("/auth");
                  }}
                />
              )}
            </>
          )}
          <ErrorNote error={error} />
        </SheetFrame>
      ) : null}
    </>
  );
}
