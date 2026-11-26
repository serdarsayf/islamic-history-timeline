import assert from "node:assert/strict";
import test from "node:test";
import { initialItems } from "./data";
import type { TimelineTag } from "./types";
import {
  ACTIVE_TIMELINE_PROFILE_KEY,
  createTimelineProfile,
  DEFAULT_TIMELINE_PROFILE_ID,
  getActiveTimelineProfileId,
  getTimelineProfileItemsKey,
  getTimelineProfileTagsKey,
  getTimelineProfilesSnapshot,
  renameTimelineProfile,
  replaceTimelineProfile,
  setActiveTimelineProfile,
} from "./profiles";

function stubWindow(initial: Record<string, string>) {
  const values = new Map(Object.entries(initial));
  const target = new EventTarget() as EventTarget & { localStorage: unknown };
  target.localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  (globalThis as { window?: unknown }).window = target;
  return values;
}

test("profiles migrate old storage and keep imported data independent", () => {
  const legacyItems = JSON.stringify([{ id: 1, title: "Legacy" }]);
  const legacyTags = JSON.stringify([{ name: "Legacy tag" }]);
  const storage = stubWindow({
    "timeline-items": legacyItems,
    "timeline-tags": legacyTags,
  });

  const profiles = getTimelineProfilesSnapshot();
  assert.deepEqual(profiles, [{ id: DEFAULT_TIMELINE_PROFILE_ID, name: "Default" }]);
  assert.equal(storage.get(getTimelineProfileItemsKey(DEFAULT_TIMELINE_PROFILE_ID)), legacyItems);
  assert.equal(storage.get(getTimelineProfileTagsKey(DEFAULT_TIMELINE_PROFILE_ID)), legacyTags);

  const importedItems = [{ ...initialItems[0], id: 2, title: "Imported" }];
  const importedTags: TimelineTag[] = [{ name: "Imported tag", color: "#123456" }];
  const imported = createTimelineProfile("events.csv", importedItems, importedTags);

  assert.equal(imported.name, "events.csv");
  assert.equal(getActiveTimelineProfileId(), imported.id);
  assert.deepEqual(JSON.parse(storage.get(getTimelineProfileItemsKey(imported.id))!), importedItems);
  assert.deepEqual(JSON.parse(storage.get(getTimelineProfileTagsKey(imported.id))!), importedTags);
  assert.equal(storage.get(getTimelineProfileItemsKey(DEFAULT_TIMELINE_PROFILE_ID)), legacyItems);
  const defaultProfile = profiles[0];
  setActiveTimelineProfile(defaultProfile.id);
  assert.equal(getActiveTimelineProfileId(), DEFAULT_TIMELINE_PROFILE_ID);
  setActiveTimelineProfile(imported.id);
  assert.deepEqual(JSON.parse(storage.get(getTimelineProfileItemsKey(imported.id))!), importedItems);
  assert.equal(storage.get(ACTIVE_TIMELINE_PROFILE_KEY), imported.id);

  const replacementItems = [{ ...initialItems[0], id: 3, title: "Replacement" }];
  const replacementTags: TimelineTag[] = [{ name: "Replacement tag", color: "#654321" }];
  replaceTimelineProfile(imported.id, replacementItems, replacementTags);
  assert.deepEqual(JSON.parse(storage.get(getTimelineProfileItemsKey(imported.id))!), replacementItems);
  assert.deepEqual(JSON.parse(storage.get(getTimelineProfileTagsKey(imported.id))!), replacementTags);
  assert.equal(storage.get(ACTIVE_TIMELINE_PROFILE_KEY), imported.id);
  assert.equal(storage.get(getTimelineProfileItemsKey(DEFAULT_TIMELINE_PROFILE_ID)), legacyItems);

  renameTimelineProfile(imported.id, "Renamed import");
  assert.equal(getTimelineProfilesSnapshot().find((profile) => profile.id === imported.id)?.name, "Renamed import");

  renameTimelineProfile(DEFAULT_TIMELINE_PROFILE_ID, "Primary timeline");
  assert.equal(getTimelineProfilesSnapshot()[0].name, "Primary timeline");

  renameTimelineProfile(imported.id, "Primary timeline");
  assert.equal(getTimelineProfilesSnapshot().find((profile) => profile.id === imported.id)?.name, "Primary timeline (2)");
});
