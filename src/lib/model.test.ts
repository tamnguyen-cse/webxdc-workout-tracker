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

const state = upgrade(LEGACY_LIBRARY);

describe("default plan", () => {
  it("is the first active plan when none is marked", () => {
    expect(defaultTpl(state)?.id).toBe("t1");
  });

  it("moves to another active plan when the default is archived", () => {
    const two = upgrade({
      ...state,
      templates: [
        { ...state.templates[0], isDefault: true },
        { id: "t3", name: "Next", versions: [{ v: 1, updated: "", days: [] }] },
      ],
    });
    const s = archiveRecord(two, "tpl", "t1", "2026-12-10");
    expect(s.templates[0]).toMatchObject({ archived: "2026-12-10", isDefault: false });
    expect(s.templates[1].isDefault).toBe(true);
    expect(two.templates[0].archived).toBeUndefined();
  });

  it("is gone when no active plan is left", () => {
    const s = archiveRecord(state, "tpl", "t1");
    expect(defaultTpl(s)).toBeNull();
    expect(defaultTpl(restoreRecord(s, "tpl", "t1"))?.id).toBe("t1");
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
