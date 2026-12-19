import { describe, expect, it } from "vitest";

import {
  STAT_RANGES,
  defaultRange,
  defaultStatFilter,
  emptyRangeText,
  latestExercise,
} from "@/lib/analytics";
import { upgrade } from "@/lib/migrations";
import { pageSummary } from "@/lib/summary";
import type { AppState, Entry, Session, SetValue } from "@/lib/types";

const NOW = new Date(2026, 11, 18);

const entry = (name: string, sets: SetValue[], skip = false): Entry => ({ name, sets, skip });

const session = (date: string, entries: Record<string, Entry>): Session => ({
  date,
  dayId: "d1",
  entries,
});

function stateWith(sessions: Session[], cycles = 1): AppState {
  const base = upgrade({});
  return {
    ...base,
    cycles: Array.from({ length: cycles }, (_, i) => ({
      id: `c${i}`,
      name: `Cycle ${i + 1}`,
      days: [{ id: "d1", name: "Pull", color: "blue", items: [] }],
      sessions: i === 0 ? sessions : [],
    })),
  };
}

describe("where Analytics opens", () => {
  it("opens on the last 3 months and no exercise when nothing is stored", () => {
    const empty = { ...upgrade({}), cycles: [] };
    expect(defaultStatFilter(empty, NOW)).toEqual({ range: "3m", ex: "" });
    expect(emptyRangeText(empty, "2w", NOW)).toBeNull();
  });

  it("opens on the last 3 months when cycles exist but no session is logged", () => {
    const s = stateWith([], 2);
    expect(defaultRange(s, NOW)).toBe("3m");
    expect(latestExercise(s)).toBe("");
  });

  it("opens on the last 3 months even when the latest session is days old", () => {
    const s = stateWith([
      session("2026-09-01", { a: entry("Dip", [8]) }),
      session("2026-12-10", { b: entry("Pull-up", [5, 5]) }),
    ]);
    expect(defaultStatFilter(s, NOW)).toEqual({ range: "3m", ex: "Pull-up" });
    expect(emptyRangeText(s, "2w", NOW)).toBeNull();
  });

  it("keeps the last 3 months for a session two months old", () => {
    const s = stateWith([session("2026-10-15", { a: entry("Dip", [8]) })]);
    expect(defaultRange(s, NOW)).toBe("3m");
  });

  it("widens to the shortest longer range that holds a session four months old", () => {
    const s = stateWith([session("2026-08-10", { a: entry("Dip", [8]) })]);
    expect(defaultRange(s, NOW)).toBe("6m");
  });

  it("falls back to the widest range when the latest session is older than all of them", () => {
    const s = stateWith([session("2024-01-02", { a: entry("Dip", [8]) })]);
    expect(defaultRange(s, NOW)).toBe(STAT_RANGES[STAT_RANGES.length - 1].key);
    expect(emptyRangeText(s, "1y", NOW)).toBe(
      "No sessions in the last year; the latest was on 2024-01-02.",
    );
  });

  it("names the latest exercise with sets, past skipped and blank entries", () => {
    const s = stateWith([
      session("2026-12-01", { a: entry("Dip", [8]) }),
      session("2026-12-12", { b: entry("Row", [], false), c: entry("Squat", [10], true) }),
    ]);
    expect(latestExercise(s)).toBe("Dip");
  });

  it("says when the latest session was in the heading and the empty charts", () => {
    const s = stateWith([session("2026-10-15", { a: entry("Dip", [8]) })]);
    expect(emptyRangeText(s, "2w", NOW)).toBe(
      "No sessions in the last 2 weeks; the latest was on 2026-10-15.",
    );
    expect(pageSummary(s, "stats", "2w", NOW)).toBe(
      "Last 2 weeks · no sessions · latest 2026-10-15",
    );
  });
});
