import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  onlineManager,
} from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import type { MediaType } from "../core/types";
import { supabase } from "../services/supabase";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 120000,
      gcTime: 600000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: { retry: false },
  },
});
export const interestCategories = [
  "movie",
  "series",
  "anime",
  "manga",
  "manhwa",
] as const;

interface Preferences {
  onboarded: boolean;
  appearance: "dark" | "light" | "system";
  haptics: boolean;
  useRatings: boolean;
  useHistory: boolean;
  contentCategories: MediaType[];
}
const defaults: Preferences = {
  onboarded: false,
  appearance: "dark",
  haptics: true,
  useRatings: false,
  useHistory: false,
  contentCategories: ["movie", "series"],
};
const Context = createContext<{
  session: Session | null;
  ready: boolean;
  authReady: boolean;
  authError: string;
  preferences: Preferences;
  setPreferences: (patch: Partial<Preferences>) => Promise<void>;
}>({
  session: null,
  ready: false,
  authReady: false,
  authError: "",
  preferences: defaults,
  setPreferences: async () => {},
});
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [preferences, setPrefs] = useState(defaults);
  const preferencesRef = useRef(defaults);
  const ownerRef = useRef<string | undefined>(undefined);
  const historyChoices = useRef<Record<string, boolean>>({});
  const settingsQueue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    let active = true;
    let authEvents = 0;
    const apply = (next: Session | null) => {
      if (!active) return;
      const owner = next?.user.id;
      if (ownerRef.current !== owner) {
        const privateQuery = {
          predicate: ({ queryKey }: { queryKey: readonly unknown[] }) =>
            [
              "library",
              "events",
              "activity",
              "dated-guides",
              "title-seed",
              "title",
              "episodes",
              "related",
            ].includes(String(queryKey[0])),
        };
        void queryClient.cancelQueries(privateQuery);
        queryClient.removeQueries(privateQuery);
        ownerRef.current = owner;
        const updated = {
          ...preferencesRef.current,
          useHistory: owner ? historyChoices.current[owner] === true : false,
        };
        preferencesRef.current = updated;
        setPrefs(updated);
      }
      setSession(next);
      setAuthReady(true);
    };
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === "INITIAL_SESSION" && !next) return;
      authEvents++;
      setAuthError("");
      apply(next);
    });
    const initialAuthEvents = authEvents;
    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active || authEvents !== initialAuthEvents) return;
        if (error)
          setAuthError(
            "Your saved session could not be restored. Sign in again.",
          );
        apply(data.session);
      })
      .catch(() => {
        if (!active || authEvents !== initialAuthEvents) return;
        setAuthError(
          "Your saved session could not be restored. Sign in again.",
        );
        apply(null);
      });
    void AsyncStorage.getItem("reel.mobile.preferences.v1")
      .then((raw) => {
        if (!raw || !active) return;
        const saved = JSON.parse(raw);
        const owner = ownerRef.current;
        historyChoices.current =
          saved.historyChoices && typeof saved.historyChoices === "object"
            ? saved.historyChoices
            : {};
        const next: Preferences = {
          onboarded: saved.onboarded === true,
          appearance: ["dark", "light", "system"].includes(saved.appearance)
            ? saved.appearance
            : defaults.appearance,
          haptics:
            typeof saved.haptics === "boolean"
              ? saved.haptics
              : defaults.haptics,
          useRatings: saved.useRatings === true,
          useHistory: owner ? historyChoices.current[owner] === true : false,
          contentCategories: Array.isArray(saved.contentCategories)
            ? interestCategories.filter((category) =>
                saved.contentCategories.includes(category),
              )
            : defaults.contentCategories,
        };
        if (!next.contentCategories.length)
          next.contentCategories = defaults.contentCategories;
        preferencesRef.current = next;
        setPrefs(next);
      })
      .catch(() => {
        // Device preferences can be recovered independently of authentication.
      })
      .finally(() => {
        if (active) setReady(true);
      });
    if (AppState.currentState === "active") supabase.auth.startAutoRefresh();
    const listener = AppState.addEventListener("change", (state) => {
      focusManager.setFocused(state === "active");
      if (state === "active") supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    if (Platform.OS === "web") onlineManager.setOnline(true);
    return () => {
      active = false;
      subscription.unsubscribe();
      listener.remove();
      supabase.auth.stopAutoRefresh();
    };
  }, []);
  const setPreferences = useCallback((patch: Partial<Preferences>) => {
    const owner = ownerRef.current;
    const task = settingsQueue.current
      .catch(() => {})
      .then(async () => {
        const { useHistory, ...devicePatch } = patch;
        const choices = { ...historyChoices.current };
        if (owner && useHistory !== undefined) choices[owner] = useHistory;
        const next = { ...preferencesRef.current, ...devicePatch };
        const saved = {
          onboarded: next.onboarded,
          appearance: next.appearance,
          haptics: next.haptics,
          useRatings: next.useRatings,
          contentCategories: next.contentCategories,
          historyChoices: choices,
        };
        await AsyncStorage.setItem(
          "reel.mobile.preferences.v1",
          JSON.stringify(saved),
        );
        historyChoices.current = choices;
        const currentOwner = ownerRef.current;
        const updated = {
          ...next,
          useHistory: currentOwner ? choices[currentOwner] === true : false,
        };
        preferencesRef.current = updated;
        setPrefs(updated);
      });
    settingsQueue.current = task;
    return task;
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <Context.Provider
        value={{
          session,
          ready,
          authReady,
          authError,
          preferences,
          setPreferences,
        }}
      >
        {children}
      </Context.Provider>
    </QueryClientProvider>
  );
}
export const useApp = () => useContext(Context);
