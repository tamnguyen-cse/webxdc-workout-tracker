import { describe, expect, it } from "vitest";

import { deleteExercise } from "@/lib/library";
import { upgrade } from "@/lib/migrations";
import {
  archiveRecord,
  defaultTpl,
  durOf,
  exName,
  itemLoad,
  loadText,
  reorder,
  restoreRecord,
  setCycleDone,
  setText,
  usedIn,
  volText,
} from "@/lib/model";
import { LEGACY_LIBRARY } from "@/lib/test-fixtures";
import type { AppState, Template } from "@/lib/types";

const state = upgrade(LEGACY_LIBRARY);

const plan = (id: string, archived?: string): Template => ({
  id,
  name: id,
  versions: [{ v: 1, updated: "", days: [] }],
  ...(archived ? { archived } : {}),
});
const plans = (templates: Template[], defaultPlanId?: string): AppState => ({
  ...state,
  templates,
  ...(defaultPlanId ? { defaultPlanId } : {}),
});

describe("default plan", () => {
  it("is the first active plan when none is named, or the named one is gone or archived", () => {
    const list = [plan("a", "2026-12-01"), plan("b"), plan("c")];
    expect(defaultTpl(plans(list, "c"))?.id).toBe("c");
    for (const id of [undefined, "zz", "a"]) expect(defaultTpl(plans(list, id))?.id).toBe("b");
  });

  it("moves to the first active plan when the default is archived, and only then", () => {
    const s = plans([plan("a"), plan("b"), plan("c")], "b");
    const moved = archiveRecord(s, "tpl", "b", "2026-12-10");
    expect(moved.defaultPlanId).toBe("a");
    expect(moved.templates[1].archived).toBe("2026-12-10");
    expect(s.templates[1].archived).toBeUndefined();
    expect(archiveRecord(s, "tpl", "a").defaultPlanId).toBe("b");
  });

  it("is not taken back by a restored plan", () => {
    const s = archiveRecord(plans([plan("a"), plan("b")], "a"), "tpl", "a");
    expect(defaultTpl(restoreRecord(s, "tpl", "a"))?.id).toBe("b");
    // An id synced from another device can name the archived plan.
    const stale = plans([plan("a", "2026-12-01"), plan("b")], "a");
    expect(defaultTpl(restoreRecord(stale, "tpl", "a"))?.id).toBe("b");
  });

  it("is gone when no active plan is left, until one is restored", () => {
    const s = archiveRecord(plans([plan("a")], "a"), "tpl", "a");
    expect(s).not.toHaveProperty("defaultPlanId");
    expect(defaultTpl(s)).toBeNull();
    expect(restoreRecord(s, "tpl", "a").defaultPlanId).toBe("a");
  });
});

describe("archive and restore", () => {
  it("archives and restores an exercise", () => {
    const s = archiveRecord(state, "ex", "p", "2026-12-10");
    expect(s.exercises[0].archived).toBe("2026-12-10");
    expect(restoreRecord(s, "ex", "p").exercises[0]).not.toHaveProperty("archived");
  });

  it("treats a deleted exercise as no record: never archived again or restored", () => {
    const s = deleteExercise(state, "p", "2026-12-10");
    expect(() => restoreRecord(s, "ex", "p")).toThrow('No ex record with id "p"');
    expect(() => archiveRecord(s, "ex", "p")).toThrow('No ex record with id "p"');
  });

  it("names a missing record", () => {
    expect(() => archiveRecord(state, "cyc", "zz")).toThrow('No cyc record with id "zz"');
  });
});

describe("setCycleDone", () => {
  it("stamps and clears the done day", () => {
    const done = setCycleDone(state, "c1", true, "2026-12-10");
    expect(done.cycles[0].done).toBe("2026-12-10");
    expect(setCycleDone(done, "c1", false).cycles[0]).not.toHaveProperty("done");
  });
});

describe("reading", () => {
  it("lists the default plan's days that use an exercise", () => {
    expect(usedIn(state, "h")).toEqual(["Push"]);
    expect(usedIn(state, "zz")).toEqual([]);
  });

  it("names an exercise, a deleted one too, else a placeholder", () => {
    expect(exName(state, "p")).toBe("Push-up");
    expect(exName(deleteExercise(state, "p"), "p")).toBe("Push-up");
    expect(exName(state, "gone")).toBe("(removed from library)");
  });

  it("sums reps and seconds apart, skipping skipped entries", () => {
    const [first, second] = state.cycles[0].sessions;
    expect(volText(state, first)).toBe("28 reps · 1:05:03");
    expect(volText(state, second)).toBe("1:30");
    expect(volText(state, [])).toBe("0 reps");
  });

  it("adds up workout time, blank when nothing was timed", () => {
    const { sessions } = state.cycles[0];
    expect(durOf(sessions)).toBe("52 min");
    expect(durOf(sessions[1])).toBe("");
  });

  it("shows a set as its formula, else its value, seconds as a clock", () => {
    const { p, h } = state.cycles[0].sessions[0].entries;
    expect(p.sets.map((_v, i) => setText(p, i, false))).toEqual(["10", "9+1", "8"]);
    expect(h.sets.map((_v, i) => setText(h, i, true))).toEqual([
      "45s",
      "1:30",
      "40+5",
      "1:02:03",
      "0s",
    ]);
    expect(setText({ sets: [""] }, 0, true)).toBe("");
  });

  it("describes a load", () => {
    expect(loadText(itemLoad({ wt: 10 }, { ...state.exercises[2] }))).toBe("bodyweight + 10 kg");
    expect(loadText(itemLoad({ wt: 12.5 }, state.exercises[0]))).toBe("12.5 kg");
    expect(loadText(itemLoad({}, null))).toBe("");
  });
});

describe("reorder", () => {
  it("moves one item", () => {
    expect(reorder(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
  });

  it("refuses a move out of range or in place", () => {
    expect(reorder(["a", "b"], 0, 2)).toBeNull();
    expect(reorder(["a", "b"], -1, 0)).toBeNull();
    expect(reorder(["a", "b"], 1, 1)).toBeNull();
  });
});
