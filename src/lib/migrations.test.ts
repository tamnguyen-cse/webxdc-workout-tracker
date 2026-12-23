import { describe, expect, it } from "vitest";

import { exHistory } from "@/lib/history";
import { slotKeys, upgrade } from "@/lib/migrations";
import { exName } from "@/lib/model";
import { LEGACY_EMBEDDED, LEGACY_LIBRARY } from "@/lib/test-fixtures";
import type { Day } from "@/lib/types";

const LEVELS = [
  { id: 0, name: "mobility", color: "gray" },
  { id: 1, name: "endurance", color: "green" },
  { id: 2, name: "strength", color: "blue" },
  { id: 3, name: "cardio", color: "orange" },
  { id: 4, name: "skill", color: "purple" },
];
const FLAGS = { _lvlV: 2, _repsV: 1, _setsV: 3, _planDoseV: 2, _settingsV: 1 };

describe("upgrade", () => {
  it("upgrades data with exercises embedded in days", () => {
    expect(upgrade(LEGACY_EMBEDDED)).toEqual({
      exercises: [
        {
          id: "a",
          name: "Pull-up",
          level: 2,
          notes: "slow · ring",
          video: "https://example.com/v",
        },
        { id: "b", name: "Core Endurance", level: 1, notes: "target 30s", video: "" },
        { id: "c", name: "Dip", level: 3, notes: "", video: "" },
      ],
      templates: [
        {
          id: "t1",
          name: "Rings",
          versions: [
            {
              v: 1,
              updated: "2026-09-01",
              days: [
                {
                  id: "d1",
                  name: "Pull",
                  color: "blue",
                  items: [
                    { ex: "a", sets: 4, reps: 12 },
                    { ex: "b", sets: 3 },
                  ],
                },
              ],
            },
          ],
        },
      ],
      cycles: [
        {
          id: "c1",
          n: 1,
          name: "Cycle 1",
          templateId: "t1",
          templateV: 1,
          created: "2026-09-02",
          days: [
            {
              id: "d1",
              name: "Pull",
              items: [
                { ex: "a", sets: 3, reps: 12 },
                { ex: "c", sets: 3 },
              ],
            },
          ],
          sessions: [
            {
              date: "2026-09-03",
              dayId: "d1",
              entries: {
                a: { sets: [18, 12, ""], note: "", expr: { "sets.0": "16+2" } },
                c: {
                  sets: [8, 21, 0],
                  note: "set 3 was oops · tired",
                  expr: { "sets.1": "7*3" },
                },
              },
            },
          ],
        },
      ],
      defaultPlanId: "t1",
      personal: { height: "", weight: "", gender: "m", age: "", freq: "" },
      settings: { levels: LEVELS },
      ...FLAGS,
    });
  });

  it("upgrades data with a library, text sets and the plan dose on exercises", () => {
    expect(upgrade(LEGACY_LIBRARY)).toEqual({
      exercises: [
        { id: "p", name: "Push-up", level: 2, notes: "", video: "" },
        { id: "h", name: "Hollow hold", level: 1, notes: "", video: "", by: "time" },
        { id: "r", name: "Ring row", level: 2, notes: "", video: "", bw: true },
      ],
      templates: [
        {
          id: "t1",
          name: "Base",
          versions: [
            {
              v: 1,
              updated: "2026-10-01",
              days: [
                {
                  id: "d1",
                  name: "Push",
                  items: [
                    { ex: "p", sets: 4, reps: 15, wt: 5 },
                    { ex: "h", sets: 3, reps: 45 },
                    { ex: "r", sets: 3 },
                  ],
                },
              ],
            },
          ],
        },
        {
          id: "t2",
          name: "Old",
          archived: "2026-10-05",
          versions: [{ v: 1, updated: "", days: [] }],
        },
      ],
      cycles: [
        {
          id: "c1",
          name: "Cycle 1",
          templateId: "t1",
          templateV: 1,
          days: [
            {
              id: "d1",
              name: "Push",
              items: [
                { ex: "p", sets: 3, reps: 10, wt: 5 },
                { ex: "h", sets: 3, reps: 45 },
                { ex: "p", key: "p~2", sets: 2, reps: 15, wt: 10 },
              ],
            },
          ],
          sessions: [
            {
              date: "2026-10-02",
              dayId: "d1",
              dur: 3120,
              entries: {
                p: { sets: [10, 10, 8], note: "", wt: 5, expr: { "sets.1": "9+1" } },
                h: {
                  sets: [45, 90, 45, 3723, 0],
                  note: "set 5 was nope",
                  expr: { "sets.2": "40+5" },
                },
              },
            },
            {
              date: "2026-10-04",
              dayId: "d1",
              entries: {
                p: { sets: [12, 11, ""], note: "", skip: true },
                h: { sets: [30, 60], note: "", expr: { "sets.1": "30+30" } },
              },
            },
          ],
        },
      ],
      personal: { height: 180, weight: 75, gender: "m", age: 31, freq: 4 },
      settings: { levels: LEVELS },
      ...FLAGS,
    });
  });

  it("leaves its input untouched", () => {
    const before = JSON.stringify(LEGACY_EMBEDDED);
    upgrade(LEGACY_EMBEDDED);
    expect(JSON.stringify(LEGACY_EMBEDDED)).toBe(before);
  });

  it("changes nothing on a second run", () => {
    const once = upgrade(LEGACY_LIBRARY);
    expect(upgrade(once)).toEqual(once);
  });

  it("folds embedded exercises into one library, deduped by name", () => {
    const s = upgrade(LEGACY_EMBEDDED);
    expect(s.exercises.map((x) => x.name)).toEqual(["Pull-up", "Core Endurance", "Dip"]);
    expect(s.cycles[0].days[0].items.map((i) => i.ex)).toEqual(["a", "c"]);
    expect(Object.keys(s.cycles[0].sessions[0].entries)).toEqual(["a", "c"]);
  });

  it("keeps a target that was more than a count in the notes", () => {
    const pull = upgrade(LEGACY_EMBEDDED).exercises[0];
    expect(pull.notes).toBe("slow · ring");
    const core = upgrade(LEGACY_EMBEDDED).exercises[1];
    expect(core.notes).toBe("target 30s");
  });

  it("remaps v1 levels, sending endurance exercises to endurance", () => {
    const [pull, core, dip] = upgrade(LEGACY_EMBEDDED).exercises;
    expect([pull.level, core.level, dip.level]).toEqual([2, 1, 3]);
  });

  it("turns text sets into numbers and keeps formulas and unreadable text", () => {
    const [first, second] = upgrade(LEGACY_LIBRARY).cycles[0].sessions;
    expect(first.entries["p"].sets).toEqual([10, 10, 8]);
    expect(first.entries["p"].expr).toEqual({ "sets.1": "9+1" });
    expect(first.entries["h"].sets).toEqual([45, 90, 45, 3723, 0]);
    expect(first.entries["h"].note).toBe("set 5 was nope");
    expect(second.entries["h"].expr).toEqual({ "sets.1": "30+30" });
  });

  it("moves the plan dose from the library onto plan items, and bodyweight onto the library", () => {
    const s = upgrade(LEGACY_LIBRARY);
    const [push, hold, row] = s.templates[0].versions[0].days[0].items;
    expect(push).toEqual({ ex: "p", sets: 4, reps: 15, wt: 5 });
    expect(hold).toEqual({ ex: "h", sets: 3, reps: 45 });
    expect(row).toEqual({ ex: "r", sets: 3 });
    expect(s.exercises.find((x) => x.id === "r")?.bw).toBe(true);
    expect(s.exercises[0]).not.toHaveProperty("sets");
  });

  it("adds default levels and blank body data once", () => {
    const s = upgrade(LEGACY_EMBEDDED);
    expect(s.settings.levels.map((l) => l.name)).toEqual([
      "mobility",
      "endurance",
      "strength",
      "cardio",
      "skill",
    ]);
    expect(s.personal).toEqual({ height: "", weight: "", gender: "m", age: "", freq: "" });
    const emptied = upgrade({ ...s, settings: { levels: [] } });
    expect(emptied.settings.levels).toEqual([]);
  });

  it("cleans the level list: bad entries out, unknown colours gray, duplicate ids once", () => {
    const s = upgrade({
      ...upgrade(LEGACY_LIBRARY),
      settings: {
        levels: [
          { id: "2.7", name: " heavy ", color: "teal" },
          { id: 2, name: "again", color: "red" },
          { id: 5, name: "  " },
          null,
        ],
      },
    });
    expect(s.settings.levels).toEqual([{ id: 2, name: "heavy", color: "gray" }]);
  });

  it("drops the old seed-sync stamp", () => {
    expect(upgrade(LEGACY_EMBEDDED)).not.toHaveProperty("_synced");
  });

  it("keeps a day's existing items when exercises is absent", () => {
    const s = upgrade({
      templates: [
        {
          id: "t",
          name: "P",
          versions: [
            { v: 1, days: [{ id: "d", name: "A", items: [{ ex: "x1", sets: 3, reps: 5 }] }] },
          ],
        },
      ],
      cycles: [
        {
          id: "c",
          name: "C1",
          days: [{ id: "d", name: "A", items: [{ ex: "x1", sets: 3, reps: 5 }] }],
          sessions: [],
        },
      ],
    });
    expect(s.templates[0].versions[0].days[0].items).toEqual([{ ex: "x1", sets: 3, reps: 5 }]);
    expect(s.cycles[0].days[0].items).toEqual([{ ex: "x1", sets: 3, reps: 5 }]);
  });
});

const plan = (id: string, more: object = {}) => ({
  id,
  name: id,
  versions: [{ v: 1, updated: "", days: [] }],
  ...more,
});

describe("the one default plan", () => {
  const base = upgrade(LEGACY_LIBRARY);
  const load = (templates: object[], more: object = {}) => upgrade({ ...base, ...more, templates });

  it("takes the first active plan marked default, and unmarks every plan", () => {
    const s = load([
      plan("a", { isDefault: false }),
      plan("b", { isDefault: true, archived: "2026-12-01" }),
      plan("c", { isDefault: true }),
      plan("d", { isDefault: true }),
    ]);
    expect(s.defaultPlanId).toBe("c");
    expect(s.templates).toEqual([
      plan("a"),
      plan("b", { archived: "2026-12-01" }),
      plan("c"),
      plan("d"),
    ]);
    expect(upgrade(s)).toEqual(s);
  });

  it("names none when no active plan is marked", () => {
    const s = load([plan("a"), plan("b", { isDefault: true, archived: "2026-12-01" })]);
    expect(s).not.toHaveProperty("defaultPlanId");
    expect(load([plan("a")], { defaultPlanId: 7 })).not.toHaveProperty("defaultPlanId");
  });

  it("keeps the saved choice when an older build sends a marked plan later", () => {
    const s = load([plan("a", { isDefault: true }), plan("b")], { defaultPlanId: "b" });
    expect(s.defaultPlanId).toBe("b");
    expect(s.templates).toEqual([plan("a"), plan("b")]);
  });
});

const sess = (date: string, entries: Record<string, unknown>) => ({ date, dayId: "d1", entries });

describe("log entries reference exercises by id", () => {
  const base = upgrade(LEGACY_LIBRARY);
  const withSessions = (...lists: unknown[][]) => ({
    ...base,
    cycles: lists.map((sessions, i) => ({ ...base.cycles[0], id: `c${i}`, sessions })),
  });

  it("removes the copied name and bodyweight, keeping the rest", () => {
    const entry = { sets: [8], note: "slow", wt: 5, expr: { "sets.0": "4+4" } };
    const s = upgrade(
      withSessions([
        sess("2026-10-02", {
          p: { ...entry, name: "Old push-up", bw: true },
          "p~2": { ...entry, ex: "p", name: "Old push-up", bw: false },
        }),
      ]),
    );
    expect(s.cycles[0].sessions[0].entries).toEqual({ p: entry, "p~2": { ...entry, ex: "p" } });
    expect(s.exercises).toEqual(base.exercises);
  });

  it("gives an orphaned entry a deleted record, dated by the latest session that logs it", () => {
    const early = sess("2026-10-02", { x5: { sets: [5], name: "Old dip", bw: false } });
    const late = sess("2026-11-20", {
      "x5~2": { ex: "x5", sets: [6], name: "Ring dip", bw: true },
    });
    const nameless = sess("2026-12-01", { x5: { sets: [7] } });
    const other = sess("2026-10-03", { x1: { sets: [1], name: "Old row" } });
    const s = upgrade(withSessions([early, late, nameless], [other]));
    const blank = { level: 0, notes: "", video: "" };
    expect(s.exercises.slice(base.exercises.length)).toEqual([
      {
        id: "x1",
        name: "Old row",
        ...blank,
        bw: false,
        archived: "2026-10-03",
        deleted: "2026-10-03",
      },
      {
        id: "x5",
        name: "Ring dip",
        ...blank,
        bw: true,
        archived: "2026-12-01",
        deleted: "2026-12-01",
      },
    ]);
    expect(upgrade(withSessions([other], [nameless, late, early])).exercises).toEqual(s.exercises);
    expect(upgrade(s)).toEqual(s);
  });

  it("adds no record for an unknown exercise whose entries copy no name", () => {
    const entries = { x9: { sets: [5, 6] }, "x9~2": { ex: "x9", sets: [4], name: " " } };
    const s = upgrade(withSessions([sess("2026-12-02", entries)]));
    expect(s.exercises).toEqual(base.exercises);
    expect(s.cycles[0].sessions[0].entries).toEqual({
      x9: { sets: [5, 6] },
      "x9~2": { ex: "x9", sets: [4] },
    });
    expect(upgrade(s)).toEqual(s);
  });

  it("resolves the logs of an exercise that arrives after its cycle", () => {
    const early = upgrade(withSessions([sess("2026-12-02", { x9: { sets: [5, 6] } })]));
    expect(early.exercises).toEqual(base.exercises);
    expect(exName(early, "x9")).toBe("(removed from library)");
    const added = { id: "x9", name: "Archer row", level: 2, notes: "", video: "" };
    const s = upgrade({ ...early, exercises: [...base.exercises, added] });
    expect(s.exercises.at(-1)).toEqual(added);
    expect(exName(s, "x9")).toBe("Archer row");
    expect(exHistory(s, "x9").map((r) => [r.date, r.total])).toEqual([["2026-12-02", 11]]);
  });

  it("cleans copied fields that arrive after the data was already upgraded", () => {
    const old = sess("2026-12-01", { p: { sets: [9], name: "Push-up", bw: false } });
    const s = upgrade({
      ...base,
      cycles: [...base.cycles, { ...base.cycles[0], sessions: [old] }],
    });
    expect(s.cycles[1].sessions[0].entries).toEqual({ p: { sets: [9] } });
  });
});

describe("slotKeys", () => {
  it("keys every repeat of an exercise in a day, keeping keys already set", () => {
    const days: Day[] = [
      {
        id: "d",
        name: "D",
        items: [
          { ex: "a", sets: 3 },
          { ex: "a", sets: 3, key: "a~2" },
          { ex: "a", sets: 3 },
          { ex: "b", sets: 3 },
        ],
      },
    ];
    const keys = slotKeys(days)[0].items.map((i) => i.key);
    expect(keys).toEqual([undefined, "a~2", "a~3", undefined]);
  });
});
