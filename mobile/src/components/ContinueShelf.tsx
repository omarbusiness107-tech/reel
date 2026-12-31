import React, { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { isReading } from "../core/activity-display";
import { tracking } from "../core/shared";
import type { Title } from "../core/types";
import { radius, useTheme } from "../theme";
import { useLibraryAction } from "../services/hooks";
import { patchTitle } from "../services/library";
import { Artwork, openTitle } from "./TitleCard";
import { SheetFrame } from "./SheetFrame";
import { Button, Copy, ErrorNote, usePageLayout } from "./ui";

export function resumePosition(title: Title): {
  label: string;
  ratio?: number;
} {
  if (isReading(title.type)) {
    const book = title.type === "book";
    const value = book ? title.page : title.chapter;
    const total = book ? title.pages : title.chapters;
    if (!value) return { label: "In progress" };
    const unit = book ? "Page" : "Chapter";
    return total && total >= value
      ? { label: `${unit} ${value} of ${total}`, ratio: value / total }
      : { label: `${unit} ${value}` };
  }
  if (title.type === "series" || title.type === "anime") {
    const progress = tracking.progress(title);
    if (progress.total > 0) {
      const next = progress.next;
      return {
        label: next
          ? `Next: ${tracking.episodeLabel(title, next.season, next.number)}`
          : `${progress.watched} episodes watched`,
        ratio: progress.watched / progress.total,
      };
    }
    if (title.episode)
      return {
        label: `${tracking.episodeLabel(title, title.season || 1, title.episode)} logged`,
      };
  }
  return { label: "In progress" };
}

export function ContinueShelf({
  titles,
  showLibraryLink = false,
  showActivityLink = false,
}: {
  titles: readonly Title[];
  showLibraryLink?: boolean;
  showActivityLink?: boolean;
}) {
  const c = useTheme();
  const { content, fontScale } = usePageLayout();
  const [optionsId, setOptionsId] = useState<string>();
  const update = useLibraryAction(
    (
      {
        id,
        ...changes
      }: { id: string; status?: Title["status"]; fav?: boolean },
      userId,
    ) => patchTitle(id, changes, userId),
  );
  const [lead, ...other] = useMemo(
    () =>
      titles
        .filter((title) => title.status === "going")
        .sort((a, b) => (b.updated || 0) - (a.updated || 0))
        .slice(0, 3),
    [titles],
  );
  if (!lead) return null;
  const options = titles.find((title) => title.id === optionsId);
  const position = resumePosition(lead);
  const compact = content < 300 || fontScale >= 1.5;
  return (
    <View
      style={{
        borderRadius: radius.feature,
        backgroundColor: c.surface,
        padding: 16,
        gap: 12,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          flexWrap: "wrap",
          columnGap: 8,
        }}
      >
        <Copy kind="title" accessibilityRole="header" style={{ flexGrow: 1 }}>
          Continue
        </Copy>
        {showLibraryLink ? (
          <Button
            label="Library"
            icon="arrow-forward"
            variant="quiet"
            onPress={() => router.navigate("/(tabs)/library")}
          />
        ) : null}
      </View>
      <View
        style={{
          flexDirection: compact ? "column" : "row",
          gap: 14,
          alignItems: compact ? "flex-start" : "center",
        }}
      >
        <Artwork
          title={lead}
          width={compact ? 80 : content >= 600 ? 124 : 96}
          decorative
        />
        <View
          style={{
            flex: compact ? undefined : 1,
            minWidth: 0,
            gap: 8,
            alignSelf: "stretch",
            justifyContent: "center",
          }}
        >
          <Copy kind="subhead">{lead.title}</Copy>
          <Copy kind="small" style={{ color: c.secondary }}>
            {position.label}
          </Copy>
          {position.ratio !== undefined ? (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`Progress for ${lead.title}`}
              accessibilityValue={{
                min: 0,
                max: 100,
                now: Math.round(position.ratio * 100),
              }}
              style={{
                height: 4,
                borderRadius: 2,
                backgroundColor: c.line,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  width: `${position.ratio * 100}%`,
                  height: 4,
                  backgroundColor: c.accent,
                }}
              />
            </View>
          ) : null}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <Button label="Continue" onPress={() => openTitle(lead)} />
            <Button
              label={`Actions for ${lead.title}`}
              icon="ellipsis-horizontal"
              iconOnly
              variant="quiet"
              onPress={() => {
                update.reset();
                setOptionsId(lead.id);
              }}
            />
          </View>
        </View>
      </View>
      {other.map((title) => (
        <Pressable
          key={title.id}
          onPress={() => openTitle(title)}
          accessibilityRole="button"
          accessibilityLabel={`Continue ${title.title}, ${resumePosition(title).label}`}
          style={({ pressed }) => ({
            minHeight: 56,
            flexDirection: "row",
            alignItems: "center",
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: c.line,
            gap: 10,
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <Artwork title={title} width={34} decorative />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Copy kind="small" style={{ fontWeight: "600" }}>
              {title.title}
            </Copy>
            <Copy kind="small" style={{ color: c.secondary }}>
              {resumePosition(title).label}
            </Copy>
          </View>
        </Pressable>
      ))}
      {showActivityLink ? (
        <View style={{ alignSelf: "flex-start" }}>
          <Button
            label="View activity"
            icon="time-outline"
            variant="quiet"
            onPress={() => router.push("/activity")}
          />
        </View>
      ) : null}
      {options ? (
        <SheetFrame
          title={options.title}
          onClose={() => {
            if (!update.isPending) setOptionsId(undefined);
          }}
        >
          <Button
            label={options.fav ? "Remove from favorites" : "Add to favorites"}
            icon={options.fav ? "heart" : "heart-outline"}
            variant="secondary"
            disabled={update.isPending}
            onPress={() => {
              void update
                .mutateAsync({ id: options.id, fav: !options.fav })
                .then(() => setOptionsId(undefined))
                .catch(() => {});
            }}
          />
          <Button
            label={isReading(options.type) ? "Pause reading" : "Pause watching"}
            icon="pause-outline"
            variant="quiet"
            disabled={update.isPending}
            onPress={() => {
              void update
                .mutateAsync({ id: options.id, status: "paused" })
                .then(() => setOptionsId(undefined))
                .catch(() => {});
            }}
          />
          <ErrorNote error={update.error} />
        </SheetFrame>
      ) : null}
    </View>
  );
}
