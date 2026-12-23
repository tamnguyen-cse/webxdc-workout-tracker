/* Runs the Prism build's own code (prism/js/) beside the TypeScript port on the same data and
   expects the same results, so the move to liquid glass changes no stored data and no number.
   Delete this file with prism/ once the React app replaces it.

   Real data stays out of this public repo: point WT_PARITY_DATA at a seed.js or a backup
   .json to check it too, e.g.
     WT_PARITY_DATA=../_data/workout-tracker/seed.js pnpm test prism-parity */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import { beforeEach, describe, expect, it } from "vitest";

import { exSessionStats, niceTicks, strengthFormulaDesc } from "@/lib/analytics";
import { lastDayIn, sessionDays, shiftMonth } from "@/lib/calendar";
import { calc, clockCalc } from "@/lib/formula";
import { openDay, orderedSessions } from "@/lib/cycles";
import { bestKpi, cycleGroups, exHistory } from "@/lib/history";
import { copyName } from "@/lib/library";
import { entryEx, isTime, upgrade } from "@/lib/migrations";
import { durTag, exById, setText, volText } from "@/lib/model";
import { pdNum, personalResults } from "@/lib/personal";
import { clockFace, parseDur } from "@/lib/timer";
import { LEGACY_EMBEDDED, LEGACY_LIBRARY } from "@/lib/test-fixtures";
import type { Personal } from "@/lib/types";

const PRISM_FILES = [
  "helpers",
  "formula-input",
  "state",
  "model",
  "workout-tab",
  "choice-menus",
  "personal-tab",
  "analytics",
  "history-calendar",
  "view-dialog",
  "plan-tab",
  "log-tab",
  "cycle-modal",
  "workout-timer",
];

// oxlint-disable-next-line typescript/no-explicit-any -- the Prism code is untyped JavaScript
type Prism = Record<string, (...args: any[]) => any>;

function loadPrism(): Prism {
  const dir = fileURLToPath(new URL("../../prism/js/", import.meta.url));
  const code = PRISM_FILES.map((f) => readFileSync(`${dir}${f}.js`, "utf8")).join("\n");
  const exposed =
    "globalThis.__p = { upgrade, sessionTotals, volText, durTag, setText, calc, clockCalc," +
    " personalResults, exSessionStats, niceTicks, pdNum, isTime, entryEx," +
    " exById, exHistory, exBestKpi, exCycleGroups, copyName, cycDayState, orderedCycleSessions," +
    " parseDur, clockFace, strengthFormulaDesc, sessionHistoryDays, shiftMonth, lastDayIn," +
    " setCycUI: (v) => { cycUI = v; }," +
    " setState: (s) => { state = s; } };";
  const context = vm.createContext({
    window: { matchMedia: () => ({ matches: false }) },
    document: { querySelector: () => null, addEventListener: () => undefined },
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: () => null, setItem: () => undefined },
  });
  vm.runInContext(`${code}\n${exposed}`, context);
  return context["__p"] as Prism;
}

const prism = loadPrism();

/* Same JSON on both sides: vm objects come from another realm, so compare their JSON. */
const json = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

function readRealData(path: string): unknown {
  const text = readFileSync(path, "utf8");
  if (path.endsWith(".json")) return JSON.parse(text);
  const box = vm.createContext({ window: {} as Record<string, unknown> });
  vm.runInContext(text, box);
  return (box["window"] as Record<string, unknown>)["WT_SEED"];
}

const sources: [string, unknown][] = [
  ["embedded-exercise data", LEGACY_EMBEDDED],
  ["library data", LEGACY_LIBRARY],
];
const realPath = process.env["WT_PARITY_DATA"];
if (realPath) sources.push([`real data (${realPath})`, readRealData(realPath)]);

type PrismEntry = { name?: string; bw?: boolean };
type PrismCycle = { id: string; sessions: { entries: Record<string, PrismEntry> }[] };

/* Prism copies an exercise's name and bw onto each log entry; the port keeps the id alone. */
const withoutCopies = (entries: Record<string, PrismEntry>) =>
  Object.fromEntries(
    Object.entries(entries).map(([slot, { name: _name, bw: _bw, ...en }]) => [slot, en]),
  );

/* The history fields both sides share (the port adds a set's place, `at`). */
const pick = (r: Record<string, unknown>) => ({
  date: r["date"],
  cycleId: r["cycleId"],
  day: r["day"],
  dayColor: r["dayColor"],
  skip: r["skip"],
  chips: (r["chips"] as { text: string; val: number; expr: string }[]).map((c) => ({
    text: c.text,
    val: c.val,
    expr: c.expr,
  })),
  total: r["total"],
  maxSet: r["maxSet"],
  load: r["load"],
  delta: r["delta"],
});

describe.each(sources)("Prism parity on %s", (_label, raw) => {
  const ours = upgrade(raw);
  const theirs = prism["upgrade"](json(raw));
  beforeEach(() => prism["setState"](theirs));

  it("upgrades to the same stored JSON", () => {
    const old = json(theirs) as { exercises: { id: string }[]; cycles: PrismCycle[] };
    for (const c of old.cycles)
      for (const sess of c.sessions) sess.entries = withoutCopies(sess.entries);
    // The port adds a deleted record for an exercise that only the logs still know.
    const known = new Set(old.exercises.map((x) => x.id));
    const added = ours.exercises.filter((x) => !known.has(x.id));
    expect(added.every((x) => x.deleted)).toBe(true);
    const exercises = ours.exercises.filter((x) => known.has(x.id));
    expect(json({ ...ours, exercises })).toEqual(old);
  });

  it("totals every session the same", () => {
    for (const c of ours.cycles)
      for (const sess of c.sessions) {
        expect(volText(ours, sess)).toBe(prism["volText"](json(sess)));
        expect(durTag(sess)).toBe(prism["durTag"](json(sess)));
      }
  });

  it("shows every logged set the same", () => {
    for (const c of ours.cycles)
      for (const sess of c.sessions)
        for (const [slot, en] of Object.entries(sess.entries)) {
          const byTime = isTime(exById(ours, entryEx(slot, en)));
          en.sets.forEach((_v, i) => {
            expect(setText(en, i, byTime)).toBe(prism["setText"](json(en), i, byTime));
          });
        }
  });

  it("lists the calendar's sessions by date the same", () => {
    const mine = sessionDays(ours);
    const old = json(prism["sessionHistoryDays"]()) as Record<
      string,
      { label: string; right: string }[]
    >;
    expect(Object.keys(mine).sort()).toEqual(Object.keys(old).sort());
    for (const [date, rows] of Object.entries(mine)) {
      // The port shows the time with a line clock, so its row keeps it apart; Prism's text joins it.
      const asPrism = rows.map((r) => [r.label, r.right + (r.dur ? ` · ⏱ ${r.dur}` : "")]);
      expect(asPrism).toEqual(old[date].map((r) => [r.label, r.right]));
      const month = date.slice(0, 7);
      expect(lastDayIn(mine, month)).toBe(prism["lastDayIn"](old, month));
    }
  });

  it("gives the same strength numbers per exercise and session", () => {
    const bodyWeight = pdNum(ours.personal, "weight");
    // Prism matches by name, so it mixes exercises that share one; the port keeps them apart.
    const shared = (name: string) => ours.exercises.filter((x) => x.name === name).length > 1;
    for (const x of ours.exercises.filter((e) => !shared(e.name)))
      ours.cycles.forEach((c, i) =>
        c.sessions.forEach((sess, j) => {
          const mine = exSessionStats(ours, sess, x.id, isTime(x), bodyWeight);
          const theirSession = json(theirs.cycles[i].sessions[j]);
          const old = prism["exSessionStats"](theirSession, x.name, isTime(x), bodyWeight);
          expect(json(mine)).toEqual(json(old));
        }),
      );
  });
  it("gives every exercise the same logged history, best set and cycle groups", () => {
    const ids = new Set(ours.exercises.map((x) => x.id));
    for (const c of ours.cycles)
      for (const sess of c.sessions)
        for (const [slot, en] of Object.entries(sess.entries)) ids.add(entryEx(slot, en));
    for (const id of ids) {
      const mine = exHistory(ours, id);
      const old = json(prism["exHistory"](id)) as Record<string, unknown>[];
      expect(json(mine.map((r) => pick(r)))).toEqual(old.map(pick));
      const byTime = isTime(exById(ours, id));
      const active = mine.filter((r) => !r.skip && r.chips.length);
      const oldActive = prism["exHistory"](id).filter(
        (r: { skip: boolean; chips: unknown[] }) => !r.skip && r.chips.length,
      );
      expect(bestKpi(active, byTime)).toEqual(json(prism["exBestKpi"](oldActive, byTime)));
      const groups = cycleGroups(mine, byTime).map((g) => [g.id, g.summary]);
      const oldGroups = (
        json(prism["exCycleGroups"](prism["exHistory"](id), byTime)) as {
          id: string;
          summary: string;
        }[]
      ).map((g) => [g.id, g.summary]);
      expect(groups).toEqual(oldGroups);
    }
  });
  it("opens every cycle day's session draft the same, and orders sessions the same", () => {
    const day = "2030-01-01";
    for (const c of ours.cycles) {
      expect(json(orderedSessions(c))).toEqual(json(prism["orderedCycleSessions"](json(c))));
      for (const d of c.days) {
        prism["setCycUI"]({ id: c.id, days: {} });
        const old = json(
          prism["cycDayState"](
            theirs.cycles.find((x: { id: string }) => x.id === c.id),
            d.id,
          ),
        ) as {
          date: string;
          draft: Record<string, PrismEntry>;
        };
        const mine = openDay(ours, c, d.id, day);
        expect(json(mine.entries)).toEqual(withoutCopies(old.draft));
        if (mine.date !== day) expect(mine.date).toBe(old.date);
      }
    }
  });
});

describe("Prism parity on formulas, calculators and gridlines", () => {
  const formulas = [
    "8+2",
    "7*3",
    "2*(3+4)",
    "-5",
    "1/0",
    "8+",
    "()",
    "0.1+0.2",
    "3,5*2",
    "2**3",
    "",
  ];
  it.each(formulas)("calc(%j)", (f) => {
    expect(Object.is(calc(f), prism["calc"](f))).toBe(true);
  });

  const clocks = ["1:30", "1:02:03", "45", "1:30+30", "2*1:00", "1:3"];
  it.each(clocks)("clockCalc(%j)", (f) => {
    expect(Object.is(clockCalc(f), prism["clockCalc"](f))).toBe(true);
  });

  const people: Personal[] = [
    { height: 180, weight: 75, gender: "m", age: 31, freq: 4 },
    { height: "165", weight: "52.5", gender: "f", age: "45", freq: "0" },
    { height: "", weight: 90, gender: "m", age: "", freq: 20 },
    { height: 99, weight: 400, gender: "f", age: 14, freq: "" },
  ];
  it.each(people)("personalResults(%j)", (p) => {
    const mine = personalResults(p);
    const old = prism["personalResults"](p);
    expect(mine.bmi).toBe(old.bmi);
    expect(mine.range).toEqual(old.range && [...old.range]);
    expect(mine.bmr).toBe(old.bmr);
    expect(mine.tdee).toBe(old.tdee);
    expect(mine.protein).toEqual(old.protein && [...old.protein]);
    expect(mine.act?.factor).toBe(old.act?.[1]);
  });

  it.each([
    [false, false, null],
    [true, false, 75],
    [true, true, null],
    [false, true, 80],
  ])("strengthFormulaDesc(bw %s, time %s, weight %s)", (bw, time, weight) => {
    expect(strengthFormulaDesc(bw, time, weight)).toBe(
      prism["strengthFormulaDesc"](bw, time, weight),
    );
  });

  it.each([
    ["2026-01", -1],
    ["2026-12", 1],
    ["2026-06", -18],
  ] as const)("shiftMonth(%s, %i)", (ym, n) => {
    expect(shiftMonth(ym, n)).toBe(prism["shiftMonth"](ym, n));
  });

  it("names copies the same way", () => {
    const taken = new Set(["Pull (copy)", "Pull (copy 2)"]);
    expect(copyName("Pull", (n) => taken.has(n))).toBe(
      prism["copyName"]("Pull", (n: string) => taken.has(n)),
    );
  });

  const durations = ["", "45", "1:30", "1:02:03", "2+3", "1:00+30", "-5", "abc", "0.5"];
  it.each(durations)("parseDur(%j)", (t) => {
    expect(Object.is(parseDur(t), prism["parseDur"](t))).toBe(true);
  });

  it.each([0, 5, 59, 60, 3120, 4500])("clockFace(%d)", (n) => {
    expect(clockFace(n)).toBe(prism["clockFace"](n));
  });

  const maxima = [0, 0.4, 1, 7, 12, 99, 101, 1234, 59, 61, 3599, 7300, 50000];
  it.each(maxima)("niceTicks(%d)", (m) => {
    expect(niceTicks(m)).toEqual(json(prism["niceTicks"](m, false)));
    expect(niceTicks(m, true)).toEqual(json(prism["niceTicks"](m, true)));
  });
});
