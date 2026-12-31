import React, { useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { Title } from "../core/types";
import { useTheme } from "../theme";
import { Artwork, openTitle } from "./TitleCard";
import { Button, Copy, usePageLayout } from "./ui";
import type { PickDecision } from "../core/pick-review";

type StageProps = {
  titles: Title[];
  selected: number;
  onSelect: (index: number) => void;
  compact: boolean;
  saved: (title: Title) => boolean;
  disabled: boolean;
  decisions: Partial<Record<number, PickDecision>>;
  confirm: (title: Title, decision: PickDecision) => Promise<boolean>;
  onReviewed: (decision: PickDecision) => void;
};

export function RecommendationStage(props: StageProps) {
  const title = props.titles[props.selected];
  return title ? (
    <PickCard key={title.recId || title.id} {...props} title={title} />
  ) : null;
}

function PickCard({
  title,
  titles,
  selected,
  onSelect,
  compact,
  saved,
  disabled,
  decisions,
  confirm,
  onReviewed,
}: StageProps & { title: Title }) {
  const c = useTheme();
  const { content, available, height } = usePageLayout();
  const reduced = useReducedMotion();
  const [working, setWorking] = useState(false);
  const committing = useRef(false);
  const x = useSharedValue(0);
  const locked = useSharedValue(false);
  const decision = decisions[selected];
  const reviewed = Object.keys(decisions).length;
  const next = titles.find(
    (_, index) => index !== selected && !decisions[index],
  );
  const width = Math.min(
    content - 24,
    compact ? 174 : 260,
    Math.max(144, Math.round(height * (available < 480 ? 0.22 : 0.27))),
  );
  const threshold = width * 0.31;
  const spring = { duration: 300, dampingRatio: 0.85 };
  const slide = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      {
        rotate:
          (reduced
            ? 0
            : interpolate(x.get(), [-width, width], [-13, 13], "clamp")) +
          "deg",
      },
    ],
  }));
  const approve = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [12, threshold], [0, 1], "clamp"),
  }));
  const reject = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [-threshold, -12], [1, 0], "clamp"),
  }));
  const behind = useAnimatedStyle(() => {
    const amount = interpolate(
      Math.abs(x.get()),
      [0, threshold * 1.6],
      [0, 1],
      "clamp",
    );
    return {
      transform: [
        { translateX: reduced ? 18 : 24 * (1 - amount) },
        { translateY: 8 * (1 - amount) },
        { scale: reduced ? 0.96 : 0.91 + amount * 0.09 },
      ],
    };
  });

  function finished(choice: PickDecision) {
    committing.current = false;
    if (!next) {
      locked.set(false);
      x.set(0);
    }
    setWorking(false);
    onReviewed(choice);
  }

  async function decide(choice: PickDecision) {
    if (committing.current) return;
    if (decision || disabled) {
      locked.set(false);
      x.set(0);
      return;
    }
    committing.current = true;
    locked.set(true);
    setWorking(true);
    let success = false;
    try {
      success = await confirm(title, choice);
    } finally {
      if (!success) {
        committing.current = false;
        locked.set(false);
        x.set(reduced ? 0 : withSpring(0, spring));
        setWorking(false);
      }
    }
    if (!success) return;
    if (reduced) {
      finished(choice);
      return;
    }
    x.set(
      withSpring(
        (choice === "keep" ? 1 : -1) * (available + width),
        {
          duration: 260,
          dampingRatio: 0.95,
          overshootClamping: true,
        },
        (done) => {
          if (done) scheduleOnRN(finished, choice);
        },
      ),
    );
  }

  const pan = Gesture.Pan()
    .enabled(!disabled && !decision && !working)
    .activeOffsetX([-14, 14])
    .failOffsetY([-12, 12])
    .onStart(() => {
      if (!locked.get()) cancelAnimation(x);
    })
    .onUpdate((event) => {
      if (!locked.get()) x.set(event.translationX);
    })
    // Gesture Handler invokes this callback after release, outside React render.
    // eslint-disable-next-line react-hooks/refs
    .onEnd((event) => {
      if (locked.get()) return;
      const distance = event.translationX;
      const flick =
        Math.abs(distance) >= 44 &&
        Math.abs(event.velocityX) >= 680 &&
        Math.sign(event.velocityX) === Math.sign(distance);
      if (Math.abs(distance) >= threshold || flick) {
        locked.set(true);
        scheduleOnRN(decide, distance > 0 ? "keep" : "skip");
      }
    })
    .onFinalize(() => {
      if (!locked.get()) x.set(reduced ? 0 : withSpring(0, spring));
    });

  const keyboard =
    Platform.OS === "web"
      ? {
          onKeyDown: (
            event: Parameters<
              NonNullable<React.ComponentProps<typeof Pressable>["onKeyDown"]>
            >[0],
          ) => {
            const keyEvent = event.nativeEvent;
            if (
              keyEvent.altKey ||
              keyEvent.ctrlKey ||
              keyEvent.metaKey ||
              keyEvent.shiftKey ||
              !["ArrowLeft", "ArrowRight"].includes(keyEvent.key)
            )
              return;
            event.preventDefault();
            if (!keyEvent.repeat)
              void decide(keyEvent.key === "ArrowRight" ? "keep" : "skip");
          },
        }
      : {};

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.toolbar}>
        <Button
          label="Previous pick"
          icon="chevron-back"
          iconOnly
          variant="quiet"
          disabled={selected === 0 || working}
          onPress={() => onSelect(selected - 1)}
        />
        <Copy
          kind="small"
          style={{ color: c.secondary }}
          accessibilityLiveRegion="polite"
        >
          {reviewed === titles.length
            ? "All picks reviewed"
            : "Pick " + (selected + 1) + " of " + titles.length}
        </Copy>
        <Button
          label="Next pick"
          icon="chevron-forward"
          iconOnly
          variant="quiet"
          disabled={selected === titles.length - 1 || working}
          onPress={() => onSelect(selected + 1)}
        />
      </View>

      <View style={{ width, alignSelf: "center" }}>
        {next ? (
          <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.back, { backgroundColor: c.raised }, behind]}
          >
            <Artwork title={next} width={width} decorative />
          </Animated.View>
        ) : null}
        <GestureDetector gesture={pan} touchAction="pan-y">
          <Animated.View style={[styles.front, slide]}>
            <View
              {...keyboard}
              tabIndex={Platform.OS === "web" ? 0 : undefined}
              accessible
              accessibilityRole="image"
              accessibilityLabel={"Review " + title.title}
              accessibilityHint="Swipe right to save, or left to skip. On a keyboard, use the arrow keys."
            >
              <Artwork title={title} width={width} decorative />
            </View>
            <Animated.View
              pointerEvents="none"
              aria-hidden
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.stamp,
                { left: 12, backgroundColor: "#153627" },
                approve,
              ]}
            >
              <Ionicons name="checkmark" size={18} color="#D4F6DB" />
              <Copy
                kind="small"
                style={{ color: "#D4F6DB", fontWeight: "700" }}
              >
                Save
              </Copy>
            </Animated.View>
            <Animated.View
              pointerEvents="none"
              aria-hidden
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.stamp,
                { right: 12, backgroundColor: "#5A272D" },
                reject,
              ]}
            >
              <Ionicons name="close" size={18} color="#FFDFDF" />
              <Copy
                kind="small"
                style={{ color: "#FFDFDF", fontWeight: "700" }}
              >
                Skip
              </Copy>
            </Animated.View>
          </Animated.View>
        </GestureDetector>
      </View>

      <View style={{ alignItems: "center", gap: 4 }}>
        <Copy
          kind="title"
          accessibilityRole="header"
          style={{ textAlign: "center" }}
        >
          {title.title}
        </Copy>
        <Copy kind="small" style={{ color: c.secondary, textAlign: "center" }}>
          {[
            title.year,
            title.type === "series" ? "TV series" : title.type,
            title.runtime ? title.runtime + " min" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Copy>
      </View>
      <View
        style={[styles.toolbar, { flexWrap: "wrap", justifyContent: "center" }]}
      >
        {decision ? (
          <Copy
            kind="small"
            accessibilityLiveRegion="polite"
            style={{ color: decision === "keep" ? c.mint : c.secondary }}
          >
            {decision === "keep" ? "In your library" : "Skipped"}
          </Copy>
        ) : (
          <>
            <Button
              label="Skip pick"
              icon="close"
              variant="secondary"
              disabled={working || disabled}
              onPress={() => void decide("skip")}
            />
            <Button
              label={saved(title) ? "Keep pick" : "Save pick"}
              icon="bookmark-outline"
              disabled={disabled}
              loading={working}
              onPress={() => void decide("keep")}
            />
          </>
        )}
        <Button
          label="Details"
          icon="arrow-forward"
          variant="quiet"
          disabled={working}
          onPress={() => openTitle(title)}
        />
      </View>
      {title.why ? (
        <Copy style={{ color: c.secondary }}>{title.why}</Copy>
      ) : null}
      {titles.length > 1 ? (
        <View
          style={[
            styles.toolbar,
            { justifyContent: "center", flexWrap: "wrap" },
          ]}
        >
          {titles.map((pick, index) => (
            <Pressable
              key={pick.recId || pick.id}
              accessibilityRole="button"
              accessibilityLabel={"Pick " + (index + 1) + ": " + pick.title}
              accessibilityState={{
                selected: index === selected,
                disabled: working,
              }}
              disabled={working}
              onPress={() => onSelect(index)}
              style={[
                styles.pick,
                {
                  backgroundColor:
                    index === selected ? c.accentContainer : c.surface,
                },
              ]}
            >
              <Copy
                kind="small"
                style={{
                  color: index === selected ? c.onAccentContainer : c.secondary,
                }}
              >
                {index + 1}
              </Copy>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  front: { borderRadius: 12, overflow: "hidden" },
  back: {
    ...StyleSheet.absoluteFill,
    borderRadius: 12,
    overflow: "hidden",
    opacity: 0.66,
  },
  stamp: {
    position: "absolute",
    top: 12,
    borderRadius: 8,
    padding: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  pick: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
