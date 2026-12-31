import { supabase } from "./supabase";
import { createClient } from "@supabase/supabase-js";
import { config } from "./config";
import { account } from "../core/shared";
import { membershipPatch } from "../core/safety";
import { validDay } from "../core/dates";
import type { Episode, MediaType, Title, WatchEvent } from "../core/types";

const JOIN = "*,title:titles!inner(*)";
export async function assertAccount(id: string) {
  const { data, error } = await supabase.auth.getSession();
  if (error || data.session?.user.id !== id)
    throw new Error("Your account changed. Please try again.");
  return data.session;
}
async function writeClient(userId: string) {
  const session = await assertAccount(userId);
  // Pin the request to the initiating account even if sign-out/sign-in happens
  // between the identity check and the HTTP dispatch. No new token is persisted.
  return createClient(config.supabaseUrl, config.publishableKey, {
    accessToken: async () => session.access_token,
  });
}
export async function loadLibrary(
  userId: string,
  signal?: AbortSignal,
): Promise<Title[]> {
  const rows: unknown[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase
      .from("user_titles")
      .select(JOIN)
      .eq("user_id", userId)
      .order("id")
      .range(offset, offset + 499)
      .abortSignal(signal || new AbortController().signal);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 500) break;
  }
  return account.fromRows(rows);
}
const EVENT_FIELDS =
  "id,user_title_id,season_number,episode_number,watched_at,media_type,event_type,runtime_minutes,chapter_number,page_number,reading_start";
type EventRow = {
  id: string;
  user_title_id: string;
  season_number: number | null;
  episode_number: number | null;
  watched_at: string;
  media_type: MediaType;
  event_type: string;
  runtime_minutes: number | null;
  chapter_number: number | null;
  page_number: number | null;
  reading_start: number | null;
};
const eventFromRow = (row: EventRow): WatchEvent => ({
  id: row.id,
  titleId: row.user_title_id,
  season: row.season_number,
  episode: row.episode_number,
  watchedAt: row.watched_at,
  mediaType: row.media_type,
  eventType: row.event_type,
  runtimeMinutes: row.runtime_minutes,
  chapter: row.chapter_number,
  page: row.page_number,
  readingStart: row.reading_start,
});

export type ActivityFilter = "all" | "watch" | "read" | MediaType;
export type ActivityCursor = Pick<WatchEvent, "watchedAt" | "id">;
export type ActivityRange = { start: string; end: string };
export const WATCH_TYPES = ["movie", "series", "anime"] as const;
export const READ_TYPES = ["book", "manga", "manhwa"] as const;
const ACTIVITY_EVENTS = [
  "movie_watched",
  "episode_watched",
  "rewatch",
  "chapter_read",
  "pages_read",
] as const;

export async function loadActivityPage(
  userId: string,
  filter: ActivityFilter,
  cursor: ActivityCursor | null,
  signal?: AbortSignal,
  limit = 40,
  range?: ActivityRange,
): Promise<{ items: WatchEvent[]; nextCursor?: ActivityCursor }> {
  let request = supabase
    .from("watch_events")
    .select(EVENT_FIELDS)
    .eq("user_id", userId)
    .in("event_type", ACTIVITY_EVENTS)
    .order("watched_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (filter === "watch") request = request.in("media_type", WATCH_TYPES);
  else if (filter === "read") request = request.in("media_type", READ_TYPES);
  else if (filter !== "all") request = request.eq("media_type", filter);
  if (range)
    request = request
      .gte("watched_at", range.start)
      .lt("watched_at", range.end);
  if (cursor) {
    const timestamp = new Date(cursor.watchedAt);
    if (
      Number.isNaN(timestamp.valueOf()) ||
      !/^[a-f0-9-]{36}$/i.test(cursor.id)
    )
      throw new Error("Invalid activity cursor.");
    // Keep PostgreSQL's timestamp precision across equal-time page boundaries.
    const value = cursor.watchedAt;
    if (!/^[0-9T:.+Z-]+$/.test(value))
      throw new Error("Invalid activity timestamp.");
    request = request.or(
      `watched_at.lt.${value},and(watched_at.eq.${value},id.lt.${cursor.id})`,
    );
  }
  if (signal) request = request.abortSignal(signal);
  const { data, error } = await request;
  if (error) throw error;
  const items = data.slice(0, limit).map(eventFromRow);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      data.length > limit && last
        ? { watchedAt: last.watchedAt, id: last.id }
        : undefined,
  };
}

export async function loadEvents(
  userId: string,
  signal?: AbortSignal,
  range?: ActivityRange,
): Promise<WatchEvent[]> {
  const rows: WatchEvent[] = [];
  let cursor: ActivityCursor | null = null;
  do {
    const page = await loadActivityPage(
      userId,
      "all",
      cursor,
      signal,
      500,
      range,
    );
    rows.push(...page.items);
    cursor = page.nextCursor ?? null;
  } while (cursor);
  return rows;
}

export async function changeActivityDate(
  eventId: string,
  day: string,
  userId: string,
) {
  if (!validDay(day)) throw new Error("Enter a valid date as YYYY-MM-DD.");
  const client = await writeClient(userId);
  const { error } = await client
    .from("watch_events")
    .update({ watched_at: new Date(`${day}T12:00:00`).toISOString() })
    .eq("id", eventId)
    .eq("user_id", userId)
    .select("id")
    .single();
  if (error) throw error;
}

export async function recordReadingProgress(
  userId: string,
  title: Title,
  cursor: number,
  requestId: string,
  complete = false,
) {
  if (!Number.isInteger(cursor) || cursor < 0 || cursor > 1000000)
    throw new Error("Enter a whole progress number between 0 and 1,000,000.");
  const client = await writeClient(userId);
  const args = {
    p_user_title_id: title.id,
    p_request_id: requestId,
    p_complete: complete,
  };
  const isBook = title.type === "book";
  const { error } = await client.rpc(
    isBook ? "record_page_progress" : "record_chapter_progress",
    isBook ? { ...args, p_page: cursor } : { ...args, p_chapter: cursor },
  );
  if (error) throw error;
}
export async function addTitle(t: Title, userId: string) {
  const client = await writeClient(userId);
  const { data, error } = await client.rpc("add_my_title", {
    p_entry: account.toSyncEntry(t),
  });
  if (error) {
    if (error.code === "PGRST202")
      throw new Error(
        "Saving needs the mobile database migration. Your library has not been changed.",
      );
    throw error;
  }
  return data as string;
}
export async function patchTitle(
  id: string,
  patch: Partial<Title>,
  userId: string,
) {
  const client = await writeClient(userId);
  const { data, error } = await client
    .from("user_titles")
    .update({
      ...membershipPatch(patch),
      last_interaction_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", userId)
    .select("id")
    .single();
  if (error) throw error;
  if (!data) throw new Error("This title is no longer in your library.");
}
export async function removeTitle(id: string, userId: string) {
  const client = await writeClient(userId);
  const { error } = await client
    .from("user_titles")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw error;
}
export async function watchTitle(
  args: {
    id: string;
    entries: Partial<Episode>[];
    action: "watch" | "unwatch" | "rewatch";
    requestId: string;
    baseline: string[];
  },
  userId: string,
) {
  const client = await writeClient(userId);
  const { error } = await client.rpc("apply_watch_action", {
    p_user_title_id: args.id,
    p_entries: args.entries,
    p_action: args.action,
    p_request_id: args.requestId,
    p_watched_at: new Date().toISOString(),
    p_baseline: args.baseline,
  });
  if (error) throw error;
}
