/**
 * The Log tab: cycles (a copy of a plan version's days) and their logged sessions. A cycle
 * logs each of its days once: picking a logged day edits that session and Save overwrites it.
 * Every change returns a new state.
 */
import { keepExpr, readCalc } from "@/lib/formula";
import { copyName } from "@/lib/library";
import { isTime, slotKeys, slotOf } from "@/lib/migrations";
import { curV, dayItems, defaultTpl, exById, hasSets } from "@/lib/model";
import type { AppState, Cycle, Day, DayItem, Entry, Exercise, Session } from "@/lib/types";
import { fmtSecs, today, uid } from "@/lib/units";

/** The cycle list, the newest cycle first. */
export const logList = (list: readonly Cycle[]): Cycle[] =>
  [...list].sort((a, b) => (b.n || 0) - (a.n || 0));

const nextN = (s: AppState) => s.cycles.reduce((m, c) => Math.max(m, c.n || 0), 0) + 1;

const withCycle = (s: AppState, id: string, change: (c: Cycle) => Cycle): AppState => {
  if (!s.cycles.some((c) => c.id === id)) throw new Error(`No cycle with id "${id}"`);
  return { ...s, cycles: s.cycles.map((c) => (c.id === id ? change(c) : c)) };
};

/* A new cycle's own copy of the days, without exercises archived or deleted since. */
const copyDays = (s: AppState, days: readonly Day[]): Day[] =>
  slotKeys(
    days.map((d) => ({
      ...d,
      items: structuredClone(dayItems(s, d).filter((it) => !exById(s, it.ex)?.archived)),
    })),
  );

const makeCycle = (s: AppState, newId: string, day: string): Cycle | null => {
  const t = defaultTpl(s);
  if (!t) return null;
  const v = curV(t);
  const n = nextN(s);
  return {
    id: newId,
    n,
    name: `Cycle ${n}`,
    templateId: t.id,
    templateV: v.v,
    created: day,
    days: copyDays(s, v.days),
    sessions: [],
  };
};

/**
 * A new cycle from the default plan's current version: "Cycle <n>", its days copied, no
 * sessions. Null when no active plan exists.
 */
export function newCycle(
  s: AppState,
  newId = uid(),
  day = today(),
): { state: AppState; id: string } | null {
  const c = makeCycle(s, newId, day);
  return c ? { state: { ...s, cycles: [...s.cycles, c] }, id: newId } : null;
}

/** A new cycle with the same plan, version and days (order included), but no sessions. */
export function duplicateCycle(s: AppState, id: string, newId = uid(), day = today()) {
  const c = s.cycles.find((x) => x.id === id);
  if (!c) throw new Error(`No cycle with id "${id}" to duplicate`);
  const base = (c.name || "Cycle").trim() || "Cycle";
  const copy: Cycle = {
    id: newId,
    n: nextN(s),
    name: copyName(base, (nm) => s.cycles.some((y) => y.name === nm)),
    templateId: c.templateId,
    templateV: c.templateV,
    created: day,
    days: copyDays(s, c.days),
    sessions: [],
  };
  return { state: { ...s, cycles: [...s.cycles, copy] }, id: newId };
}

/** Deletes a cycle with its sessions. The caller stops a timer running on it. */
export const deleteCycle = (s: AppState, id: string): AppState => ({
  ...s,
  cycles: s.cycles.filter((c) => c.id !== id),
});

/** The session that logs a day: the newest, when data from before 2026-11-08 holds two. */
export function daySession(c: Cycle, dayId: string): Session | undefined {
  return c.sessions
    .filter((x) => x.dayId === dayId)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

/**
 * The newest log of this day in another cycle of the same plan, any version: versions keep their
 * day ids. A duplicated plan keeps them too, so the day id alone would find the original's logs.
 */
export function lastDayLog(s: AppState, c: Cycle, dayId: string): { c: Cycle; s: Session } | null {
  let best: { c: Cycle; s: Session } | null = null;
  for (const o of s.cycles) {
    if (o.id === c.id || o.templateId !== c.templateId) continue;
    for (const sess of o.sessions)
      if (sess.dayId === dayId && (!best || sess.date > best.s.date)) best = { c: o, s: sess };
  }
  return best;
}

/** The cycle's sessions in day order, the newest first within a day. */
export function orderedSessions(c: Cycle): Session[] {
  const order = new Map(c.days.map((d, i) => [d.id, i]));
  return [...c.sessions].sort((a, b) => {
    const ia = order.get(a.dayId) ?? Infinity;
    const ib = order.get(b.dayId) ?? Infinity;
    return ia - ib || b.date.localeCompare(a.date);
  });
}

/** A session's entries in the day's order, then any the day no longer lists. */
export function orderedEntries(
  day: Day | undefined,
  entries: Record<string, Entry>,
): [string, Entry][] {
  const out: [string, Entry][] = [];
  const seen = new Set<string>();
  for (const it of day?.items ?? []) {
    const slot = slotOf(it);
    if (Object.hasOwn(entries, slot)) {
      out.push([slot, entries[slot]]);
      seen.add(slot);
    }
  }
  for (const [slot, en] of Object.entries(entries)) if (!seen.has(slot)) out.push([slot, en]);
  return out;
}

/** "Target: 12 · notes" (or "Target: 45s"): the plan day's target and notes, else the Workout notes. */
export function planLine(it: DayItem, x: Exercise | null): string {
  const notes = it.notes || x?.notes || "";
  const target = it.reps ? `Target: ${isTime(x) ? fmtSecs(it.reps) : it.reps}` : "";
  return [target, notes].filter(Boolean).join(" · ");
}

/* ---- the session editor: one draft per day, Save writes the edited ones ---- */

export type DayDraft = {
  date: string;
  entries: Record<string, Entry>;
  dirty: boolean;
  /** Set fields whose text cannot be worked out, by "<slot>.<i>": Save refuses while any. */
  bad: Record<string, string>;
  /** A time typed or reset in the editor for a day whose clock is not the running timer. */
  dur?: number;
  /** Bumped when the fields are reset (Clear), so they show the draft again. */
  version: number;
};

export type CycleDraft = {
  id: string;
  name: string;
  dayId: string | null;
  days: Record<string, DayDraft>;
  /** A new cycle not yet saved in `state.cycles`; Save adds it. */
  pending?: Cycle;
  /** Whether a day or exercise was reordered on a pending cycle. */
  moved?: boolean;
};

const own = (it: DayItem) => (it.key ? { ex: it.ex } : {});

/** Empty entries for a day: the planned number of sets, the weight from the plan. */
export function blankEntries(s: AppState, day: Day | undefined): Record<string, Entry> {
  const out: Record<string, Entry> = {};
  for (const it of dayItems(s, day))
    out[slotOf(it)] = {
      sets: Array.from({ length: it.sets || 3 }, () => ""),
      note: "",
      skip: false,
      wt: Number(it.wt) || 0,
      ...own(it),
    };
  return out;
}

/**
 * A day's draft: its logged session to edit, or new entries whose weight carries over from the
 * newest log of this day in another cycle of its plan (else the plan's). Entries logged for
 * exercises the day no longer lists stay out of the draft; `saveCycle` keeps them.
 */
export function openDay(s: AppState, c: Cycle, dayId: string, day = today()): DayDraft {
  const existing = daySession(c, dayId);
  const src = existing ? existing.entries : lastDayLog(s, c, dayId)?.s.entries;
  const d = c.days.find((x) => x.id === dayId);
  const entries: Record<string, Entry> = {};
  for (const it of dayItems(s, d)) {
    const p = src?.[slotOf(it)];
    const wt = p && p.wt !== undefined ? Number(p.wt) || 0 : Number(it.wt || 0);
    entries[slotOf(it)] =
      existing && p
        ? {
            sets: [...p.sets],
            ...(p.expr ? { expr: structuredClone(p.expr) } : {}),
            note: p.note || "",
            skip: !!p.skip,
            wt,
            ...own(it),
          }
        : {
            sets: Array.from({ length: it.sets || 3 }, () => ""),
            note: "",
            skip: false,
            wt,
            ...own(it),
          };
  }
  return { date: existing ? existing.date : day, entries, dirty: false, bad: {}, version: 0 };
}

/** The draft with day `dayId` opened (kept as it was when already open). */
export function pickDay(s: AppState, d: CycleDraft, dayId: string, day = today()): CycleDraft {
  const c = d.pending ?? s.cycles.find((x) => x.id === d.id);
  if (!c) return d;
  if (d.days[dayId]) return { ...d, dayId };
  return { ...d, dayId, days: { ...d.days, [dayId]: openDay(s, c, dayId, day) } };
}

/**
 * The editor's draft after the session of `dayId` was deleted (`s` is the state after the
 * delete): an unedited draft of that day goes, and the open day reopens from what is left with
 * a newer version, so every input shows the new values. An edited draft is kept as it is.
 */
export function draftAfterDelete(
  s: AppState,
  d: CycleDraft,
  dayId: string,
  day = today(),
): CycleDraft {
  const old = d.days[dayId];
  if (!old || old.dirty) return d;
  const { [dayId]: _gone, ...days } = d.days;
  const rest = { ...d, days };
  if (dayId !== d.dayId) return rest;
  const reopened = pickDay(s, rest, dayId, day);
  const fresh = reopened.days[dayId];
  if (!fresh) return reopened;
  return {
    ...reopened,
    days: { ...reopened.days, [dayId]: { ...fresh, version: old.version + 1 } },
  };
}

/**
 * A draft for a new cycle from the default plan's current version, not yet added to
 * `state.cycles`. Null when no active plan exists.
 */
export function newCycleDraft(s: AppState, newId = uid(), day = today()): CycleDraft | null {
  const pending = makeCycle(s, newId, day);
  if (!pending) return null;
  const draft: CycleDraft = { id: pending.id, name: pending.name, dayId: null, days: {}, pending };
  return pending.days[0] ? pickDay(s, draft, pending.days[0].id, day) : draft;
}

/**
 * Opens the session editor on `dayId`, else the timer's day, else the first day not logged
 * yet, else the first day. Null for a done cycle, which is read-only until reopened.
 */
export function openCycleDraft(
  s: AppState,
  id: string,
  dayId?: string | null,
  timerDay?: string | null,
) {
  const c = s.cycles.find((x) => x.id === id);
  if (!c || c.done) return null;
  const pick =
    c.days.find((d) => d.id === dayId) ??
    c.days.find((d) => d.id === timerDay) ??
    c.days.find((d) => !daySession(c, d.id)) ??
    c.days[0];
  const draft: CycleDraft = { id, name: c.name, dayId: null, days: {} };
  return pick ? pickDay(s, draft, pick.id) : draft;
}

/** Changes the open day's draft; marks it edited. */
export function editDay(d: CycleDraft, change: (day: DayDraft) => DayDraft): CycleDraft {
  const cur = d.dayId ? d.days[d.dayId] : undefined;
  if (!d.dayId || !cur) return d;
  return { ...d, days: { ...d.days, [d.dayId]: { ...change(cur), dirty: true } } };
}

const withEntry = (day: DayDraft, slot: string, change: (en: Entry) => Entry): DayDraft =>
  day.entries[slot]
    ? { ...day, entries: { ...day.entries, [slot]: change(day.entries[slot]) } }
    : day;

/**
 * Reads what a set field holds: the result (reps, or seconds for a clock field), 0 or more,
 * "" when empty, and its formula. Text that cannot be worked out leaves the set as it was and
 * marks the field bad.
 */
export function typeSet(
  day: DayDraft,
  slot: string,
  i: number,
  text: string,
  clock: boolean,
): DayDraft {
  const key = `${slot}.${i}`;
  const { [key]: _was, ...bad } = day.bad;
  if (!text.trim())
    return withEntry({ ...day, bad }, slot, (en) =>
      keepExpr({ ...en, sets: en.sets.map((v, j) => (j === i ? "" : v)) }, `sets.${i}`, ""),
    );
  const { n, expr } = readCalc(text, clock);
  if (Number.isNaN(n)) return { ...day, bad: { ...day.bad, [key]: text } };
  return withEntry({ ...day, bad }, slot, (en) =>
    keepExpr(
      { ...en, sets: en.sets.map((v, j) => (j === i ? Math.max(0, n) : v)) },
      `sets.${i}`,
      expr,
    ),
  );
}

export const addSet = (day: DayDraft, slot: string): DayDraft =>
  withEntry(day, slot, (en) => ({ ...en, sets: [...en.sets, ""] }));

/** Removes the last set (one always stays), with its formula and any bad text. */
export function removeSet(day: DayDraft, slot: string): DayDraft {
  const en = day.entries[slot];
  if (!en || en.sets.length <= 1) return day;
  const last = en.sets.length - 1;
  const { [`${slot}.${last}`]: _gone, ...bad } = day.bad;
  return withEntry({ ...day, bad }, slot, (e) =>
    keepExpr({ ...e, sets: e.sets.slice(0, last) }, `sets.${last}`, ""),
  );
}

export const setWeight = (day: DayDraft, slot: string, raw: string): DayDraft =>
  withEntry(day, slot, (en) => ({ ...en, wt: Math.max(0, Number(raw.replace(",", ".")) || 0) }));

export const setNote = (day: DayDraft, slot: string, note: string): DayDraft =>
  withEntry(day, slot, (en) => ({ ...en, note }));

export const setSkip = (day: DayDraft, slot: string, skip: boolean): DayDraft =>
  withEntry(day, slot, (en) => ({ ...en, skip }));

/** Empties the day's entries (Clear), back to the planned sets. */
export function clearDay(s: AppState, c: Cycle, day: DayDraft, dayId: string): DayDraft {
  return {
    ...day,
    entries: blankEntries(
      s,
      c.days.find((d) => d.id === dayId),
    ),
    bad: {},
    version: day.version + 1,
  };
}

/** The first open day with a set that cannot be worked out. */
export const badDayId = (d: CycleDraft): string | undefined =>
  Object.keys(d.days).find((id) => Object.keys(d.days[id].bad).length > 0);

/** Whether the editor holds anything Save would write (or an unsaved reorder). */
export function cycleDirty(s: AppState, d: CycleDraft): boolean {
  const c = d.pending ?? s.cycles.find((x) => x.id === d.id);
  return (
    !!c && (!!d.moved || d.name.trim() !== c.name || Object.values(d.days).some((x) => x.dirty))
  );
}

/** The days Save writes: every edited one, else the open day. */
export function daysToSave(d: CycleDraft): string[] {
  const dirty = Object.keys(d.days).filter((id) => d.days[id].dirty);
  if (dirty.length) return dirty;
  return d.dayId && d.days[d.dayId] ? [d.dayId] : [];
}

/**
 * The entries Save writes: the draft's, plus any logged one the day no longer lists, such as a
 * deleted exercise's. The editor does not show those, so neither Save nor Clear may drop them.
 */
function entriesToSave(
  s: AppState,
  day: Day | undefined,
  draft: Record<string, Entry>,
  logged: Record<string, Entry>,
): Record<string, Entry> {
  const listed = new Set(dayItems(s, day).map(slotOf));
  const out: Record<string, Entry> = {};
  // A slot that left the day while the editor was open counts only when it holds sets.
  for (const [slot, en] of Object.entries(draft))
    if (listed.has(slot) || hasSets(en)) out[slot] = en;
  for (const [slot, en] of Object.entries(logged)) if (!Object.hasOwn(out, slot)) out[slot] = en;
  return structuredClone(out);
}

const applyDaysToCycle = (
  s: AppState,
  c: Cycle,
  d: CycleDraft,
  durs: Record<string, number>,
): Cycle => {
  let sessions = [...c.sessions];
  for (const [dayId, dur] of Object.entries(durs)) {
    const day = d.days[dayId];
    if (!day) continue;
    const existing = daySession(c, dayId);
    const cycleDay = c.days.find((x) => x.id === dayId);
    const entries = entriesToSave(s, cycleDay, day.entries, existing?.entries ?? {});
    const timed = dur ? { dur } : {};
    if (existing) {
      const { dur: _old, ...rest } = existing;
      const updated: Session = { ...rest, entries, date: day.date, ...timed };
      sessions = sessions.map((x) => (x === existing ? updated : x));
    } else sessions.push({ date: day.date, dayId, entries, ...timed });
  }
  return { ...c, name: d.name.trim() || c.name, sessions };
};

/**
 * Saves a cycle (adding `d.pending` to `state.cycles` when creating a new one) and each day in
 * `durs` (its seconds of workout time, 0 = not timed), overwriting the day's logged session
 * (see `entriesToSave`) or adding one.
 *
 * @throws Error when a set cannot be worked out.
 */
export function saveCycle(s: AppState, d: CycleDraft, durs: Record<string, number>): AppState {
  if (badDayId(d))
    throw new Error(
      "A set can't be worked out: fix the field with the red ring (e.g. 16+2 or 3x5).",
    );
  if (d.pending) {
    const saved = applyDaysToCycle(s, { ...d.pending, n: nextN(s) }, d, durs);
    return { ...s, cycles: [...s.cycles, saved] };
  }
  return withCycle(s, d.id, (c) => applyDaysToCycle(s, c, d, durs));
}

/** Deletes the session logged on `date` for `dayId`. */
export const deleteSession = (
  s: AppState,
  cycleId: string,
  date: string,
  dayId: string,
): AppState =>
  withCycle(s, cycleId, (c) => ({
    ...c,
    sessions: c.sessions.filter((x) => !(x.date === date && x.dayId === dayId)),
  }));

const reorderDays = (c: Cycle, from: number, to: number): Cycle => {
  if (to < 0 || to >= c.days.length || from === to) return c;
  const days = [...c.days];
  const [moved] = days.splice(from, 1);
  days.splice(to, 0, moved);
  return { ...c, days };
};

const reorderItems = (c: Cycle, dayId: string, from: number, to: number): Cycle => {
  const target = c.days.find((day) => day.id === dayId);
  if (!target || to < 0 || to >= target.items.length || from === to) return c;
  return {
    ...c,
    days: c.days.map((day) => {
      if (day.id !== dayId) return day;
      const items = [...day.items];
      const [moved] = items.splice(from, 1);
      items.splice(to, 0, moved);
      return { ...day, items };
    }),
  };
};

/** Moves a day on an unsaved cycle draft without writing to `state.cycles`. */
export function movePendingDay(d: CycleDraft, from: number, to: number): CycleDraft {
  if (!d.pending) return d;
  const pending = reorderDays(d.pending, from, to);
  return pending === d.pending ? d : { ...d, pending, moved: true };
}

/** Moves an exercise on an unsaved cycle draft without writing to `state.cycles`. */
export function movePendingItem(
  d: CycleDraft,
  dayId: string,
  from: number,
  to: number,
): CycleDraft {
  if (!d.pending) return d;
  const pending = reorderItems(d.pending, dayId, from, to);
  return pending === d.pending ? d : { ...d, pending, moved: true };
}

/** Moves a cycle's day; the cycle owns its days, so this saves at once. */
export const moveCycleDay = (s: AppState, cycleId: string, from: number, to: number): AppState =>
  withCycle(s, cycleId, (c) => reorderDays(c, from, to));

/** Moves an exercise within a cycle day; saved at once, slots (and so logs) stay put. */
export const moveCycleItem = (
  s: AppState,
  cycleId: string,
  dayId: string,
  from: number,
  to: number,
): AppState => withCycle(s, cycleId, (c) => reorderItems(c, dayId, from, to));
