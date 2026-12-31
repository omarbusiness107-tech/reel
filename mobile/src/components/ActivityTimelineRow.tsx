import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useReducedMotion } from "react-native-reanimated";
import { isReading } from "../core/activity-display";
import type { Title } from "../core/types";
import { radius, useTheme } from "../theme";
import { Artwork, openTitle } from "./TitleCard";
import { Button, Copy } from "./ui";

export function ActivityTimelineRow({
  title,
  subtitle,
  date,
  today,
  first,
  last,
  stackDate,
  editDate,
}: {
  title?: Title;
  subtitle: string;
  date: string;
  today: boolean;
  first: boolean;
  last: boolean;
  stackDate: boolean;
  editDate?: () => void;
}) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const [failedBanner, setFailedBanner] = useState<string>();
  const day = new Date(`${date}T12:00:00`);
  const dateLabel = day.toLocaleDateString(undefined, { dateStyle: "full" });
  const banner =
    title &&
    !isReading(title.type) &&
    title.banner?.startsWith("https://") &&
    title.banner !== failedBanner
      ? title.banner
      : undefined;
  const info = (
    <>
      {banner ? (
        <Image
          accessible={false}
          source={{ uri: banner }}
          style={{
            width: "100%",
            aspectRatio: 16 / 9,
            backgroundColor: c.raised,
          }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={banner}
          transition={reduced ? 0 : 120}
          onError={() => setFailedBanner(banner)}
        />
      ) : null}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          padding: 12,
          paddingRight: editDate ? 50 : 12,
          minHeight: 64,
        }}
      >
        {title && !banner ? (
          <Artwork
            title={title}
            width={isReading(title.type) ? 66 : stackDate ? 70 : 84}
            decorative
          />
        ) : null}
        <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
          <Copy kind="subhead">
            {title?.title || "Saved title unavailable"}
          </Copy>
          <Copy kind="small" style={{ color: c.secondary }}>
            {subtitle}
          </Copy>
        </View>
      </View>
    </>
  );
  return (
    <View style={{ flexDirection: stackDate ? "column" : "row", gap: 12 }}>
      {stackDate ? (
        first ? (
          <Copy
            kind="small"
            accessibilityRole="header"
            style={{ color: today ? c.accent : c.secondary }}
          >
            {today ? `Today · ${dateLabel}` : dateLabel}
          </Copy>
        ) : null
      ) : (
        <View
          style={{ width: 58, alignItems: "center" }}
          importantForAccessibility="no-hide-descendants"
        >
          {!last || !first ? (
            <View
              style={{
                width: 1,
                position: "absolute",
                top: first ? 58 : 0,
                bottom: last ? 16 : 0,
                backgroundColor: c.line,
              }}
            />
          ) : null}
          {first ? (
            <View
              style={{
                minWidth: 56,
                paddingVertical: 5,
                paddingHorizontal: 5,
                backgroundColor: today ? c.accentContainer : c.bg,
                borderWidth: 1,
                borderColor: today ? c.accent : c.line,
                borderRadius: 10,
                alignItems: "center",
              }}
            >
              <Copy
                kind="headline"
                style={{
                  fontVariant: ["tabular-nums"],
                  color: today ? c.onAccentContainer : c.text,
                }}
              >
                {day.getDate()}
              </Copy>
              <Copy
                kind="label"
                style={{ color: today ? c.onAccentContainer : c.secondary }}
              >
                {today
                  ? "Today"
                  : day.toLocaleDateString(undefined, { weekday: "short" })}
              </Copy>
            </View>
          ) : null}
        </View>
      )}
      <View
        style={{
          flex: stackDate ? undefined : 1,
          marginBottom: 16,
          minWidth: 0,
        }}
      >
        <View
          style={{
            backgroundColor: c.surface,
            borderRadius: radius.feature,
            overflow: "hidden",
          }}
        >
          {title ? (
            <Pressable
              onPress={() => openTitle(title)}
              accessibilityRole="button"
              accessibilityLabel={`${dateLabel}, ${title.title}, ${subtitle}`}
              style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
            >
              {info}
            </Pressable>
          ) : (
            info
          )}
          {editDate ? (
            <View style={{ position: "absolute", bottom: 4, right: 4 }}>
              <Button
                label="Edit activity date"
                icon="ellipsis-horizontal"
                iconOnly
                variant="quiet"
                onPress={editDate}
              />
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}
