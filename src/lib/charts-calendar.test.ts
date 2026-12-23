import { describe, expect, it } from "vitest";

import {
  cycleTimePoints,
  exerciseOptions,
  flatSessions,
  latestExercise,
  niceTicks,
  strengthCharts,
  strengthFormulaDesc,
  timeByDayPoints,
} from "@/lib/analytics";
import {
  dayLevel,
  lastDayIn,
  monthGrid,
  sessionDays,
  shiftMonth,
  startMonth,
} from "@/lib/calendar";
import { upgrade } from "@/lib/migrations";
import { archiveRecord, restoreRecord } from "@/lib/model";
import { outOfRange, personalDirty, personalDraft, savePersonal } from "@/lib/personal";
import { LEGACY_LIBRARY } from "@/lib/test-fixtures";

const state = upgrade(LEGACY_LIBRARY);
const flat = flatSessions(state);
const push = state.exercises.find((x) => x.name === "Push-up");
const hollow = state.exercises.find((x) => x.name === "Hollow hold");

describe("strength charts", () => {
  it("plots one point per session that logged the exercise, skipped entries left out", () => {
    const sc = strengthCharts(state, flat, push, 75);
    expect(sc.byTime).toBe(false);
    expect(sc.reps).toHaveLength(1);
    expect(sc.reps[0]).toMatchObject({ label: "10-02", y: 9.3 });
    expect(sc.reps[0].tip).toBe(
      "2026-10-02 · Cycle 1 · Push · 9.3 reps per set · 28 reps across 3 sets",
    );
    expect(sc.weight[0].y).toBe(5);
  });

  it("counts time exercises in seconds and names their unit", () => {
    const sc = strengthCharts(state, flat, hollow, null);
    expect(sc.byTime).toBe(true);
    expect(sc.reps.map((p) => p.label)).toEqual(["10-02", "10-04"]);
    expect(sc.strength[0].tip).toContain("kg·s");
  });

  it("says how strength is worked out", () => {
    expect(strengthFormulaDesc(false, false, null)).toBe("Strength = avg reps × avg weight.");
    expect(strengthFormulaDesc(false, true, 80)).toBe("Strength = avg time (s) × avg weight.");
    expect(strengthFormulaDesc(true, false, 75)).toBe(
      "Strength = avg reps × avg (bodyweight 75 kg + added weight).",
    );
    expect(strengthFormulaDesc(true, true, null)).toBe(
      "Strength = avg time (s) × avg (bodyweight + added weight). " +
        "Set your weight in Personal to include bodyweight (currently 0 kg).",
    );
  });

  it("has no points for an exercise never logged", () => {
    const row = state.exercises.find((x) => x.name === "Ring row");
    for (const x of [row, undefined]) {
      const sc = strengthCharts(state, flat, x, null);
      expect([sc.reps, sc.weight, sc.strength]).toEqual([[], [], []]);
    }
  });
});

const rename = (id: string, name: string) => ({
  ...state,
  exercises: state.exercises.map((x) => (x.id === id ? { ...x, name } : x)),
});

describe("the exercise picker", () => {
  it("lists a renamed exercise once, with its logs", () => {
    const s = rename("p", "Press-up");
    expect(exerciseOptions(s)).toEqual([
      { value: "h", label: "Hollow hold" },
      { value: "p", label: "Press-up" },
      { value: "r", label: "Ring row" },
    ]);
    expect(strengthCharts(s, flatSessions(s), s.exercises[0], 75).reps).toHaveLength(1);
  });

  it("leaves out an archived exercise until it is restored", () => {
    const ids = (s: typeof state) => exerciseOptions(s).map((o) => o.value);
    const archived = archiveRecord(state, "ex", "p");
    expect(ids(archived)).toEqual(["h", "r"]);
    expect(latestExercise(archiveRecord(state, "ex", latestExercise(state)))).not.toBe(
      latestExercise(state),
    );
    expect(ids(restoreRecord(archived, "ex", "p"))).toEqual(ids(state));
  });

  it("tells exercises with one name apart, and never mixes their logs", () => {
    const s = rename("h", "Push-up");
    expect(exerciseOptions(s).slice(0, 2)).toEqual([
      { value: "p", label: "Push-up · strength, weights, reps" },
      { value: "h", label: "Push-up · endurance, weights, time" },
    ]);
    const all = flatSessions(s);
    expect(strengthCharts(s, all, s.exercises[0], 75)).toEqual(
      strengthCharts(state, flat, push, 75),
    );
    expect(strengthCharts(s, all, s.exercises[1], 75)).toEqual(
      strengthCharts(state, flat, hollow, 75),
    );
  });

  it("numbers same-named exercises that are alike in every way", () => {
    const twin = { ...state.exercises[0], id: "p2" };
    const labels = exerciseOptions({ ...state, exercises: [state.exercises[0], twin] });
    expect(labels.map((o) => o.label)).toEqual([
      "Push-up · strength, weights, reps",
      "Push-up · strength, weights, reps (2)",
    ]);
  });
});

describe("time charts", () => {
  it("labels days and cycles with readable tips", () => {
    expect(timeByDayPoints(flat)).toEqual([expect.objectContaining({ label: "10-02", y: 3120 })]);
    const [cycle] = cycleTimePoints(state, "2026-10-01");
    expect(cycle.label).toBe("Cycle 1");
    expect(cycle.tip).toContain("across 1 timed session (2026-10-02)");
  });

  it("shortens long cycle names to ten characters", () => {
    const long = { ...state, cycles: [{ ...state.cycles[0], name: "A very long cycle name" }] };
    expect(cycleTimePoints(long, "2026-10-01")[0].label).toBe("A very lo…");
  });
});

describe("niceTicks", () => {
  it.each([
    [0, [0, 1], [0, 1]],
    [0.4, [0, 0.1, 0.2, 0.3, 0.4], [0, 5]],
    [1, [0, 0.3, 0.5, 0.8, 1], [0, 5]],
    [7, [0, 2, 4, 6, 8], [0, 5, 10]],
    [12, [0, 5, 10, 15], [0, 5, 10, 15]],
    [59, [0, 20, 40, 60], [0, 15, 30, 45, 60]],
    [61, [0, 20, 40, 60, 80], [0, 30, 60, 90]],
    [99, [0, 25, 50, 75, 100], [0, 30, 60, 90, 120]],
    [101, [0, 50, 100, 150], [0, 30, 60, 90, 120]],
    [1234, [0, 500, 1000, 1500], [0, 600, 1200, 1800]],
    [3599, [0, 1000, 2000, 3000, 4000], [0, 900, 1800, 2700, 3600]],
    [7300, [0, 2000, 4000, 6000, 8000], [0, 3600, 7200, 10800]],
    [50000, [0, 20000, 40000, 60000], [0, 14400, 28800, 43200, 57600]],
  ])("reaches %d in even steps, and in clock steps for time", (max, plain, clock) => {
    expect(niceTicks(max)).toEqual(plain);
    expect(niceTicks(max, true)).toEqual(clock);
  });

  it("never produces duplicate ticks for small maxima", () => {
    for (const m of [0.05, 0.1, 0.2, 0.25]) {
      const ticks = niceTicks(m);
      expect(new Set(ticks).size).toBe(ticks.length);
      expect(ticks[0]).toBe(0);
      expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(m);
    }
  });
});

describe("history calendar", () => {
  const days = sessionDays(state);

  it("groups sessions by date", () => {
    expect(Object.keys(days)).toEqual(["2026-10-02", "2026-10-04"]);
    expect(Object.values(days).flat()).toMatchObject([
      { cycleId: "c1", label: "Cycle 1 · Push", right: "28 reps · 1:05:03", dur: "52 min" },
      { cycleId: "c1", label: "Cycle 1 · Push", right: "1:30", dur: "" },
    ]);
  });

  it("opens on the newest session's month and day", () => {
    expect(startMonth(days, "2027-01-15")).toBe("2026-10");
    expect(startMonth({}, "2027-01-15")).toBe("2027-01");
    expect(lastDayIn(days, "2026-10")).toBe("2026-10-04");
    expect(lastDayIn(days, "2026-11")).toBe("");
  });

  it("steps months across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-06", -18)).toBe("2024-12");
  });

  it("starts weeks on Monday and counts the month", () => {
    // 1 October 2026 is a Thursday: three blank cells before it
    const grid = monthGrid(days, "2026-10");
    expect(grid.lead).toBe(3);
    expect(grid.dates).toHaveLength(31);
    expect(grid).toMatchObject({ workoutDays: 2, sessions: 2, max: 3 });
    expect(monthGrid(days, "2026-02").dates).toHaveLength(28);
  });

  it("tints a day by how busy it was against the month", () => {
    expect(dayLevel(0, 3)).toBe(0);
    expect(dayLevel(1, 3)).toBe(1);
    expect(dayLevel(1, 10)).toBe(1);
    expect(dayLevel(3, 3)).toBe(3);
  });
});

describe("body data editor", () => {
  const saved = { height: 180, weight: 75, gender: "m" as const, age: 31, freq: 4 };

  it("starts from the saved data as text and is clean", () => {
    const d = personalDraft(saved);
    expect(d).toEqual({ height: "180", weight: "75", gender: "m", age: "31", freq: "4" });
    expect(personalDirty(d, saved)).toBe(false);
    expect(personalDirty({ ...d, gender: "f" }, saved)).toBe(true);
  });

  it("flags filled fields outside their range, never blank ones", () => {
    const d = { ...personalDraft(saved), height: "99", age: "", freq: "15" };
    expect(outOfRange(d).map((f) => f.key)).toEqual(["height", "freq"]);
  });

  it("saves trimmed text, keeping an out-of-range value", () => {
    const d = { ...personalDraft(saved), weight: " 400 " };
    expect(savePersonal(d).weight).toBe("400");
  });
});
