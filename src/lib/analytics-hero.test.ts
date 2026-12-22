import { describe, expect, it } from "vitest";

import { rangeDays, rangeFigureStats, rangeFigures, rangeSessions } from "@/lib/analytics";
import { upgrade } from "@/lib/migrations";
import type { AppState, Session } from "@/lib/types";

const NOW = new Date(2026, 11, 18);

function stateWith(sessions: Session[]): AppState {
  const base = upgrade({});
  return {
    ...base,
    exercises: [
      { id: "r", name: "Dip", level: 1, notes: "", video: "" },
      { id: "t", name: "Hold", level: 1, notes: "", video: "", by: "time" },
    ],
    cycles: [{ id: "c", name: "Cycle 1", days: [], sessions }],
  };
}

const sess = (date: string, dur?: number): Session => ({
  date,
  dayId: "d",
  ...(dur ? { dur } : {}),
  entries: { r: { sets: [10, 8] }, t: { sets: [30] }, x: { ex: "r", sets: [5], skip: true } },
});

describe("Analytics hero figures", () => {
  it("measures each range in calendar days, today included", () => {
    expect(rangeDays("2w", NOW)).toBe(14);
    expect(rangeDays("1m", NOW)).toBe(31);
  });

  it("shows dashes for an empty range", () => {
    const s = stateWith([]);
    expect(rangeFigureStats(rangeFigures(s, rangeSessions(s, "2w", NOW), 14))).toEqual([
      { value: "—", label: "sessions" },
      { value: "—", label: "per week" },
      { value: "—", label: "time trained" },
      { value: "—", label: "reps logged" },
    ]);
  });

  it("sums reps apart from seconds and skips, and leaves untimed sessions out of time", () => {
    const s = stateWith([sess("2026-12-10", 2700), sess("2026-12-12"), sess("2026-10-01", 600)]);
    const f = rangeFigures(s, rangeSessions(s, "2w", NOW), rangeDays("2w", NOW));
    expect(f).toEqual({ sessions: 2, perWeek: 1, secs: 2700, reps: 36 });
    expect(rangeFigureStats(f)).toEqual([
      { value: "2", label: "sessions" },
      { value: "1", label: "per week" },
      { value: "45 min", label: "time trained" },
      { value: "36", label: "reps logged" },
    ]);
  });

  it("shows a dash for time when no session in range was timed", () => {
    const s = stateWith([sess("2026-12-12")]);
    expect(rangeFigureStats(rangeFigures(s, rangeSessions(s, "2w", NOW), 14))[2]).toEqual({
      value: "—",
      label: "time trained",
    });
  });

  it("counts a span under one week as one week", () => {
    const s = stateWith([sess("2026-12-17"), sess("2026-12-18"), sess("2026-12-18")]);
    expect(rangeFigures(s, rangeSessions(s, "2w", NOW), 3).perWeek).toBe(3);
  });
});
