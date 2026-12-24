import { describe, expect, it } from "vitest";

import { exerciseOptions } from "@/lib/analytics";
import { duplicateCycle, newCycle } from "@/lib/cycles";
import { workoutHero } from "@/lib/heroes";
import { levelUse, removeLevel } from "@/lib/levels";
import {
  archiveExercise,
  deleteExercise,
  draftOf,
  duplicateExercise,
  exerciseDirty,
  libraryList,
  normaliseLink,
  pickable,
  planDayRefs,
  plansUsing,
  saveExercise,
} from "@/lib/library";
import { upgrade } from "@/lib/migrations";
import {
  archiveRecord,
  dayItems,
  exCount,
  library,
  libraryEx,
  live,
  restoreRecord,
} from "@/lib/model";
import { COLS_KEY, createViewStore, pageNumbers, paginate } from "@/lib/paging";
import {
  addDay,
  addItem,
  deletePlan,
  deleteVersion,
  duplicatePlan,
  itemKeys,
  moveItem,
  newPlan,
  newPlanDraft,
  nextVersion,
  openPlanDraft,
  pickItem,
  planDirty,
  planProblem,
  quickCreate,
  removeDay,
  removeItem,
  renamePlanDraft,
  replacePlanDraft,
  savePlan,
  setDefault,
  setItemField,
  setQuick,
  showPlanDay,
} from "@/lib/plans";
import { pageSummary } from "@/lib/summary";
import { LEGACY_LIBRARY } from "@/lib/test-fixtures";
import type { AppState, Day, Entry, SetValue } from "@/lib/types";

const state = upgrade(LEGACY_LIBRARY);
const DAY = "2026-12-10";
/* The fixture's plan leaves Ring row without a target; savable plans need one on every item. */
const valid = savePlan(
  state,
  setItemField(openPlanDraft(state.templates[0]), "d1", 2, "reps", "8"),
  "2026-10-01",
).state;

const entry = (sets: SetValue[], more: Partial<Entry> = {}): Entry => ({ sets, ...more });

const items = (days: Day[]) => days.flatMap((d) => d.items.map((i) => i.ex));

describe("exercise library", () => {
  it("lists by level then name, searching names and notes", () => {
    expect(libraryList(state.exercises, "").map((x) => x.id)).toEqual(["h", "p", "r"]);
    expect(libraryList(state.exercises, "ROW").map((x) => x.id)).toEqual(["r"]);
  });

  it("keeps where a level's removal moved an exercise open in the editor", () => {
    const x = state.exercises[0];
    const moved = removeLevel(state, x.level, 3);
    const saved = saveExercise(moved, x.id, { ...draftOf(x), name: "Renamed" }).state;
    expect(libraryEx(saved, x.id)).toMatchObject({ name: "Renamed", level: 3 });
    const made = saveExercise(moved, null, { ...draftOf(x), level: 99 }, "new").state;
    expect(levelUse(made, 99)).toBe(0);
  });

  it("saves a new exercise and an edit, adding https:// to a bare link", () => {
    const draft = { ...draftOf(state.exercises[0]), name: "  Dip ", video: "youtu.be/x" };
    const made = saveExercise(state, null, draft, "new");
    expect(made.state.exercises.at(-1)).toMatchObject({
      id: "new",
      name: "Dip",
      video: "https://youtu.be/x",
    });
    const edited = saveExercise(state, "p", { ...draftOf(state.exercises[0]), name: "Push" });
    expect(edited.state.exercises[0].name).toBe("Push");
    expect(normaliseLink("  ")).toBe("");
  });

  it("refuses a blank name or a missing exercise", () => {
    expect(() => saveExercise(state, null, { ...draftOf(state.exercises[0]), name: " " })).toThrow(
      "Give the exercise a name first.",
    );
    expect(() => saveExercise(state, "zz", draftOf(state.exercises[0]))).toThrow(
      'No exercise with id "zz"',
    );
  });

  describe("counted by", () => {
    /* Ring row, with these entries logged in an archived cycle. */
    const logged = (entries: Record<string, Entry>): AppState => ({
      ...state,
      cycles: [
        {
          ...state.cycles[0],
          id: "old",
          archived: DAY,
          sessions: [{ date: DAY, dayId: "d1", entries }],
        },
      ],
    });
    const row = state.exercises[2];
    const timed = { ...draftOf(row), by: "time" as const };

    it.each([
      ["a set", { r: entry(["", 8]) }],
      ["a set of 0", { r: entry([0]) }],
      ["a set under a repeat's slot", { "r~2": entry([8], { ex: "r" }) }],
      ["a skipped entry that holds sets", { r: entry([8], { skip: true }) }],
    ])("is locked by %s, in an archived cycle too", (_label, entries) => {
      const s = logged(entries);
      expect(() => saveExercise(s, "r", timed)).toThrow(
        '"Ring row" has logged sets, so it stays counted by reps. Duplicate it',
      );
      const renamed = saveExercise(s, "r", { ...draftOf(row), name: "Row", bw: false }).state;
      expect(renamed.exercises[2]).toMatchObject({ name: "Row", bw: false, by: "reps" });
    });

    it.each([
      ["nothing", {}],
      [
        "blank and skipped entries",
        { r: entry(["", ""]), "r~2": entry([""], { ex: "r", skip: true }) },
      ],
      ["sets of another exercise", { p: entry([8]), "r~2": entry([8], { ex: "p" }) }],
    ])("is free with %s logged", (_label, entries) => {
      expect(saveExercise(logged(entries), "r", timed).state.exercises[2].by).toBe("time");
    });

    it("locks a time-counted exercise too, and leaves its duplicate free", () => {
      const reps = { ...draftOf(state.exercises[1]), by: "reps" as const };
      expect(() => saveExercise(state, "h", reps)).toThrow("stays counted by time");
      const copy = duplicateExercise(state, "h", "c1").state;
      expect(saveExercise(copy, "c1", reps).state.exercises.at(-1)?.by).toBe("reps");
    });
  });

  it("tells an unchanged draft from a changed one", () => {
    const x = state.exercises[1];
    expect(exerciseDirty(draftOf(x), x)).toBe(false);
    expect(exerciseDirty({ ...draftOf(x), bw: true }, x)).toBe(true);
    expect(
      exerciseDirty({ ...draftOf(x), name: "", notes: "", video: "", by: "reps", bw: false }, null),
    ).toBe(false);
  });

  it("duplicates under a free copy name", () => {
    const once = duplicateExercise(state, "p", "c1");
    const twice = duplicateExercise(once.state, "p", "c2");
    expect(twice.state.exercises.slice(-2).map((x) => x.name)).toEqual([
      "Push-up (copy)",
      "Push-up (copy 2)",
    ]);
  });

  it("deletes an exercise from every day, keeping its record and its logged sets", () => {
    expect(planDayRefs(state, "p")).toBe(1);
    const s = deleteExercise(state, "p", DAY);
    expect(s.exercises[0]).toEqual({ ...state.exercises[0], archived: DAY, deleted: DAY });
    expect(state.exercises[0].deleted).toBeUndefined();
    expect(deleteExercise(s, "p", "2027-01-01").exercises[0].deleted).toBe(DAY);
    expect(s.templates[0].versions[0].days[0].items.map((i) => i.ex)).toEqual(["h", "r"]);
    expect(s.cycles[0].days[0].items.map((i) => i.ex)).toEqual(["h"]);
    expect(s.cycles[0].sessions[0].entries["p"]).toBeDefined();
  });

  it("offers active exercises only", () => {
    const s = archiveRecord(state, "ex", "r");
    expect(pickable(s).map((x) => x.id)).toEqual(["h", "p"]);
  });
});

describe("archiving an exercise", () => {
  const twoVersions = savePlan(valid, openPlanDraft(valid.templates[0], 1, true), DAY).state;
  const s = archiveExercise(twoVersions, "h", DAY);

  it("takes it out of each plan's current version only", () => {
    expect(plansUsing(twoVersions, "h")).toEqual(["Base"]);
    expect(plansUsing(s, "h")).toEqual([]);
    expect(s.templates[0].versions.map((v) => items(v.days))).toEqual([
      ["p", "h", "r"],
      ["p", "r"],
    ]);
    expect(libraryEx(s, "h")?.archived).toBe(DAY);
  });

  it("leaves started cycles and their logs alone", () => {
    expect(s.cycles).toEqual(twoVersions.cycles);
  });

  it("does not come back to plans when restored", () => {
    const back = restoreRecord(s, "ex", "h");
    expect(plansUsing(back, "h")).toEqual([]);
    expect(pickable(back).map((x) => x.id)).toContain("h");
  });

  // Archived before 2026-12-23, or on a device that has not updated: the plan still lists it.
  const stale = archiveRecord(valid, "ex", "h", DAY);

  it("is skipped by new and duplicated cycles when a plan still lists it", () => {
    expect(items(newCycle(stale, "n")?.state.cycles.at(-1)?.days ?? [])).toEqual(["p", "r"]);
    expect(items(duplicateCycle(stale, "c1", "d").state.cycles.at(-1)?.days ?? [])).toEqual([
      "p",
      "p",
    ]);
  });

  it("cannot be saved in a plan that still lists it", () => {
    const draft = openPlanDraft(stale.templates[0]);
    expect(planProblem(stale, draft)?.message).toBe(
      '"Hollow hold" in "Push" is archived. Pick another one.',
    );
    expect(savePlan(stale, removeItem(draft, "d1", 1), DAY).savedV).toBe(1);
  });
});

describe("a deleted exercise", () => {
  // `archived` gone too, as after a restore in release 1.0.0, which does not know `deleted`.
  const archivedToo = deleteExercise(state, "p", DAY);
  const { archived: _gone, ...bare } = archivedToo.exercises[0];
  const restored = { ...archivedToo, exercises: [bare, ...archivedToo.exercises.slice(1)] };

  it.each([
    ["archived", archivedToo],
    ["with its archive date gone", restored],
  ])("is offered, opened and counted nowhere (%s)", (_label, s) => {
    expect(library(s).map((x) => x.id)).toEqual(["h", "r"]);
    expect(live(s.exercises).map((x) => x.id)).toEqual(["h", "r"]);
    expect(libraryEx(s, "p")).toBeNull();
    expect(pickable(s).map((x) => x.id)).toEqual(["h", "r"]);
    expect(exerciseOptions(s).map((o) => o.value)).toEqual(["h", "r"]);
    expect(pageSummary(s, "workout")).toBe("2 exercises");
    expect(
      workoutHero(s)
        .stats.map((x) => x.value)
        .slice(0, 2),
    ).toEqual(["2", "1"]);
    expect(levelUse(s, 2)).toBe(1);
    expect(() => duplicateExercise(s, "p")).toThrow('No exercise with id "p"');
    expect(() => saveExercise(s, "p", draftOf(s.exercises[0]))).toThrow('No exercise with id "p"');
  });

  it("frees its name for a copy", () => {
    const copy = duplicateExercise(state, "h", "c1").state;
    const again = duplicateExercise(deleteExercise(copy, "c1"), "h", "c2").state;
    expect(again.exercises.at(-1)?.name).toBe("Hollow hold (copy)");
  });

  it("is left out of a plan synced from an older copy", () => {
    const stale = { ...archivedToo, templates: state.templates };
    const { days } = stale.templates[0].versions[0];
    expect(dayItems(stale, days[0]).map((i) => i.ex)).toEqual(["h", "r"]);
    expect(exCount(stale, days)).toBe(2);
  });

  it("empties the heading when it was the only one", () => {
    const none = state.exercises.reduce((s, x) => deleteExercise(s, x.id), state);
    expect(pageSummary(none, "workout")).toBe("Your exercise library");
    expect(workoutHero(none).stats[0].value).toBe("—");
  });
});

describe("plans", () => {
  it("makes a new plan the default only when no plan is active", () => {
    const empty = upgrade({ templates: [], cycles: [] });
    const first = newPlan(empty, DAY, { plan: "a", day: "d" });
    expect(first.state).toMatchObject({ defaultPlanId: "a", templates: [{ name: "New plan" }] });
    expect(newPlan(first.state, DAY, { plan: "b", day: "e" }).state.defaultPlanId).toBe("a");
    const archived = archiveRecord(first.state, "tpl", "a");
    expect(newPlan(archived, DAY, { plan: "b", day: "e" }).state.defaultPlanId).toBe("b");
  });

  it("keeps a new plan draft out of state until Save, and marks it dirty only when changed", () => {
    const empty = upgrade({ templates: [], cycles: [] });
    const draft = newPlanDraft({ plan: "p1", day: "d1" });
    expect(empty.templates).toEqual([]);
    expect(planDirty(empty, draft)).toBe(false);
    expect(planDirty(empty, { ...draft, name: "  New plan " })).toBe(false);
    expect(planDirty(empty, { ...draft, name: "Strength" })).toBe(true);
    expect(planDirty(empty, addDay(draft, "d2"))).toBe(true);
    expect(planDirty(empty, removeDay(draft, "d1"))).toBe(true);
    expect(planDirty(empty, addItem(draft, "d1", "p"))).toBe(true);

    // Even untouched, saving creates the plan and makes it default when none is active.
    const saved = savePlan(empty, draft, DAY);
    expect(saved.savedV).toBe(1);
    expect(saved.state.defaultPlanId).toBe("p1");
    expect(saved.state.templates).toEqual([
      {
        id: "p1",
        name: "New plan",
        updated: DAY,
        versions: [
          { v: 1, updated: DAY, days: [{ id: "d1", name: "Day 1", color: "blue", items: [] }] },
        ],
      },
    ]);

    // Saving a blank name falls back to "New plan"; invalid rows are still refused.
    const blank = savePlan(valid, { ...draft, name: "   " }, DAY);
    expect(blank.state.templates.at(-1)?.name).toBe("New plan");
    expect(blank.state.defaultPlanId).toBe("t1");
    expect(() => savePlan(valid, addItem(draft, "d1", ""), DAY)).toThrow("has no exercise");
  });

  it("duplicates one version as a new plan, never the default", () => {
    const s = setDefault(state, "t1");
    const copy = duplicatePlan(s, "t1", 1, DAY, "t9");
    expect(copy.state.templates.at(-1)).toMatchObject({
      id: "t9",
      name: "Base (copy)",
    });
    expect(copy.state.defaultPlanId).toBe("t1");
    expect(copy.state.templates.at(-1)?.versions).toHaveLength(1);
  });

  it("deletes a version but never the last one, and moves the default with a deleted plan", () => {
    const draft = { ...openPlanDraft(valid.templates[0], 1, true) };
    const two = savePlan(valid, draft, DAY).state;
    expect(deleteVersion(two, "t1", 1, DAY).templates[0].versions.map((v) => v.v)).toEqual([2]);
    expect(() => deleteVersion(valid, "t1", 1)).toThrow("has one version");
    const plans = setDefault(newPlan(valid, DAY, { plan: "n", day: "d" }).state, "t1");
    expect(deletePlan(plans, "t1").defaultPlanId).toBe("n");
    expect(deletePlan(plans, "n").defaultPlanId).toBe("t1");
    expect(deletePlan(valid, "t1")).not.toHaveProperty("defaultPlanId");
  });

  it("saves a new version even unchanged, and an edit only when changed", () => {
    const t = valid.templates[0];
    const fresh = savePlan(valid, openPlanDraft(t, 1, true), DAY);
    expect(fresh.savedV).toBe(2);
    expect(fresh.state.templates[0].versions.map((v) => v.v)).toEqual([1, 2]);
    const same = savePlan(valid, openPlanDraft(t, 1), DAY);
    expect(same).toEqual({ state: valid, savedV: null });
    const renamed = savePlan(valid, { ...openPlanDraft(t, 1), name: "Base 2" }, DAY);
    expect(renamed.state.templates[0]).toMatchObject({ name: "Base 2", updated: DAY });
  });

  it("never reuses a deleted version number that a cycle still names", () => {
    const v2 = savePlan(valid, openPlanDraft(valid.templates[0], 1, true), DAY).state;
    const v3 = savePlan(v2, openPlanDraft(v2.templates[0], 2, true), DAY).state;
    const withCycles = {
      ...v3,
      cycles: [
        ...v3.cycles,
        { ...v3.cycles[0], id: "c3", templateId: "t1", templateV: 3 },
        { ...v3.cycles[0], id: "c-other", templateId: "t2", templateV: 9 },
      ],
    };
    const trimmed = deleteVersion(withCycles, "t1", 3, DAY);
    expect(nextVersion(trimmed, trimmed.templates[0])).toBe(4);
    const saved = savePlan(trimmed, openPlanDraft(trimmed.templates[0], 2, true), DAY);
    expect(saved.savedV).toBe(4);
    expect(saved.state.templates[0].versions.map((v) => v.v)).toEqual([1, 2, 4]);
  });

  it("refuses to save a day whose exercise lacks sets or a target", () => {
    const d = openPlanDraft(state.templates[0]);
    const bad = setItemField(d, "d1", 0, "reps", "");
    expect(planDirty(state, bad)).toBe(true);
    expect(() => savePlan(state, bad)).toThrow('for every exercise in "Push"');
  });

  it("refuses to save a day whose exercise is deleted or missing, until another is picked", () => {
    const draft = openPlanDraft(valid.templates[0]);
    const deleted = deleteExercise(valid, "h", DAY); // while the editor is open
    const missing = { ...valid, exercises: valid.exercises.filter((x) => x.id !== "h") };
    for (const s of [deleted, missing])
      for (const d of [draft, { ...draft, isNew: true }])
        expect(() => savePlan(s, d, DAY)).toThrow('An exercise in "Push" is not in the library');

    let fixed = pickItem(draft, "d1", 1, "r");
    fixed = setItemField(setItemField(fixed, "d1", 1, "sets", "3"), "d1", 1, "reps", "8");
    expect(savePlan(deleted, fixed, DAY).savedV).toBe(1);
  });

  it("asks for an exercise in a row where none was picked", () => {
    const d = addItem(openPlanDraft(valid.templates[0]), "d1", "");
    expect(planProblem(valid, d)?.message).toBe('A row in "Push" has no exercise. Pick one.');
  });

  it("names the day to fix, not one before it", () => {
    let d = addItem(addDay(openPlanDraft(valid.templates[0]), "d2"), "d2", "zz");
    d = setItemField(setItemField(d, "d2", 0, "sets", "3"), "d2", 0, "reps", "8");
    expect(planProblem(valid, d)?.day.id).toBe("d2");
    expect(planProblem(valid, removeDay(d, "d2"))).toBeNull();
  });

  it("opens a stored plan that holds a deleted exercise unchanged, and refuses to save it", () => {
    const stale = { ...deleteExercise(valid, "h", DAY), templates: valid.templates };
    const draft = openPlanDraft(stale.templates[0]);
    expect(draft.days[0].items.map((i) => i.ex)).toEqual(["p", "h", "r"]);
    expect(planDirty(stale, draft)).toBe(false);
    expect(() => savePlan(stale, draft, DAY)).toThrow('An exercise in "Push"');
    expect(savePlan(stale, removeItem(draft, "d1", 1), DAY).savedV).toBe(1);
  });

  it("edits a draft's days and items", () => {
    let d = openPlanDraft(state.templates[0]);
    d = addDay(d, "d2");
    expect(d.days.at(-1)).toEqual({ id: "d2", name: "Day 2", color: "blue", items: [] });
    d = addItem(d, "d2", "p");
    d = setItemField(d, "d2", 0, "sets", "3.7");
    d = setItemField(d, "d2", 0, "wt", "-2");
    d = setItemField(d, "d2", 0, "notes", " slow ");
    expect(d.days[1].items[0]).toEqual({ ex: "p", sets: 3, wt: 0, notes: " slow " });
    d = setItemField(d, "d2", 0, "sets", "0");
    expect(d.days[1].items[0]).not.toHaveProperty("sets");
    d = pickItem(d, "d2", 0, "h");
    expect(d.days[1].items[0]).toEqual({ ex: "h" });
    d = moveItem(d, "d1", 0, 2);
    expect(d.days[0].items.map((i) => i.ex)).toEqual(["h", "r", "p"]);
    expect(moveItem(d, "d1", 0, 9)).toEqual(d);
    expect(removeDay(d, "d2").days).toHaveLength(1);
  });

  it("quick-creates an exercise in the library and adds it to the draft day", () => {
    const d = openPlanDraft(state.templates[0]);
    const made = quickCreate(state, d, "d1", { name: " Face pull ", bw: true, notes: " x " }, "q");
    expect(made.state.exercises.at(-1)).toMatchObject({
      id: "q",
      name: "Face pull",
      bw: true,
      notes: "x",
      level: 2,
    });
    expect(made.draft.days[0].items.at(-1)).toEqual({ ex: "q" });
    expect(() => quickCreate(state, d, "d1", { name: "", bw: false, notes: "" })).toThrow(
      "a name first",
    );
  });

  it("keys repeated exercises apart", () => {
    expect(
      itemKeys([
        { ex: "a", sets: 1 },
        { ex: "a", sets: 1 },
        { ex: "", sets: 1 },
      ]),
    ).toEqual(["a", "a~2", "none"]);
  });
});

describe("paging", () => {
  const list = Array.from({ length: 45 }, (_, i) => ({ id: `r${i}` }));

  it("holds ten lines of cards a page", () => {
    expect(paginate(list, 1, 0).rows).toHaveLength(10);
    expect(paginate(list, 2, 0)).toMatchObject({ pages: 3, start: 0 });
    expect(paginate(list, 1, 44)).toMatchObject({ page: 4, start: 40 });
  });

  it("turns to the page of a revealed record, and clamps past the end", () => {
    expect(paginate(list, 1, 0, "r23").page).toBe(2);
    expect(paginate(list, 1, 999).page).toBe(4);
    expect(paginate([], 1, 5)).toMatchObject({ page: 0, pages: 1, rows: [] });
  });

  it("shows the first, last and nearby page numbers", () => {
    expect(pageNumbers(0, 3)).toEqual([0, 1, 2]);
    expect(pageNumbers(5, 10)).toEqual([0, null, 4, 5, 6, null, 9]);
    expect(pageNumbers(2, 10)).toEqual([0, 1, 2, 3, null, 9]);
  });
});

describe("list layout", () => {
  it("tells every subscriber of a new layout and saves it", () => {
    const map = new Map<string, string>([[COLS_KEY, "2"]]);
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    };
    const views = createViewStore(storage);
    expect(views.get()).toBe("2");
    const heard: string[] = [];
    views.subscribe(() => heard.push(`plan:${views.get()}`));
    const stop = views.subscribe(() => heard.push(`log:${views.get()}`));
    views.set("3");
    stop();
    views.set("");
    expect(heard).toEqual(["plan:3", "log:3", "plan:"]);
    expect(map.has(COLS_KEY)).toBe(false);
    expect(createViewStore(storage).get()).toBe("");
  });
});

describe("plan editor screen", () => {
  const draft = openPlanDraft(state.templates[0]);
  const open = { draft, dayId: "d1", quick: { name: "Dip", bw: true, notes: "" } };

  it("keeps the quick form closed when a day is picked after closing it", () => {
    const next = showPlanDay(setQuick(open, null), "d2");
    expect(next.quick).toBeNull();
    expect(next.dayId).toBe("d2");
  });

  it("renames, and replaces the draft keeping the day unless one is given", () => {
    expect(renamePlanDraft(open, "Rings").draft.name).toBe("Rings");
    expect(replacePlanDraft(open, draft).dayId).toBe("d1");
    expect(replacePlanDraft(open, draft, null).dayId).toBeNull();
  });
});
