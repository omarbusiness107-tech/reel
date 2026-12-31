import { localDay } from "./dates";
import { isReading, type WatchEvent } from "./types";
export { isReading } from "./types";

export function readingRange(event: WatchEvent) {
  const end = event.mediaType === "book" ? event.page : event.chapter;
  const start = event.readingStart ?? end;
  return start && end && start > 0 && end >= start ? { start, end } : null;
}

export function activityLabel(event: WatchEvent) {
  if (isReading(event.mediaType)) {
    const range = readingRange(event);
    if (!range) return "Reading progress";
    const unit = event.mediaType === "book" ? "page" : "chapter";
    return range.start === range.end
      ? `Read ${unit} ${range.end}`
      : `Read ${unit}s ${range.start}–${range.end}`;
  }
  if (
    (event.mediaType === "series" || event.mediaType === "anime") &&
    typeof event.season === "number" &&
    event.season > 0 &&
    typeof event.episode === "number" &&
    event.episode > 0
  ) {
    return `S${event.season} E${event.episode} · ${event.eventType === "rewatch" ? "Rewatched" : "Watched"}`;
  }
  return event.eventType === "rewatch" ? "Rewatched" : "Watched";
}

export function readingTotals(events: WatchEvent[]) {
  let sessions = 0;
  let chapters = 0;
  let pages = 0;
  for (const event of events) {
    if (event.eventType !== "chapter_read" && event.eventType !== "pages_read")
      continue;
    sessions++;
    const range = readingRange(event);
    if (!range) continue;
    const amount = range.end - range.start + 1;
    if (event.eventType === "pages_read") pages += amount;
    else chapters += amount;
  }
  return { sessions, chapters, pages };
}

export function eventDay(event: WatchEvent) {
  return localDay(event.watchedAt);
}
