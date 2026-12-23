import { describe, expect, it } from "vitest";

import { exSessionStats } from "@/lib/analytics";
import { orderedSessions } from "@/lib/cycles";
import { bestKpi, cycleGroups, exHistory, type HistoryRow } from "@/lib/history";
import { upgrade } from "@/lib/migrations";
import { LEGACY_EMBEDDED, LEGACY_LIBRARY } from "@/lib/test-fixtures";
import type { AppState, Day, Entry, Session, SetValue } from "@/lib/types";

const embedded = upgrade(LEGACY_EMBEDDED);
const library = upgrade(LEGACY_LIBRARY);

const active = (rows: HistoryRow[]) => rows.filter((r) => !r.skip && r.chips.length);
const best = (s: AppState, id: string, byTime = false) => bestKpi(active(exHistory(s, id)), byTime);
const groups = (s: AppState, id: string, byTime = false) =>
  cycleGroups(exHistory(s, id), byTime).map((g) => [g.id, g.summary]);

describe("an exercise's history", () => {
  it("lists sessions newest first, a skipped one without sets", () => {
    const rows = exHistory(library, "p");
    expect(rows).toMatchObject([
      { date: "2026-10-04", skip: true, chips: [], total: 0, maxSet: 0 },
      { date: "2026-10-02", day: "Push", skip: false, total: 28, maxSet: 10 },
    ]);
    expect(rows[1].load).toEqual({ bw: false, wt: 5 });
    expect(rows[1].chips).toEqual([
      { at: 0, text: "10", val: 10, expr: "" },
      { at: 1, text: "9+1", val: 10, expr: "9+1" },
      { at: 2, text: "8", val: 8, expr: "" },
    ]);
  });

  it("reads a time-counted exercise in seconds", () => {
    const [latest, first] = exHistory(library, "h");
    expect(first.chips.map((c) => c.text)).toEqual(["45s", "1:30", "40+5", "1:02:03", "0s"]);
    expect(first.chips.map((c) => c.val)).toEqual([45, 90, 45, 3723, 0]);
    expect(latest.chips.map((c) => c.text)).toEqual(["30s", "30+30"]);
    expect(latest.delta).toEqual([{ text: "↓ -12:16/set", tone: "orange" }]);
  });

  it("sums up the best set and each cycle", () => {
    expect(best(library, "p")).toEqual({ val: "5 kg", sub: "best set 10 reps · 2026-10-02" });
    expect(groups(library, "p")).toEqual([["c1", "2 sessions · avg 9.3 reps/set @ 5 kg"]]);
    expect(best(library, "h", true)).toEqual({
      val: "1:02:03",
      sub: "best set · total 1:05:03 · 2026-10-02",
    });
    expect(groups(library, "h", true)).toEqual([["c1", "2 sessions · avg 9:30/set"]]);
    expect(best(embedded, "a")).toEqual({
      val: "18 reps",
      sub: "best set · total 30 · 2026-09-03",
    });
    expect(groups(embedded, "c")).toEqual([["c1", "1 session · avg 9.7 reps/set"]]);
  });

  it("is empty for an exercise never logged", () => {
    expect(exHistory(library, "r")).toEqual([]);
    expect(best(library, "r")).toEqual({ val: "—", sub: "All sessions skipped" });
    expect(groups(library, "r")).toEqual([]);
  });
});

/* Ring row (bodyweight) over two cycles of two days, with every kind of change between sessions. */
const day = (id: string, name: string, color: "green" | "blue"): Day => ({
  id,
  name,
  color,
  items: [{ ex: "r", sets: 3, reps: 8 }],
});
const sess = (
  date: string,
  dayId: string,
  sets: SetValue[],
  wt: number,
  more: Partial<Entry> = {},
): Session => ({ date, dayId, entries: { r: { sets, wt, ...more } } });
const days = [day("d1", "Pull", "green"), day("d2", "Row", "blue")];
const rows: AppState = {
  ...library,
  cycles: [
    {
      id: "c1",
      n: 1,
      name: "Cycle 1",
      days,
      sessions: [
        sess("2026-10-05", "d2", [8, 8], 0),
        sess("2026-10-01", "d1", [8, 8], 0),
        sess("2026-10-03", "d1", [8, 9], 0),
      ],
    },
    {
      id: "c2",
      n: 2,
      name: "Cycle 2",
      days,
      sessions: [
        sess("2026-11-01", "d1", [8, 6, 7], 2.5),
        sess("2026-11-03", "d2", [7, 7], 2.5),
        sess("2026-11-05", "d2", [9], 0, { skip: true }),
        sess("2026-11-08", "d1", [6, 6, ""], 5),
      ],
    },
  ],
};

describe("a bodyweight exercise over two cycles", () => {
  it("compares each session with the one before that was not skipped", () => {
    const seen = exHistory(rows, "r").map((r) => [
      r.date,
      r.day,
      r.dayColor,
      r.total,
      r.delta.map((d) => `${d.text} ${d.tone}`),
    ]);
    expect(seen).toEqual([
      ["2026-11-08", "Pull", "green", 12, ["↑ +2.5 kg green", "↓ -2 reps orange"]],
      ["2026-11-05", "Row", "blue", 0, []],
      ["2026-11-03", "Row", "blue", 14, ["↓ -1 set orange"]],
      ["2026-11-01", "Pull", "green", 21, ["↑ +2.5 kg green", "↓ -1/set orange"]],
      ["2026-10-05", "Row", "blue", 16, ["↓ -1 rep orange"]],
      ["2026-10-03", "Pull", "green", 17, ["↑ +1 rep green"]],
      ["2026-10-01", "Pull", "green", 16, []],
    ]);
  });

  it("takes the heaviest load's best set, and groups the latest cycle first", () => {
    expect(best(rows, "r")).toEqual({ val: "+5 kg", sub: "BW · best set 6 reps · 2026-11-08" });
    expect(groups(rows, "r")).toEqual([
      ["c2", "4 sessions · avg 6.7 reps/set @ +3.2 kg"],
      ["c1", "3 sessions · avg 8.2 reps/set"],
    ]);
  });

  it("adds body weight to the load for strength", () => {
    expect(exSessionStats(rows, rows.cycles[1].sessions[0], "r", false, 75)).toEqual({
      n: 3,
      sum: 21,
      avg: 7,
      wt: 2.5,
      effWt: 77.5,
      strength: 542.5,
      bw: true,
    });
  });

  it("orders a cycle's sessions by day, the newest first within one", () => {
    expect(rows.cycles.map((c) => orderedSessions(c).map((x) => x.date))).toEqual([
      ["2026-10-03", "2026-10-01", "2026-10-05"],
      ["2026-11-08", "2026-11-01", "2026-11-05", "2026-11-03"],
    ]);
  });
});
