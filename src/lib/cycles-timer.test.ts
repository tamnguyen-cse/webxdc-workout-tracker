import { describe, expect, it, onTestFinished, vi } from "vitest";

import {
  addSet,
  clearDay,
  badDayId,
  cycleDirty,
  daysToSave,
  deleteCycle,
  deleteSession,
  draftAfterDelete,
  duplicateCycle,
  editDay,
  logList,
  moveCycleDay,
  moveCycleItem,
  movePendingDay,
  movePendingItem,
  newCycle,
  newCycleDraft,
  openCycleDraft,
  orderedEntries,
  pickDay,
  planLine,
  removeSet,
  saveCycle,
  setNote,
  setSkip,
  setWeight,
  typeSet,
} from "@/lib/cycles";
import { deleteExercise } from "@/lib/library";
import { upgrade } from "@/lib/migrations";
import { setCycleDone } from "@/lib/model";
import { duplicatePlan, setDefault } from "@/lib/plans";
import { LEGACY_LIBRARY } from "@/lib/test-fixtures";
import {
  activeTimer,
  clockFace,
  commitsTypedTime,
  isTimerDay,
  liveStartedAt,
  loadTimer,
  orphaned,
  parseDur,
  saveTimer,
  settledTimer,
  timerSecs,
  toggled,
  type Timer,
} from "@/lib/timer";
import { TIMERS_KEY } from "@/lib/store";
import type { AppState } from "@/lib/types";

const state = setDefault(upgrade(LEGACY_LIBRARY), "t1");
const DAY = "2026-12-10";

/* The weight Push-up opens with on `dayId` "d1" of cycle `id`, where nothing is logged. */
const opens = (s: AppState, id: string) => openCycleDraft(s, id, "d1")!.days["d1"].entries["p"].wt;

describe("cycles", () => {
  it("starts a numbered cycle from the default plan, newest listed first", () => {
    const made = newCycle(state, "c2", DAY);
    expect(made?.state.cycles.at(-1)).toMatchObject({
      id: "c2",
      n: 1,
      name: "Cycle 1",
      templateId: "t1",
      templateV: 1,
    });
    const again = newCycle(made!.state, "c3", DAY);
    expect(logList(again!.state.cycles).map((c) => c.id)[0]).toBe("c3");
    expect(newCycle(upgrade({ templates: [], cycles: [] }), "x")).toBeNull();
  });

  it("keeps a new cycle draft out of state until Save, supporting reorders and carried weights", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${DAY}T12:00:00`));
    onTestFinished(() => void vi.useRealTimers());

    expect(newCycleDraft(upgrade({ templates: [], cycles: [] }), "x", DAY)).toBeNull();

    const draft = newCycleDraft(state, "c2", DAY)!;
    expect(state.cycles).toHaveLength(1);
    expect(draft.pending).toMatchObject({
      id: "c2",
      n: 1,
      name: "Cycle 1",
      templateId: "t1",
      templateV: 1,
      created: DAY,
    });
    expect(draft.dayId).toBe("d1");
    expect(draft.days["d1"].entries["p"].wt).toBe(5);
    expect(cycleDirty(state, draft)).toBe(false);

    // Out-of-bounds reorders leave dirty false; real reorders mark it dirty.
    expect(movePendingDay(draft, 0, 5)).toBe(draft);
    expect(movePendingItem(draft, "d1", 0, -1)).toBe(draft);
    const reordered = movePendingItem(draft, "d1", 0, 2);
    expect(reordered.pending?.days[0].items.map((i) => i.ex)).toEqual(["h", "r", "p"]);
    expect(cycleDirty(state, reordered)).toBe(true);
    expect(state.cycles).toHaveLength(1);

    // Rename, type a set, save into a state that gained another cycle meanwhile.
    const edited = editDay({ ...reordered, name: "Block B" }, (day) =>
      typeSet(day, "p", 0, "10", false),
    );
    const later = newCycle(state, "c-other", DAY)!.state;
    const saved = saveCycle(later, edited, { d1: 900 });
    const created = saved.cycles.at(-1)!;
    expect(created).toMatchObject({ id: "c2", n: 2, name: "Block B" });
    expect(created.days[0].items.map((i) => i.ex)).toEqual(["h", "r", "p"]);
    expect(created.sessions).toHaveLength(1);
    expect(created.sessions[0]).toMatchObject({ date: DAY, dayId: "d1", dur: 900 });
    expect(created.sessions[0].entries["p"].sets[0]).toBe(10);

    // Editing a missing non-pending cycle still throws.
    expect(() =>
      saveCycle(state, { id: "missing", name: "Ghost", dayId: null, days: {} }, {}),
    ).toThrow('No cycle with id "missing"');
  });

  it("duplicates a cycle's days without its sessions", () => {
    const made = duplicateCycle(state, "c1", "c9", DAY);
    const copy = made.state.cycles.at(-1)!;
    expect(copy).toMatchObject({ name: "Cycle 1 (copy)", sessions: [], created: DAY });
    expect(copy.days[0].items.map((i) => i.key)).toEqual([undefined, undefined, "p~2"]);
  });

  it("opens the requested day, else the first one not logged", () => {
    const d = openCycleDraft(state, "c1");
    expect(d?.dayId).toBe("d1");
    const entry = d!.days["d1"].entries["p"];
    expect(entry.sets).toEqual([12, 11, ""]);
    expect(entry.skip).toBe(true);
    expect(d!.days["d1"].date).toBe("2026-10-04");
    expect(
      openCycleDraft({ ...state, cycles: [{ ...state.cycles[0], done: DAY }] }, "c1"),
    ).toBeNull();
  });

  it("opens a logged day as it was saved, blank sets for what it did not log", () => {
    const { date, entries } = openCycleDraft(state, "c1", "d1")!.days["d1"];
    expect(date).toBe("2026-10-04");
    expect(entries).toEqual({
      p: { sets: [12, 11, ""], note: "", skip: true, wt: 5 },
      h: { sets: [30, 60], expr: { "sets.1": "30+30" }, note: "", skip: false, wt: 0 },
      "p~2": { ex: "p", sets: ["", ""], note: "", skip: false, wt: 10 },
    });
  });

  it("reads typed sets: a formula keeps its text, bad text marks the field", () => {
    let d = openCycleDraft(state, "c1")!;
    d = editDay(d, (day) => typeSet(day, "p", 0, "8+2", false));
    expect(d.days["d1"].entries["p"].sets[0]).toBe(10);
    expect(d.days["d1"].entries["p"].expr).toEqual({ "sets.0": "8+2" });
    d = editDay(d, (day) => typeSet(day, "p", 0, "8+", false));
    expect(d.days["d1"].bad).toEqual({ "p.0": "8+" });
    expect(badDayId(d)).toBe("d1");
    expect(() => saveCycle(state, d, { d1: 0 })).toThrow("can't be worked out");
    d = editDay(d, (day) => typeSet(day, "p", 0, "", false));
    expect(d.days["d1"].entries["p"].sets[0]).toBe("");
    expect(d.days["d1"].bad).toEqual({});
    d = editDay(d, (day) => typeSet(day, "h", 0, "1:30", true));
    expect(d.days["d1"].entries["h"].sets[0]).toBe(90);
  });

  it("adds and removes sets, keeping at least one", () => {
    let day = openCycleDraft(state, "c1")!.days["d1"];
    day = addSet(day, "h");
    expect(day.entries["h"].sets).toHaveLength(3);
    day = removeSet(removeSet(removeSet(day, "h"), "h"), "h");
    expect(day.entries["h"].sets).toHaveLength(1);
    expect(day.entries["h"].expr).toBeUndefined();
  });

  it("saves edited days over their session, with the workout time", () => {
    let d = openCycleDraft(state, "c1")!;
    expect(cycleDirty(state, d)).toBe(false);
    expect(daysToSave(d)).toEqual(["d1"]);
    d = editDay(d, (day) =>
      setNote(setWeight(setSkip(day, "h", true), "p", "12.5"), "p", "felt good"),
    );
    expect(cycleDirty(state, d)).toBe(true);
    const s = saveCycle(state, { ...d, name: "  Block A " }, { d1: 1800 });
    const c = s.cycles[0];
    expect(c.name).toBe("Block A");
    expect(c.sessions).toHaveLength(2);
    const saved = c.sessions.find((x) => x.date === "2026-10-04")!;
    expect(saved).toMatchObject({ dur: 1800 });
    expect(saved.entries["p"]).toMatchObject({ wt: 12.5, note: "felt good" });
    expect(saved.entries["h"].skip).toBe(true);
    const untimed = saveCycle(state, d, { d1: 0 }).cycles[0].sessions.find(
      (x) => x.date === "2026-10-04",
    );
    expect(untimed).not.toHaveProperty("dur");
  });

  it("logs a new day as a new session, weights carried from another cycle", () => {
    // openCycleDraft dates its drafts today; pin the clock so the test passes on any day
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${DAY}T12:00:00`));
    onTestFinished(() => void vi.useRealTimers());
    const two = duplicateCycle(state, "c1", "c2", DAY).state;
    const d = pickDay(two, openCycleDraft(two, "c2")!, "d1", DAY);
    expect(d.days["d1"].entries["p"]).toMatchObject({ sets: ["", "", ""], wt: 5 });
    const s = saveCycle(two, d, { d1: 0 });
    expect(s.cycles[1].sessions).toEqual([
      { date: DAY, dayId: "d1", entries: d.days["d1"].entries },
    ]);
  });

  describe("a new cycle's weights", () => {
    /* Cycle c1 logged Push-up last at 20 kg; the plan says 5. */
    const heavy = saveCycle(
      state,
      editDay(openCycleDraft(state, "c1")!, (day) => setWeight(day, "p", "20")),
      { d1: 0 },
    );

    it("carry over to a duplicated cycle", () => {
      expect(opens(duplicateCycle(heavy, "c1", "c2", DAY).state, "c2")).toBe(20);
    });

    it("carry over between versions of one plan", () => {
      const [plan, ...rest] = heavy.templates;
      const v2 = { ...plan.versions[0], v: 2 };
      const s = {
        ...heavy,
        templates: [{ ...plan, versions: [...plan.versions, v2] }, ...rest],
      };
      const made = newCycle(s, "c2", DAY)!.state;
      expect(made.cycles.at(-1)?.templateV).toBe(2);
      expect(opens(made, "c2")).toBe(20);
    });

    it("start from the plan in a cycle of a duplicated plan, though its days share ids", () => {
      const copied = setDefault(duplicatePlan(heavy, "t1", 1, DAY, "t9").state, "t9");
      expect(opens(newCycle(copied, "c2", DAY)!.state, "c2")).toBe(5);
    });
  });

  it("deletes a session or a cycle, and moves days and exercises at once", () => {
    expect(deleteSession(state, "c1", "2026-10-02", "d1").cycles[0].sessions).toHaveLength(1);
    expect(deleteCycle(state, "c1").cycles).toEqual([]);
    const moved = moveCycleItem(state, "c1", "d1", 0, 2).cycles[0].days[0].items.map(
      (i) => i.key ?? i.ex,
    );
    expect(moved).toEqual(["h", "p~2", "p"]);
    expect(moveCycleDay(state, "c1", 0, 3)).toEqual(state);
    expect(() => deleteSession(state, "zz", "", "")).toThrow('No cycle with id "zz"');
  });

  it("reopens the open day after its session is deleted, with a newer version", () => {
    const d = openCycleDraft(state, "c1", "d1")!;
    expect(d.days["d1"].date).toBe("2026-10-04");
    const after = deleteSession(state, "c1", "2026-10-04", "d1");
    const next = draftAfterDelete(after, d, "d1", DAY);
    expect(next.days["d1"].version).toBeGreaterThan(d.days["d1"].version);
    expect(next.days["d1"].date).toBe("2026-10-02");
    expect(next.days["d1"].entries["p"].sets).toEqual([10, 10, 8]);
    const edited = editDay(d, (day) => typeSet(day, "p", 0, "9", false));
    expect(draftAfterDelete(after, edited, "d1", DAY)).toBe(edited);
    const elsewhere = { ...d, dayId: null };
    expect(draftAfterDelete(after, elsewhere, "d1", DAY).days["d1"]).toBeUndefined();
  });

  it("drafts and saves entries that name their exercise by id only", () => {
    const { p, "p~2": repeat } = openCycleDraft(state, "c1")!.days["d1"].entries;
    expect(Object.keys(p).sort()).toEqual(["note", "sets", "skip", "wt"]);
    expect(repeat).toEqual({ sets: ["", ""], note: "", skip: false, wt: 10, ex: "p" });
    const c = state.cycles[0];
    const blank = clearDay(state, c, openCycleDraft(state, "c1")!.days["d1"], "d1");
    expect(blank.entries["p"]).toEqual({ sets: ["", "", ""], note: "", skip: false, wt: 5 });
  });

  it("starts and copies cycles without exercises deleted since", () => {
    const gone = deleteExercise(state, "p", DAY);
    const stale = { ...gone, templates: state.templates, cycles: state.cycles };
    const made = newCycle(stale, "c2", DAY)!.state.cycles.at(-1)!;
    expect(made.days[0].items.map((i) => i.ex)).toEqual(["h", "r"]);
    const copy = duplicateCycle(stale, "c1", "c3", DAY).state.cycles.at(-1)!;
    expect(copy.days[0].items.map((i) => i.ex)).toEqual(["h"]);
    expect(Object.keys(openCycleDraft(stale, "c1")!.days["d1"].entries)).toEqual(["h"]);
  });

  it("reads a plan line and orders a session's entries by the day", () => {
    expect(planLine({ ex: "h", sets: 3, reps: 45 }, state.exercises[1])).toBe("Target: 45s");
    expect(planLine({ ex: "p", sets: 3, reps: 10, notes: "slow" }, null)).toBe("Target: 10 · slow");
    const c = state.cycles[0];
    const order = orderedEntries(c.days[0], {
      h: { sets: [] },
      extra: { sets: [] },
      p: { sets: [] },
    });
    expect(order.map(([slot]) => slot)).toEqual(["p", "h", "extra"]);
  });
});

describe("a session that logged an exercise deleted since", () => {
  /* The session of 2026-10-04 with both logs of Push-up, the repeat under its own key. */
  const first = state.cycles[0].sessions[0].entries["p"];
  const repeat = { ex: "p", sets: [9, 9], wt: 10 };
  const sessions = state.cycles[0].sessions.map((x) =>
    x.date === "2026-10-04" ? { ...x, entries: { ...x.entries, p: first, "p~2": repeat } } : x,
  );
  const logged = { ...state, cycles: [{ ...state.cycles[0], sessions }] };
  const gone = deleteExercise(logged, "p", DAY);
  const savedEntries = (s: typeof state) =>
    s.cycles[0].sessions.find((x) => x.date === "2026-10-04")!.entries;

  it("keeps its sets when the session is edited and saved", () => {
    const d = editDay(openCycleDraft(gone, "c1")!, (day) => typeSet(day, "h", 0, "50", true));
    expect(Object.keys(d.days["d1"].entries)).toEqual(["h"]);
    const entries = savedEntries(saveCycle(gone, d, { d1: 0 }));
    expect(entries["h"].sets[0]).toBe(50);
    expect(entries["p"]).toEqual(first);
    expect(entries["p~2"]).toEqual(repeat);
  });

  it("keeps its sets through Clear, which empties the exercises on show", () => {
    const d = editDay(openCycleDraft(gone, "c1")!, (day) =>
      clearDay(gone, gone.cycles[0], day, "d1"),
    );
    const entries = savedEntries(saveCycle(gone, d, { d1: 0 }));
    expect(entries["h"].sets).toEqual(["", "", ""]);
    expect(entries["p"]).toEqual(first);
    expect(entries["p~2"]).toEqual(repeat);
  });

  it("keeps its sets when it is deleted while the editor is open", () => {
    const open = openCycleDraft(logged, "c1")!;
    const cleared = editDay(open, (day) => clearDay(logged, logged.cycles[0], day, "d1"));
    expect(savedEntries(saveCycle(gone, cleared, { d1: 0 }))["p"]).toEqual(first);
    const typed = editDay(open, (day) => typeSet(day, "p", 0, "20", false));
    expect(savedEntries(saveCycle(gone, typed, { d1: 0 }))["p"].sets).toEqual([20, 10, 8]);
  });

  it("keeps its sets when a stale copy of the cycle still lists it", () => {
    const stale = { ...gone, cycles: logged.cycles };
    const s = saveCycle(stale, openCycleDraft(stale, "c1")!, { d1: 0 });
    expect(savedEntries(s)["p"]).toEqual(first);
  });
});

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    map,
  };
};

describe("workout timer", () => {
  const t: Timer = { cycleId: "c1", dayId: "d1", secs: 60, since: 1_000_000 };

  it("counts running time on top of the paused seconds", () => {
    expect(timerSecs(t, 1_000_000 + 30_500)).toBe(90);
    expect(timerSecs({ secs: 60, since: null }, 9e12)).toBe(60);
  });

  it("pauses and resumes", () => {
    const paused = toggled(t, 1_000_000 + 10_000);
    expect(paused).toEqual({ ...t, secs: 70, since: null });
    expect(toggled(paused, 5)).toEqual({ ...paused, since: 5 });
  });

  it("saves only a timer that holds time, and reads the old per-day format", () => {
    const s = memory();
    saveTimer(s, { ...t, secs: 0, since: null });
    expect(s.map.has(TIMERS_KEY)).toBe(false);
    saveTimer(s, t);
    expect(loadTimer(s)).toEqual(t);
    s.setItem(TIMERS_KEY, JSON.stringify({ "c1:d1": { secs: 5 }, "c1:d2": { secs: 0, since: 7 } }));
    expect(loadTimer(s)).toEqual({ cycleId: "c1", dayId: "d2", secs: 0, since: 7 });
    s.setItem(TIMERS_KEY, "{bad");
    expect(loadTimer(s)).toBeNull();
  });

  it("belongs to a live cycle day, or is orphaned", () => {
    expect(activeTimer(state, t)?.day.name).toBe("Push");
    expect(isTimerDay(t, "c1", "d1")).toBe(true);
    const done = { ...state, cycles: [{ ...state.cycles[0], done: DAY }] };
    expect(activeTimer(done, t)).toBeNull();
    expect(orphaned(done, t)).toBe(true);
    expect(orphaned(done, null)).toBe(false);
  });

  it("drops the timer of a cycle marked done, so reopening it shows none", () => {
    const s = memory();
    saveTimer(s, t);
    const done = setCycleDone(state, "c1", true, DAY);
    const kept = settledTimer(done, t);
    saveTimer(s, kept);
    expect(kept).toBeNull();
    expect(s.map.has(TIMERS_KEY)).toBe(false);
    const reopened = setCycleDone(done, "c1", false);
    expect(activeTimer(reopened, kept)).toBeNull();
    expect(settledTimer(reopened, t)).toBe(t);
  });

  it("commits a typed time on Enter only when stopped and something was typed", () => {
    expect(commitsTypedTime("Enter", false, "1:30")).toBe(true);
    expect(commitsTypedTime("Enter", true, "1:30")).toBe(false);
    expect(commitsTypedTime("Enter", false, null)).toBe(false);
    expect(commitsTypedTime("Tab", false, "1:30")).toBe(false);
  });

  it.each([
    ["", 0],
    ["45", 2700],
    ["0.5", 30],
    ["2+3", 300],
    ["1:30", 90],
    ["1:02:03", 3723],
    ["1:00+30", 90],
    ["-5", Number.NaN],
    ["abc", Number.NaN],
  ])("reads the typed time %j as %d seconds, a plain number being minutes", (text, secs) => {
    expect(parseDur(text)).toBe(secs);
  });

  it("shows a stopwatch face", () => {
    expect([0, 5, 59, 60, 3120, 4500].map(clockFace)).toEqual([
      "0:00",
      "0:05",
      "0:59",
      "1:00",
      "52:00",
      "1:15:00",
    ]);
  });

  it("starts the messenger's timer earlier by the paused seconds", () => {
    expect(liveStartedAt(t, 2_000_000)).toBe(1_000_000 - 60_000);
  });
});
