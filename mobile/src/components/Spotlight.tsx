import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { posterUrls } from "../core/artwork";
import type { Title } from "../core/types";
import { radius, useTheme } from "../theme";
import { Artwork, openTitle } from "./TitleCard";
import { Copy, usePageLayout } from "./ui";

function featureHeight(available: number) {
  return Math.min(460, Math.max(320, available * 0.98));
}

export function SpotlightSkeleton() {
  const c = useTheme();
  const { available, fontScale } = usePageLayout();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading featured title"
      style={{
        minHeight: fontScale < 1.5 ? featureHeight(available) : 180,
        justifyContent: "flex-end",
        gap: 10,
        padding: 16,
        backgroundColor: c.surface,
        borderRadius: radius.feature,
      }}
    >
      <View
        style={{
          width: "52%",
          height: 22,
          backgroundColor: c.raised,
          borderRadius: radius.control,
        }}
      />
      <View
        style={{
          width: "33%",
          height: 12,
          backgroundColor: c.raised,
          borderRadius: radius.control,
        }}
      />
    </View>
  );
}

export function Spotlight({ title }: { title: Title }) {
  const c = useTheme();
  const { height, available, fontScale } = usePageLayout();
  const [failed, setFailed] = useState<string[]>([]);
  const image = [title.banner, ...posterUrls(title)].find(
    (uri) => uri && !failed.includes(uri),
  );
  const immersive = image && height >= 540 && fontScale < 1.5;
  const color = immersive ? c.onImage : c.text;
  const facts = [title.year, ...title.genres.slice(0, 2)]
    .filter(Boolean)
    .join(" · ");
  const details = (
    <View style={{ gap: 4, flexShrink: 1 }}>
      <Copy
        kind={immersive ? "hero" : "title"}
        numberOfLines={immersive ? 2 : undefined}
        style={{ color }}
      >
        {title.title}
      </Copy>
      {facts ? (
        <Copy kind="small" style={{ color: immersive ? color : c.secondary }}>
          {facts}
        </Copy>
      ) : null}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          marginTop: 4,
        }}
      >
        <Copy kind="small" style={{ color, fontWeight: "600" }}>
          Explore title
        </Copy>
        <Ionicons name="arrow-forward" size={16} color={color} />
      </View>
    </View>
  );
  return (
    <Pressable
      onPress={() => openTitle(title)}
      accessibilityRole="button"
      accessibilityLabel={`Explore ${title.title}`}
      style={{
        borderRadius: radius.feature,
        overflow: "hidden",
        backgroundColor: c.surface,
      }}
    >
      {immersive ? (
        <View
          style={{
            height: featureHeight(available),
            justifyContent: "flex-end",
          }}
        >
          <Image
            source={image}
            cachePolicy="memory-disk"
            recyclingKey={image}
            accessible={false}
            contentFit="cover"
            contentPosition={image === title.banner ? "center" : "top"}
            style={{ position: "absolute", inset: 0 }}
            onError={() => setFailed((seen) => [...seen, image])}
          />
          <LinearGradient
            colors={[
              "transparent",
              "rgba(0,0,0,.75)",
              "rgba(0,0,0,.86)",
              "rgba(0,0,0,.94)",
            ]}
            locations={[0.12, 0.49, 0.75, 1]}
            style={{ position: "absolute", inset: 0 }}
          />
          <View style={{ paddingHorizontal: 22, paddingBottom: 24 }}>
            {details}
          </View>
        </View>
      ) : (
        <View
          style={{
            minHeight: fontScale < 1.5 ? featureHeight(available) : 180,
            padding: 16,
            gap: 20,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <Artwork
            title={title}
            width={
              fontScale >= 1.5
                ? 64
                : Math.min(
                    ((featureHeight(available) - 32) * 2) / 3,
                    Math.max(92, available * 0.3),
                  )
            }
            decorative
          />
          {details}
        </View>
      )}
    </Pressable>
  );
}
