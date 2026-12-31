import React, { useEffect, useMemo, useRef } from "react";
import { Platform, View } from "react-native";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import { AppProvider, useApp } from "../src/providers/AppProvider";
import { useTheme, dark } from "../src/theme";

if (Platform.OS !== "web") {
  void SplashScreen.preventAutoHideAsync().catch(() => {
    // Some development hosts own their splash screen.
  });
}

function Routes() {
  const { ready, preferences } = useApp();
  const c = useTheme();
  const reduced = useReducedMotion();
  const isDark = c.bg === dark.bg;
  const splashHidden = useRef(false);
  const navigationTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: c.accent,
        background: c.bg,
        card: c.surface,
        text: c.text,
        border: c.line,
        notification: c.accent,
      },
    };
  }, [c, isDark]);

  useEffect(() => {
    if (ready) void SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [ready, c.bg]);

  if (!ready) return null;

  function onFirstLayout() {
    if (splashHidden.current || Platform.OS === "web") return;
    splashHidden.current = true;
    SplashScreen.hide();
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} onLayout={onFirstLayout}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <ThemeProvider value={navigationTheme}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: c.bg },
            animation: reduced ? "none" : "default",
          }}
        >
          <Stack.Protected guard={preferences.onboarded} redirectTo="/onboarding">
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="title/[id]" />
            <Stack.Screen name="person/[id]" />
            <Stack.Screen name="activity" />
            <Stack.Screen name="calendar" />
            <Stack.Screen name="stats" />
          </Stack.Protected>
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="auth/index" options={{ presentation: "modal" }} />
          <Stack.Screen name="auth/callback" />
        </Stack>
      </ThemeProvider>
    </View>
  );
}
export default function Root() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: dark.bg }}>
      <AppProvider>
        <Routes />
      </AppProvider>
    </GestureHandlerRootView>
  );
}
