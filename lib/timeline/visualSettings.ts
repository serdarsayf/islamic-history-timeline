import { useCallback, useSyncExternalStore } from "react";
import { getActiveTimelineProfileId } from "./profiles";

export type TimelineFontFamily = "sans" | "serif" | "mono";

export type TimelineVisualSettings = {
  fontSize: number;
  boxSize: number;
  borderWidth: number;
  fontFamily: TimelineFontFamily;
  nameWeight: 400 | 600 | 700;
};

export const DEFAULT_VISUAL_SETTINGS: TimelineVisualSettings = {
  fontSize: 20,
  boxSize: 20,
  borderWidth: 1,
  fontFamily: "sans",
  nameWeight: 600,
};

const settingsEvent = "timeline-visual-settings-updated";
const settingsCaches = new Map<string, { raw: string | null; settings: TimelineVisualSettings | null }>();

function getSettingsCache(profileId: string) {
  const storageKey = getTimelineVisualSettingsKey(profileId);
  let cache = settingsCaches.get(storageKey);
  if (!cache) {
    cache = { raw: null, settings: null };
    settingsCaches.set(storageKey, cache);
  }
  return cache;
}

export function getTimelineVisualSettingsKey(profileId: string) {
  return `timeline-profile:${profileId}:visual-settings`;
}

function clamp(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function normalizeTimelineVisualSettings(value: unknown): TimelineVisualSettings {
  if (!value || typeof value !== "object") return DEFAULT_VISUAL_SETTINGS;
  const candidate = value as Partial<TimelineVisualSettings>;
  return {
    fontSize: clamp(candidate.fontSize, 12, 28, DEFAULT_VISUAL_SETTINGS.fontSize),
    boxSize: clamp(candidate.boxSize, 14, 44, DEFAULT_VISUAL_SETTINGS.boxSize),
    borderWidth: clamp(candidate.borderWidth, 0, 4, DEFAULT_VISUAL_SETTINGS.borderWidth),
    fontFamily: candidate.fontFamily === "serif" || candidate.fontFamily === "mono"
      ? candidate.fontFamily
      : "sans",
    nameWeight: candidate.nameWeight === 400 || candidate.nameWeight === 700
      ? candidate.nameWeight
      : 600,
  };
}

export function readTimelineVisualSettings(profileId = getActiveTimelineProfileId()) {
  if (typeof window === "undefined") return DEFAULT_VISUAL_SETTINGS;
  const storageKey = getTimelineVisualSettingsKey(profileId);
  const cache = getSettingsCache(profileId);
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw === cache.raw && cache.settings) return cache.settings;
    const settings = normalizeTimelineVisualSettings(raw ? JSON.parse(raw) : null);
    cache.raw = raw;
    cache.settings = settings;
    return settings;
  } catch {
    cache.raw = null;
    cache.settings = DEFAULT_VISUAL_SETTINGS;
    return DEFAULT_VISUAL_SETTINGS;
  }
}

function subscribe(profileId: string, listener: () => void) {
  const storageKey = getTimelineVisualSettingsKey(profileId);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === storageKey) {
      const cache = getSettingsCache(profileId);
      cache.raw = null;
      cache.settings = null;
      listener();
    }
  };
  const handleUpdate = () => listener();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(`${settingsEvent}:${profileId}`, handleUpdate);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(`${settingsEvent}:${profileId}`, handleUpdate);
  };
}

export function writeTimelineVisualSettings(profileId: string, settings: TimelineVisualSettings) {
  const normalized = normalizeTimelineVisualSettings(settings);
  const storageKey = getTimelineVisualSettingsKey(profileId);
  const raw = JSON.stringify(normalized);
  window.localStorage.setItem(storageKey, raw);
  const cache = getSettingsCache(profileId);
  cache.raw = raw;
  cache.settings = normalized;
  window.dispatchEvent(new Event(`${settingsEvent}:${profileId}`));
}

export function useTimelineVisualSettings(profileId = getActiveTimelineProfileId()) {
  const settings = useSyncExternalStore(
    (listener) => subscribe(profileId, listener),
    () => readTimelineVisualSettings(profileId),
    () => DEFAULT_VISUAL_SETTINGS
  );
  const setSettings = useCallback((
    update: TimelineVisualSettings | ((current: TimelineVisualSettings) => TimelineVisualSettings)
  ) => {
    const current = readTimelineVisualSettings(profileId);
    writeTimelineVisualSettings(profileId, typeof update === "function" ? update(current) : update);
  }, [profileId]);

  return [settings, setSettings] as const;
}
