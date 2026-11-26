import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_VISUAL_SETTINGS,
  normalizeTimelineVisualSettings,
  readTimelineVisualSettings,
} from "./visualSettings";

test("visual settings stay within safe timeline bounds", () => {
  assert.deepEqual(normalizeTimelineVisualSettings({
    fontSize: 100,
    boxSize: 500,
    borderWidth: 50,
  }), {
    ...DEFAULT_VISUAL_SETTINGS,
    fontSize: 28,
    boxSize: 44,
    borderWidth: 4,
  });

  assert.deepEqual(normalizeTimelineVisualSettings({
    fontSize: 1,
    boxSize: 2,
    borderWidth: -5,
  }), {
    ...DEFAULT_VISUAL_SETTINGS,
    fontSize: 12,
    boxSize: 14,
    borderWidth: 0,
  });
});

test("visual settings return a cached snapshot", () => {
  const values = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  };

  const first = readTimelineVisualSettings("cache-test");
  const second = readTimelineVisualSettings("cache-test");
  assert.strictEqual(first, second);
});
