import { useCallback, useSyncExternalStore } from "react";
import { defaultTimelineItems } from "../lib/timeline/defaultData";
import {
  readStoredItems,
  subscribeToStoredItems,
  writeStoredItems,
} from "../lib/timeline/storage";
import type { TimelineItem } from "../lib/timeline/types";

export function useTimelineItems(profileId: string) {
  const items = useSyncExternalStore(
    (onChange) => subscribeToStoredItems(profileId, onChange),
    () => readStoredItems(defaultTimelineItems, profileId),
     () => defaultTimelineItems
  );

  // Stable across renders: reads the latest items itself instead of
  // closing over `items`, so effects depending on it never re-fire
  // just because the array reference changed.
  const setItems = useCallback(
    (update: TimelineItem[] | ((items: TimelineItem[]) => TimelineItem[])) => {
      const currentItems = readStoredItems(defaultTimelineItems, profileId);
      const nextItems = typeof update === "function" ? update(currentItems) : update;
      writeStoredItems(nextItems, profileId);
    },
    [profileId]
  );

  return [items, setItems] as const;
}
