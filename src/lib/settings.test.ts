import { describe, expect, it } from "vitest";

import { deleteExercise } from "@/lib/library";
import { addLevel, levelNameError, levelUse, removeLevel, setLevelColour } from "@/lib/levels";
import { upgrade } from "@/lib/migrations";
import { STORAGE_KEY, THEME_KEY, TIMERS_KEY } from "@/lib/store";
import {
  EraseCancelled,
  STORAGE_QUOTA,
  eraseAll,
  eraseOutcome,
  fmtSize,
  storageUse,
  usedLine,
} from "@/lib/storage-use";
import { pageSummary } from "@/lib/summary";
import { LEGACY_LIBRARY } from "@/lib/test-fixtures";
import type { Exercise } from "@/lib/types";

const state = upgrade(LEGACY_LIBRARY);

describe("levels on Settings", () => {
  it("adds a level after every id in use, in a colour no level wears yet", () => {
    const s = addLevel(state, "  power ");
    const added = s.settings.levels[s.settings.levels.length - 1];
    expect(added).toEqual({ id: 5, name: "power", color: "brown" });
    expect(state.settings.levels).toHaveLength(5);
  });

  it("counts exercise levels when picking the next id", () => {
    const s = addLevel({ ...state, settings: { levels: [] } }, "first");
    expect(s.settings.levels[0].id).toBe(3);
  });

  it("refuses a blank or repeated name", () => {
    expect(() => addLevel(state, "  ")).toThrow("needs a name");
    expect(() => addLevel(state, "Strength")).toThrow("“Strength” is already in the list.");
  });

  it("names the problem with a new level's name before any change", () => {
    expect(levelNameError(state, "strength")).toBe("“strength” is already in the list.");
    expect(levelNameError(state, "  STRENGTH ")).toBe("“STRENGTH” is already in the list.");
    expect(levelNameError(state, "   ")).toBe("A level needs a name.");
    expect(levelNameError(state, "power")).toBeNull();
  });

  it("removes a level no exercise uses, and recolours one", () => {
    const s = removeLevel(state, 4);
    expect(s.settings.levels.map((l) => l.id)).toEqual([0, 1, 2, 3]);
    expect(s.exercises).toEqual(state.exercises);
    expect(setLevelColour(state, 2, "red").settings.levels[2].color).toBe("red");
  });

  it("moves a removed level's exercises to another, deleted ones too", () => {
    const s = removeLevel(deleteExercise(state, "r"), 2, 4);
    expect(s.settings.levels.map((l) => l.id)).toEqual([0, 1, 3, 4]);
    expect(s.exercises.map((x) => [x.id, x.level])).toEqual([
      ["p", 4],
      ["h", 1],
      ["r", 4],
    ]);
    expect(state.exercises[0].level).toBe(2);
  });

  it("moves exercises saved without a level, which count as level 0", () => {
    const { level: _none, ...bare } = state.exercises[0];
    const s = { ...state, exercises: [bare as Exercise] };
    expect(removeLevel(s, 0, 3).exercises[0].level).toBe(3);
  });

  it("keeps a level in use when no other listed level is given", () => {
    for (const to of [null, 2, 99]) expect(removeLevel(state, 2, to)).toBe(state);
    const only = { ...state, settings: { levels: [state.settings.levels[2]] } };
    expect(removeLevel(only, 2)).toBe(only);
  });

  it("removes a level only deleted exercises carry without a level to move to", () => {
    const s = ["p", "r"].reduce((cur, id) => deleteExercise(cur, id), state);
    expect(removeLevel(s, 2).settings.levels.map((l) => l.id)).toEqual([0, 1, 3, 4]);
  });

  it("counts the exercises using a level", () => {
    expect(levelUse(state, 2)).toBe(2);
    expect(levelUse(state, 4)).toBe(0);
  });
});

const fakeStorage = (items: Record<string, string>) => {
  const map = new Map(Object.entries(items));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    removeItem: (k: string) => void map.delete(k),
    map,
  };
};

describe("storage use", () => {
  it("counts the app's keys apart from the rest", () => {
    const use = storageUse(fakeStorage({ [STORAGE_KEY]: "abc", other: "12345" }));
    expect(use.app).toBe(STORAGE_KEY.length + 3);
    expect(use.all).toBe(STORAGE_KEY.length + 3 + 10);
    expect(use.free).toBe(STORAGE_QUOTA - use.all);
    expect(use.almostFull).toBe(false);
  });

  it("says nothing is saved while the app shows its seed", () => {
    const fresh = storageUse(fakeStorage({ [THEME_KEY]: "dark", other: "12345" }));
    expect(fresh.saved).toBe(false);
    expect(usedLine(fresh)).toBe("Not saved on this device yet");
    const stored = storageUse(fakeStorage({ [STORAGE_KEY]: "abc" }));
    expect(stored.saved).toBe(true);
    expect(usedLine(stored)).toBe(`${STORAGE_KEY.length + 3} B used`);
    expect(usedLine(storageUse(fakeStorage({})))).toBe("Not saved on this device yet");
  });

  it("warns past 70% of the quota", () => {
    const big = "x".repeat(Math.ceil(STORAGE_QUOTA * 0.7));
    expect(storageUse(fakeStorage({ other: big })).almostFull).toBe(true);
  });

  it("formats sizes", () => {
    expect([900, 2048, 3 * 1024 * 1024].map(fmtSize)).toEqual(["900 B", "2.0 KB", "3.0 MB"]);
  });

  it("erases only the app's keys", () => {
    const storage = fakeStorage({ [STORAGE_KEY]: "a", [TIMERS_KEY]: "b", other: "c" });
    eraseAll(storage);
    expect([...storage.map.keys()]).toEqual(["other"]);
  });

  it("resets the erase slide on cancel and reports any other error", () => {
    expect(eraseOutcome(new EraseCancelled())).toEqual({ kind: "reset" });
    expect(eraseOutcome(new Error("denied"))).toEqual({ kind: "error", description: "denied" });
    expect(eraseOutcome("boom")).toEqual({ kind: "error", description: "boom" });
  });
});

describe("page summaries", () => {
  it("says what each tab holds", () => {
    expect(pageSummary(state, "log")).toBe("1 cycle · 2 sessions");
    expect(pageSummary(state, "plan")).toBe("1 plan · 1 archived");
    expect(pageSummary(state, "workout")).toBe("3 exercises");
    expect(pageSummary(state, "personal")).toBe("Body data complete");
    expect(pageSummary(state, "stats")).toBe("Latest session 2026-10-04");
  });

  it("invites a first record on an empty install", () => {
    const empty = upgrade({ templates: [], cycles: [] });
    expect(pageSummary(empty, "log")).toBe("Start a cycle from your default plan");
    expect(pageSummary(empty, "plan")).toBe("Reusable sets of days and exercises");
    expect(pageSummary(empty, "workout")).toBe("Your exercise library");
    expect(pageSummary(empty, "personal")).toBe("Body data and calculators");
    expect(pageSummary(empty, "stats")).toBe("No sessions logged yet");
  });
});
