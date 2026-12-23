import { describe, expect, it } from "vitest";

import { avgTimeByCycle, rangeStart, subtractMonths, timeByDay, validRange } from "@/lib/analytics";
import { calc, calcClean, clockCalc, clockText, keepExpr, readCalc } from "@/lib/formula";
import { levelOf } from "@/lib/levels";
import { upgrade } from "@/lib/migrations";
import { loggedPerWeek } from "@/lib/personal";
import { LEGACY_LIBRARY } from "@/lib/test-fixtures";
import { doseText, durText, fmtSecs, parseSeconds, plural, today } from "@/lib/units";

describe("units", () => {
  it("formats seconds as typed", () => {
    expect([45, 90, 3723, -5, Number.NaN].map(fmtSecs)).toEqual([
      "45s",
      "1:30",
      "1:02:03",
      "0s",
      "0s",
    ]);
  });

  it("reads seconds, keeping a decimal number whole", () => {
    expect(parseSeconds("1:30")).toBe(90);
    expect(parseSeconds("45s")).toBe(45);
    expect(parseSeconds(0.5)).toBe(0.5);
    expect(parseSeconds("")).toBe(0);
  });

  it("says a workout's length in words", () => {
    expect([0, 30, 3120, 4500].map(durText)).toEqual(["0 min", "<1 min", "52 min", "1 h 15 min"]);
  });

  it("pluralises and describes a dose", () => {
    expect(plural(1, "entry")).toBe("1 entry");
    expect(plural(2, "entry")).toBe("2 entries");
    expect(plural(2, "day")).toBe("2 days");
    expect(doseText(undefined, 0)).toBe("3 sets");
    expect(doseText(4, 12)).toBe("4 sets × 12 reps");
    expect(doseText(3, 45, "time")).toBe("3 sets × 45s");
  });

  it("pads today's date", () => {
    expect(today(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});

describe("formula input", () => {
  it.each([
    ["8+2", 10],
    ["7*3", 21],
    ["2*(3+4)", 14],
    ["-5", -5],
    ["0.1+0.2", 0.3],
    ["3,5*2", 7],
    ["1/0", Number.NaN],
    ["8+", Number.NaN],
    ["()", Number.NaN],
    ["2**3", Number.NaN],
    ["", Number.NaN],
  ])("works out %j as %d", (text, result) => {
    expect(calc(text)).toBe(result);
  });

  it.each([
    ["1:30", 90],
    ["1:02:03", 3723],
    ["45", 45],
    ["1:30+30", 120],
    ["2*1:00", 120],
    ["1:3", 63],
  ])("works out the clock text %j as %d seconds", (text, secs) => {
    expect(clockCalc(text)).toBe(secs);
  });

  it("keeps only what a field accepts, mapping x and ÷", () => {
    expect(calcClean("7x3 ÷2a")).toBe("7*3 /2");
    expect(calcClean("1:30", true)).toBe("1:30");
    expect(calcClean("1:30")).toBe("130");
  });

  it("keeps a formula only when it has an operator and reads", () => {
    expect(readCalc(" 8+2 ")).toEqual({ n: 10, expr: "8+2" });
    expect(readCalc("12")).toEqual({ n: 12, expr: "" });
    expect(readCalc("-3")).toEqual({ n: -3, expr: "" });
    expect(readCalc("8+")).toEqual({ n: Number.NaN, expr: "" });
    expect(readCalc("1:00+30", true)).toEqual({ n: 90, expr: "1:00+30" });
  });

  it("stores and removes a formula without touching its input", () => {
    const rec: { expr?: Record<string, string> } = {};
    const one = keepExpr(rec, "sets.0", "8+2");
    expect(one.expr).toEqual({ "sets.0": "8+2" });
    expect(rec).toEqual({});
    const two = keepExpr(one, "sets.1", "3*5");
    expect(keepExpr(two, "sets.0", "").expr).toEqual({ "sets.1": "3*5" });
    expect(keepExpr(one, "sets.0", "")).toEqual({});
    expect(keepExpr(one, "sets.9", "")).toBe(one);
  });

  it("shows clock seconds", () => {
    expect(clockText(45)).toBe("45");
    expect(clockText(90)).toBe("1:30");
  });
});

describe("levels", () => {
  it("finds a level in the live list, then the defaults, else names it", () => {
    const live = [{ id: 2, name: "heavy", color: "red" as const }];
    expect(levelOf(live, 2).name).toBe("heavy");
    expect(levelOf(live, "4").name).toBe("skill");
    expect(levelOf(live, 9)).toEqual({ id: 9, name: "level 9", color: "gray" });
    expect(levelOf([], "junk").name).toBe("mobility");
  });
});

describe("analytics", () => {
  const now = new Date(2026, 4, 31);

  it("clamps the day when subtracting months", () => {
    expect(subtractMonths(now, 1).getDate()).toBe(30);
  });

  it("starts each range on the right day", () => {
    expect(rangeStart("2w", now)).toBe("2026-05-18");
    expect(rangeStart("1m", now)).toBe("2026-04-30");
    expect(rangeStart("1y", now)).toBe("2025-05-31");
    expect(validRange("nope")).toBe("2w");
  });

  const state = upgrade(LEGACY_LIBRARY);

  it("sums timed seconds per day", () => {
    const flat = state.cycles[0].sessions.map((s) => ({ c: state.cycles[0], s }));
    expect(timeByDay(flat)).toEqual([{ date: "2026-10-02", dur: 3120, count: 1, days: ["Push"] }]);
  });

  it("averages timed sessions per cycle active since the start", () => {
    expect(avgTimeByCycle(state, "2026-10-01")[0]).toMatchObject({ avg: 3120, count: 1 });
    expect(avgTimeByCycle(state, "2026-10-03")).toEqual([]);
  });
});

describe("loggedPerWeek", () => {
  it("counts sessions in the last 28 local days", () => {
    const state = upgrade(LEGACY_LIBRARY);
    expect(loggedPerWeek(state, new Date(2026, 9, 29))).toBe(0.5);
    expect(loggedPerWeek(state, new Date(2026, 9, 30))).toBe(0.3);
  });
});
