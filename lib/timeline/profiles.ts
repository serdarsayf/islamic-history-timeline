import { useSyncExternalStore } from "react";
import type { TimelineItem, TimelineTag } from "./types";

export type TimelineProfile = {
  id: string;
  name: string;
};

export const DEFAULT_TIMELINE_PROFILE_ID = "default";
export const TIMELINE_PROFILES_CHANGED_EVENT = "timeline-profiles-changed";
export const TIMELINE_PROFILES_KEY = "timeline-profiles";
export const ACTIVE_TIMELINE_PROFILE_KEY = "timeline-active-profile";

const legacyItemsKey = "timeline-items";
const legacyTagsKey = "timeline-tags";
const defaultProfile: TimelineProfile = {
  id: DEFAULT_TIMELINE_PROFILE_ID,
  name: "Default",
};
const serverProfiles = [defaultProfile];
let profilesCache: TimelineProfile[] = serverProfiles;
let profilesCacheRaw: string | null | undefined;
const listeners = new Set<() => void>();

export function getTimelineProfileItemsKey(profileId: string) {
  return `timeline-profile:${profileId}:items`;
}

export function getTimelineProfileTagsKey(profileId: string) {
  return `timeline-profile:${profileId}:tags`;
}

function migrateLegacyStorage() {
  if (typeof window === "undefined") return;
  try {
    const itemsKey = getTimelineProfileItemsKey(DEFAULT_TIMELINE_PROFILE_ID);
    const tagsKey = getTimelineProfileTagsKey(DEFAULT_TIMELINE_PROFILE_ID);
    const legacyItems = window.localStorage.getItem(legacyItemsKey);
    const legacyTags = window.localStorage.getItem(legacyTagsKey);
    if (window.localStorage.getItem(itemsKey) === null && legacyItems !== null) {
      window.localStorage.setItem(itemsKey, legacyItems);
    }
    if (window.localStorage.getItem(tagsKey) === null && legacyTags !== null) {
      window.localStorage.setItem(tagsKey, legacyTags);
    }
  } catch {
    // Leave existing legacy keys in place when storage is unavailable or full.
  }
}

export function getTimelineProfilesSnapshot(): TimelineProfile[] {
  if (typeof window === "undefined") return serverProfiles;
  migrateLegacyStorage();
  try {
    const raw = window.localStorage.getItem(TIMELINE_PROFILES_KEY);
    if (raw === profilesCacheRaw) return profilesCache;
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const loaded = Array.isArray(parsed)
      ? parsed.filter((profile): profile is TimelineProfile =>
          !!profile && typeof profile.id === "string" && typeof profile.name === "string"
        )
      : [];
    const storedDefault = loaded.find((profile) => profile.id === DEFAULT_TIMELINE_PROFILE_ID);
    profilesCache = [
      storedDefault ?? defaultProfile,
      ...loaded.filter((profile) => profile.id !== DEFAULT_TIMELINE_PROFILE_ID),
    ];
    profilesCacheRaw = raw;
  } catch {
    profilesCache = serverProfiles;
    profilesCacheRaw = null;
  }
  return profilesCache;
}

export function getActiveTimelineProfileId() {
  if (typeof window === "undefined") return DEFAULT_TIMELINE_PROFILE_ID;
  migrateLegacyStorage();
  try {
    const id = window.localStorage.getItem(ACTIVE_TIMELINE_PROFILE_KEY);
    return id && getTimelineProfilesSnapshot().some((profile) => profile.id === id)
      ? id
      : DEFAULT_TIMELINE_PROFILE_ID;
  } catch {
    return DEFAULT_TIMELINE_PROFILE_ID;
  }
}

function notifyProfilesChanged() {
  profilesCacheRaw = undefined;
  listeners.forEach((listener) => listener());
  window.dispatchEvent(new Event(TIMELINE_PROFILES_CHANGED_EVENT));
}

function subscribeToProfiles(listener: () => void) {
  listeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === TIMELINE_PROFILES_KEY || event.key === ACTIVE_TIMELINE_PROFILE_KEY) {
      profilesCacheRaw = undefined;
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(TIMELINE_PROFILES_CHANGED_EVENT, listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(TIMELINE_PROFILES_CHANGED_EVENT, listener);
  };
}

function uniqueProfileName(name: string, profiles: TimelineProfile[]) {
  const base = name.trim() || "Imported timeline";
  const used = new Set(profiles.map((profile) => profile.name.toLocaleLowerCase()));
  if (!used.has(base.toLocaleLowerCase())) return base;
  let suffix = 2;
  while (used.has(`${base} (${suffix})`.toLocaleLowerCase())) suffix += 1;
  return `${base} (${suffix})`;
}

function newProfileId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `profile-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function createTimelineProfile(
  name: string,
  items: TimelineItem[],
  tags: TimelineTag[]
) {
  const profiles = getTimelineProfilesSnapshot();
  const profile = { id: newProfileId(), name: uniqueProfileName(name, profiles) };
  window.localStorage.setItem(getTimelineProfileItemsKey(profile.id), JSON.stringify(items));
  window.localStorage.setItem(getTimelineProfileTagsKey(profile.id), JSON.stringify(tags));
  window.localStorage.setItem(TIMELINE_PROFILES_KEY, JSON.stringify([...profiles, profile]));
  window.localStorage.setItem(ACTIVE_TIMELINE_PROFILE_KEY, profile.id);
  notifyProfilesChanged();
  return profile;
}

export function replaceTimelineProfile(
  profileId: string,
  items: TimelineItem[],
  tags: TimelineTag[]
) {
  if (!getTimelineProfilesSnapshot().some((profile) => profile.id === profileId)) return;
  window.localStorage.setItem(getTimelineProfileItemsKey(profileId), JSON.stringify(items));
  window.localStorage.setItem(getTimelineProfileTagsKey(profileId), JSON.stringify(tags));
  window.localStorage.setItem(ACTIVE_TIMELINE_PROFILE_KEY, profileId);
  notifyProfilesChanged();
}

export function renameTimelineProfile(profileId: string, requestedName: string) {
  const profiles = getTimelineProfilesSnapshot();
  const existing = profiles.find((profile) => profile.id === profileId);
  if (!existing) return;

  const trimmedName = requestedName.trim();
  if (!trimmedName) return;
  const nameKey = trimmedName.toLocaleLowerCase();
  const usedByOtherProfile = profiles.some((profile) =>
    profile.id !== profileId && profile.name.toLocaleLowerCase() === nameKey
  );
  const nextName = usedByOtherProfile
    ? uniqueProfileName(trimmedName, profiles.filter((profile) => profile.id !== profileId))
    : trimmedName;
  const updatedProfiles = profiles.map((profile) =>
    profile.id === profileId ? { ...profile, name: nextName } : profile
  );
  window.localStorage.setItem(TIMELINE_PROFILES_KEY, JSON.stringify(updatedProfiles));
  notifyProfilesChanged();
}

export function setActiveTimelineProfile(profileId: string) {
  if (!getTimelineProfilesSnapshot().some((profile) => profile.id === profileId)) return;
  window.localStorage.setItem(ACTIVE_TIMELINE_PROFILE_KEY, profileId);
  notifyProfilesChanged();
}

export function useTimelineProfiles() {
  const profiles = useSyncExternalStore(
    subscribeToProfiles,
    getTimelineProfilesSnapshot,
    () => serverProfiles
  );
  const activeProfileId = useSyncExternalStore(
    subscribeToProfiles,
    getActiveTimelineProfileId,
    () => DEFAULT_TIMELINE_PROFILE_ID
  );
  return {
    profiles,
    activeProfileId,
    createProfile: createTimelineProfile,
    setActiveProfile: setActiveTimelineProfile,
  };
}
