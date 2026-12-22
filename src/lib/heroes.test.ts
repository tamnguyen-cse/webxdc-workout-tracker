import { describe, expect, it } from "vitest";

import { exHistory } from "@/lib/history";
import {
  cycleInProgress,
  daysBetween,
  hasNewBest,
  logHero,
  personalHero,
  planHero,
  sinceLastSession,
  weekStart,
  workoutHero,
} from "@/lib/heroes";
import { upgrade } from "@/lib/migrations";
import type { AppState, Cycle, Session, SetValue } from "@/lib/types";

/* Thursday 2026-12-17. */
const NOW = new Date(2026, 11, 17);

const sess = (date: string, dayId: string, sets: SetValue[] = [10], wt = 0, dur?: number) =>
  ({
    date,
    dayId,
    ...(dur ? { dur } : {}),
    entries: { e1: { sets, wt } },
  }) as Session;

const cycle = (id: string, sessions: Session[], extra: Partial<Cycle> = {}): Cycle => ({
  id,
  name: `Cycle ${id}`,
  templateId: "t1",
  days: [
    { id: "d1", name: "A", items: [{ ex: "e1", sets: 3 }] },
    { id: "d2", name: "B", items: [{ ex: "e2", sets: 3 }] },
  ],
  sessions,
  ...extra,
});

function world(cycles: Cycle[]): AppState {
  const base = upgrade({});
  return {
    ...base,
    exercises: [
      { id: "e1", name: "Dip", level: 1, notes: "", video: "" },
      { id: "e2", name: "Row", level: 1, notes: "", video: "" },
      { id: "e3", name: "Squat", level: 1, notes: "", video: "", archived: "2026-01-01" },
    ],
    templates: [
      {
        id: "t1",
        name: "Base",
        isDefault: true,
        versions: [
          {
            v: 2,
            updated: "2026-11-01",
            days: [
              { id: "d1", name: "A", items: [{ ex: "e1", sets: 3 }] },
              { id: "d2", name: "B", items: [{ ex: "e1", sets: 2 }] },
            ],
          },
        ],
      },
    ],
    cycles,
  };
}

const empty = (): AppState => ({
  ...upgrade({}),
  exercises: [],
  templates: [],
  cycles: [],
});

describe("dates", () => {
  it("starts the week on Monday", () => {
    expect(weekStart(NOW)).toBe("2026-12-14");
    expect(weekStart(new Date(2026, 11, 14))).toBe("2026-12-14");
    expect(weekStart(new Date(2026, 11, 20))).toBe("2026-12-14");
  });

  it("counts whole days across a month end", () => {
    expect(daysBetween("2026-11-30", "2026-12-02")).toBe(2);
  });
});

describe("log hero", () => {
  it("shows two figures and no cycle when nothing is logged", () => {
    expect(logHero(empty(), NOW)).toEqual({
      kicker: "No cycle in progress",
      stats: [
        { value: "—", label: "this week" },
        { value: "—", label: "since last session" },
      ],
    });
  });

  it("reads a cycle with no sessions as in progress, with no time yet", () => {
    const h = logHero(world([cycle("a", [])]), NOW);
    expect(h.kicker).toBe("Cycle a · in progress");
    expect(h.stats).toEqual([
      { value: "—", label: "this week" },
      { value: "—", label: "since last session" },
      { value: "0 of 2", label: "days logged this round" },
      { value: "—", label: "time this cycle" },
    ]);
  });

  it("counts this week, the gap, the round and the time", () => {
    const s = world([
      cycle("a", [
        sess("2026-12-12", "d1", [10], 0, 1800),
        sess("2026-12-15", "d2", [10], 0, 1800),
        sess("2026-12-16", "d1", [10]),
      ]),
    ]);
    expect(logHero(s, NOW).stats).toEqual([
      { value: "2", label: "this week" },
      { value: "1 day", label: "since last session" },
      { value: "2 of 2", label: "days logged this round" },
      { value: "1 h 0 min", label: "time this cycle" },
    ]);
  });

  it("says today for a session logged today", () => {
    expect(sinceLastSession(world([cycle("a", [sess("2026-12-17", "d1")])]), NOW)).toBe("today");
  });

  it("counts sessions when the cycle has no fixed days", () => {
    const s = world([cycle("a", [sess("2026-12-01", "x")], { days: [] })]);
    expect(logHero(s, NOW).stats[2]).toEqual({ value: "1", label: "sessions this cycle" });
  });

  it("picks the open cycle logged most recently, skipping done and archived ones", () => {
    const s = world([
      cycle("old", [sess("2026-11-01", "d1")]),
      cycle("new", [sess("2026-12-10", "d1")]),
      cycle("done", [sess("2026-12-16", "d1")], { done: "2026-12-16" }),
      cycle("gone", [sess("2026-12-16", "d1")], { archived: "2026-12-16" }),
    ]);
    expect(cycleInProgress(s)?.id).toBe("new");
    expect(cycleInProgress(world([cycle("d", [], { done: "2026-12-01" })]))).toBeNull();
  });
});

describe("plan hero", () => {
  it("describes the default plan", () => {
    const s = world([cycle("a", []), cycle("b", [], { templateId: "t9" })]);
    expect(planHero(s)).toEqual({
      kicker: "Default plan · Base",
      stats: [
        { value: "2", label: "days" },
        { value: "2", label: "exercises" },
        { value: "v2", label: "updated 2026-11-01" },
        { value: "1", label: "cycles run" },
      ],
    });
  });

  it("shows dashes with no plan", () => {
    expect(planHero(empty())).toEqual({
      kicker: "No default plan",
      stats: [
        { value: "—", label: "days" },
        { value: "—", label: "exercises" },
      ],
    });
  });
});

describe("workout hero", () => {
  it("counts the plan's exercises, the untried ones and new bests", () => {
    const s = world([
      cycle("a", [sess("2026-10-01", "d1", [8], 5), sess("2026-12-10", "d1", [8], 10)]),
    ]);
    expect(workoutHero(s, NOW)).toEqual({
      kicker: "Library",
      stats: [
        { value: "1", label: "in your plan" },
        { value: "1", label: "not logged yet" },
        { value: String(s.settings.levels.length), label: "levels" },
        { value: "1", label: "new bests · 30 days" },
      ],
    });
  });

  it("shows dashes where nothing is logged and no plan exists", () => {
    const s = { ...world([]), templates: [] };
    const h = workoutHero(s, NOW);
    expect(h.stats[0]).toEqual({ value: "—", label: "in your plan" });
    expect(h.stats[1]).toEqual({ value: "2", label: "not logged yet" });
    expect(h.stats[3]).toEqual({ value: "—", label: "new bests · 30 days" });
  });

  it("shows two figures with an empty library", () => {
    expect(workoutHero(empty(), NOW).stats).toHaveLength(2);
  });
});

const historyOf = (sessions: Session[]) => exHistory(world([cycle("a", sessions)]), "e1");

describe("new best", () => {
  it("needs a session before the window to beat", () => {
    expect(hasNewBest(historyOf([sess("2026-12-10", "d1", [12])]), "2026-11-17")).toBe(false);
  });

  it("weighs load first, then the best set", () => {
    const since = "2026-11-17";
    const old = sess("2026-10-01", "d1", [10], 5);
    expect(hasNewBest(historyOf([old, sess("2026-12-10", "d1", [6], 7.5)]), since)).toBe(true);
    expect(hasNewBest(historyOf([old, sess("2026-12-10", "d1", [12], 5)]), since)).toBe(true);
    expect(hasNewBest(historyOf([old, sess("2026-12-10", "d1", [10], 5)]), since)).toBe(false);
    expect(hasNewBest(historyOf([old, sess("2026-12-10", "d1", [20], 0)]), since)).toBe(false);
  });
});

const withBody = (personal: AppState["personal"]): AppState => ({ ...empty(), personal });

describe("personal hero", () => {
  it("shows BMI, daily calories, protein and sessions a week", () => {
    const s = withBody({ height: 180, weight: 75, age: 30, gender: "m", freq: 3 });
    const card = personalHero(s, NOW);
    expect(card.kicker).toBe("Body data · Normal");
    expect(card.stats).toEqual([
      { value: "23.1", label: "BMI" },
      { value: "2379", label: "kcal a day" },
      { value: "120–165 g", label: "protein a day" },
      { value: "0", label: "sessions a week · 4 weeks" },
    ]);
  });

  it("falls back to calories at rest without workouts per week", () => {
    const s = withBody({ height: 180, weight: 75, age: 30, gender: "m", freq: "" });
    expect(personalHero(s, NOW).stats[1]).toEqual({ value: "1730", label: "kcal at rest" });
  });

  it("shows dashes and asks for height and weight when nothing is filled in", () => {
    const s = withBody({ height: "", weight: "", age: "", gender: "m", freq: "" });
    const card = personalHero(s, NOW);
    expect(card.kicker).toBe("Add height and weight");
    expect(card.stats.slice(0, 3).map((x) => x.value)).toEqual(["—", "—", "—"]);
  });
});
