import type { TimelineItem } from "./types";
import type { HistoricalDate } from "../timeline";
import { isCalendarEra, isChronologicalRange, isPositiveWholeYear } from "./validation";
import { pruneTeacherIds } from "./lineage";
import { createPersistQueue } from "./persistQueue";
import {
  ACTIVE_TIMELINE_PROFILE_KEY,
  DEFAULT_TIMELINE_PROFILE_ID,
  getActiveTimelineProfileId,
  getTimelineProfileItemsKey,
  TIMELINE_PROFILES_CHANGED_EVENT,
} from "./profiles";

export { onPersistError } from "./persistQueue";

const legacyStorageKey = "timeline-items";
const storageEvent = "timeline-items-updated";
const caches = new Map<string, { raw: string | null; items: TimelineItem[] | null }>();
const persistQueues = new Map<string, ReturnType<typeof createPersistQueue<TimelineItem[]>>>();

function getCache(storageKey: string) {
  let cache = caches.get(storageKey);
  if (!cache) {
    cache = { raw: null, items: null };
    caches.set(storageKey, cache);
  }
  return cache;
}

function getPersistQueue(storageKey: string) {
  let queue = persistQueues.get(storageKey);
  if (!queue) {
    queue = createPersistQueue<TimelineItem[]>({
      key: storageKey,
      label: "timeline items",
      onWritten(raw, items) {
        const cache = getCache(storageKey);
        cache.raw = raw;
        cache.items = items;
      },
    });
    persistQueues.set(storageKey, queue);
  }
  return queue;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeStoredDate(value: unknown): HistoricalDate | null {
  if (!isRecord(value) || !isPositiveWholeYear(value.year) || !isCalendarEra(value.era)) {
    return null;
  }

  const month = value.month;
  const day = value.day;
  if (month !== undefined && (!Number.isSafeInteger(month) || Number(month) < 1 || Number(month) > 12)) {
    return null;
  }
  if (
    day !== undefined &&
    (!Number.isSafeInteger(day) || Number(day) < 1 || Number(day) > 31 || month === undefined)
  ) {
    return null;
  }

  return {
    year: value.year,
    era: value.era,
    ...(month === undefined ? {} : { month: Number(month) }),
    ...(day === undefined ? {} : { day: Number(day) }),
    ...(value.approximate === true ? { approximate: true } : {}),
  };
}

function normalizeStoredItem(value: unknown): TimelineItem | null {
  if (
    !isRecord(value) ||
    !Number.isSafeInteger(value.id) ||
    Number(value.id) <= 0 ||
    (value.type !== "event" && value.type !== "period") ||
    typeof value.title !== "string" ||
    !value.title.trim() ||
    (value.position !== "above" && value.position !== "below")
  ) {
    return null;
  }

  const startDate = normalizeStoredDate(value.startDate);
  if (!startDate) return null;

  const endDate = value.endDate === undefined
    ? undefined
    : normalizeStoredDate(value.endDate);
  if (value.type === "period" && (!endDate || !isChronologicalRange(
    startDate.year,
    startDate.era,
    endDate.year,
    endDate.era
  ))) {
    return null;
  }

  return {
    id: Number(value.id),
    type: value.type,
    title: value.title.trim(),
    ...(typeof value.fullName === "string" ? { fullName: value.fullName } : {}),
    description: typeof value.description === "string" ? value.description : "",
    ...(typeof value.works === "string" ? { works: value.works } : {}),
    color: typeof value.color === "string" ? value.color : "#ddd",
    textColor: typeof value.textColor === "string" ? value.textColor : "#ffffff",
    tags: Array.isArray(value.tags)
      ? value.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0)
      : [],
    ...(Array.isArray(value.teacherIds)
      ? { teacherIds: value.teacherIds.filter((id): id is number => Number.isSafeInteger(id) && id > 0) }
      : {}),
    ...(Array.isArray(value.grandTeacherIds)
      ? { grandTeacherIds: value.grandTeacherIds.filter((id): id is number => Number.isSafeInteger(id) && id > 0) }
      : {}),
    startDate,
    ...(endDate ? { endDate } : {}),
    position: value.position,
  };
}

export function normalizeStoredItems(value: unknown, fallback: TimelineItem[]) {
  if (!Array.isArray(value)) return fallback;

  const seenIds = new Set<number>();
  return pruneTeacherIds(value.flatMap((candidate): TimelineItem[] => {
    const item = normalizeStoredItem(candidate);
    if (!item || seenIds.has(item.id)) return [];
    seenIds.add(item.id);
    return [item];
  }));
}

export function parseStoredItems(stored: string | null, fallback: TimelineItem[]) {
  if (stored === null) return fallback;
  try {
    return normalizeStoredItems(JSON.parse(stored), fallback);
  } catch {
    return fallback;
  }
}

export function readStoredItems(fallback: TimelineItem[], profileId = getActiveTimelineProfileId()) {
  if (typeof window === "undefined") return fallback;
  const storageKey = getTimelineProfileItemsKey(profileId);
  const cache = getCache(storageKey);
  const persistQueue = getPersistQueue(storageKey);
  if (persistQueue.hasPending() && cache.items !== null) return cache.items;

  try {
    const stored = window.localStorage.getItem(storageKey) ??
      (profileId === DEFAULT_TIMELINE_PROFILE_ID ? window.localStorage.getItem(legacyStorageKey) : null);
    if (stored === cache.raw && cache.items) {
      return cache.items;
    }

    cache.raw = stored;
    cache.items = parseStoredItems(stored, fallback);

    return cache.items;
  } catch {
    cache.raw = null;
    cache.items = null;
    return fallback;
  }
}

export function writeStoredItems(items: TimelineItem[], profileId = getActiveTimelineProfileId()) {
  const storageKey = getTimelineProfileItemsKey(profileId);
  getCache(storageKey).items = items;
  getPersistQueue(storageKey).schedule(items);
  window.dispatchEvent(new Event(`${storageEvent}:${profileId}`));
}

export function subscribeToStoredItems(profileId: string, onChange: () => void) {
  const storageKey = getTimelineProfileItemsKey(profileId);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === storageKey || (profileId === DEFAULT_TIMELINE_PROFILE_ID && event.key === legacyStorageKey)) {
      const cache = getCache(storageKey);
      if (!getPersistQueue(storageKey).hasPending()) {
        cache.raw = null;
        cache.items = null;
      }
      onChange();
    } else if (event.key === ACTIVE_TIMELINE_PROFILE_KEY) {
      onChange();
    }
  };
  const handleTimelineUpdate = () => {
    onChange();
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(`${storageEvent}:${profileId}`, handleTimelineUpdate);
  window.addEventListener(TIMELINE_PROFILES_CHANGED_EVENT, handleTimelineUpdate);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(`${storageEvent}:${profileId}`, handleTimelineUpdate);
    window.removeEventListener(TIMELINE_PROFILES_CHANGED_EVENT, handleTimelineUpdate);
  };
}
