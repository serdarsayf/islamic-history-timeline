import { useCallback, useSyncExternalStore } from "react";
import { normalizeTimelineTags } from "../lib/timeline/tags";
import { defaultTimelineTags } from "../lib/timeline/defaultData";
import { createPersistQueue } from "../lib/timeline/persistQueue";
import type { TimelineTag } from "../lib/timeline/types";
import {
  ACTIVE_TIMELINE_PROFILE_KEY,
  DEFAULT_TIMELINE_PROFILE_ID,
  getActiveTimelineProfileId,
  getTimelineProfileTagsKey,
  TIMELINE_PROFILES_CHANGED_EVENT,
} from "../lib/timeline/profiles";

const updateEvent = "timeline-tags-updated";
const legacyStorageKey = "timeline-tags";
const caches = new Map<string, { raw: string | null; tags: TimelineTag[] | null }>();
const persistQueues = new Map<string, ReturnType<typeof createPersistQueue<TimelineTag[]>>>();

function getCache(storageKey: string) {
  let cache = caches.get(storageKey);
  if (!cache) {
    cache = { raw: null, tags: null };
    caches.set(storageKey, cache);
  }
  return cache;
}

function getPersistQueue(storageKey: string) {
  let queue = persistQueues.get(storageKey);
  if (!queue) {
    queue = createPersistQueue<TimelineTag[]>({
      key: storageKey,
      label: "timeline tags",
      onWritten(raw, tags) {
        const cache = getCache(storageKey);
        cache.raw = raw;
        cache.tags = tags;
      },
    });
    persistQueues.set(storageKey, queue);
  }
  return queue;
}

function readTags(profileId: string) {
  const storageKey = getTimelineProfileTagsKey(profileId);
  const cache = getCache(storageKey);
  const persistQueue = getPersistQueue(storageKey);
  if (persistQueue.hasPending() && cache.tags !== null) return cache.tags;
  try {
    const stored = window.localStorage.getItem(storageKey) ??
      (profileId === DEFAULT_TIMELINE_PROFILE_ID ? window.localStorage.getItem(legacyStorageKey) : null);
    if (stored === cache.raw && cache.tags) return cache.tags;
    cache.raw = stored;
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    cache.tags = Array.isArray(parsed)
      ? normalizeTimelineTags(parsed)
      : defaultTimelineTags;
  } catch {
    cache.raw = null;
    cache.tags = defaultTimelineTags;
  }
  return cache.tags;
}

function subscribe(profileId: string, onChange: () => void) {
  const storageKey = getTimelineProfileTagsKey(profileId);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === storageKey || (profileId === DEFAULT_TIMELINE_PROFILE_ID && event.key === legacyStorageKey)) {
      const cache = getCache(storageKey);
      if (!getPersistQueue(storageKey).hasPending()) {
        cache.raw = null;
        cache.tags = null;
      }
      onChange();
    } else if (event.key === ACTIVE_TIMELINE_PROFILE_KEY) {
      onChange();
    }
  };
  const handleUpdate = () => {
    onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(`${updateEvent}:${profileId}`, handleUpdate);
  window.addEventListener(TIMELINE_PROFILES_CHANGED_EVENT, handleUpdate);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(`${updateEvent}:${profileId}`, handleUpdate);
    window.removeEventListener(TIMELINE_PROFILES_CHANGED_EVENT, handleUpdate);
  };
}

export function useTimelineTags(profileId = getActiveTimelineProfileId()) {
  const tags = useSyncExternalStore(
    (onChange) => subscribe(profileId, onChange),
    () => readTags(profileId),
    () => defaultTimelineTags
  );

  const setTags = useCallback((update: TimelineTag[] | ((tags: TimelineTag[]) => TimelineTag[])) => {
    const nextTags = normalizeTimelineTags(
      typeof update === "function" ? update(tags) : update
    );
    const storageKey = getTimelineProfileTagsKey(profileId);
    getCache(storageKey).tags = nextTags;
    getPersistQueue(storageKey).schedule(nextTags);
    window.dispatchEvent(new Event(`${updateEvent}:${profileId}`));
  }, [tags, profileId]);

  return [tags, setTags] as const;
}
