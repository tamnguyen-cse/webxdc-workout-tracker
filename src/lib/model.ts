/**
 * Reading the data (lookups, totals, how a record reads) and the pure changes shared by
 * several tabs: archive and restore, the default plan, a cycle's Done status, day order.
 * Every change returns a new state and leaves its input alone.
 */
import { entryEx, isTime } from "@/lib/migrations";
import type {
  AppState,
  Cycle,
  Day,
  DayItem,
  Entry,
  Exercise,
  Session,
  Template,
  TemplateVersion,
} from "@/lib/types";
import { durText, fmtSecs, parseReps, parseSeconds, today } from "@/lib/units";

export type RecordKind = "ex" | "tpl" | "cyc";

/** A template's current (latest) version. */
export const curV = (t: Template): TemplateVersion => t.versions[t.versions.length - 1];

/** Records in use: not archived, and for an exercise not deleted. */
export const live = <T extends { archived?: string; deleted?: string }>(list: readonly T[]): T[] =>
  list.filter((x) => !x.archived && !x.deleted);

export const tplById = (s: AppState, id: string): Template | undefined =>
  s.templates.find((t) => t.id === id);

export const cycById = (s: AppState, id: string): Cycle | undefined =>
  s.cycles.find((c) => c.id === id);

/** The exercise with that id, a deleted one too: for naming and counting what was logged. */
export const exById = (s: AppState, id: string): Exercise | null =>
  s.exercises.find((x) => x.id === id) ?? null;

/** Every exercise the app may list, pick or open: active and archived, never deleted. */
export const library = (s: AppState): Exercise[] => s.exercises.filter((x) => !x.deleted);

/** The exercise with that id if the app may open it, else null. */
export const libraryEx = (s: AppState, id: string): Exercise | null =>
  library(s).find((x) => x.id === id) ?? null;

/**
 * A day's exercises without deleted ones. Deleting strips them from every day, but a plan or
 * cycle synced from an older copy can bring one back.
 */
export const dayItems = (s: AppState, day: Pick<Day, "items"> | undefined): DayItem[] =>
  (day?.items ?? []).filter((it) => !exById(s, it.ex)?.deleted);

/** The default plan: the one `defaultPlanId` names while it is active, else the first active one. */
export function defaultTpl(s: AppState): Template | null {
  const ts = live(s.templates);
  return ts.find((t) => t.id === s.defaultPlanId) ?? ts[0] ?? null;
}

export const exCount = (s: AppState, days: readonly Day[]): number =>
  days.reduce((n, d) => n + dayItems(s, d).length, 0);

/** An exercise's name; a deleted one keeps its record, so its logs still read. */
export const exName = (s: AppState, id: string): string =>
  exById(s, id)?.name ?? "(removed from library)";

/** Whether the entry holds any set. */
export const hasSets = (en: Entry): boolean => (en.sets || []).some((v) => String(v).trim());

/**
 * Whether any cycle, archived ones included, holds a set logged for the exercise. A skipped entry
 * that holds sets counts: unskipping it shows them again.
 */
export const hasLoggedSets = (s: AppState, exId: string): boolean =>
  s.cycles.some((c) =>
    c.sessions.some((sess) =>
      Object.entries(sess.entries || {}).some(
        ([slot, en]) => entryEx(slot, en) === exId && hasSets(en),
      ),
    ),
  );

/** How many cycles have a day that uses the exercise. */
export const cyclesUsing = (s: AppState, exId: string): number =>
  s.cycles.filter((c) => c.days.some((d) => (d.items || []).some((i) => i.ex === exId))).length;

/** Names of the default plan's current days that use the exercise. */
export function usedIn(s: AppState, exId: string): string[] {
  const t = defaultTpl(s);
  if (!t) return [];
  return curV(t)
    .days.filter((d) => (d.items || []).some((i) => i.ex === exId))
    .map((d) => d.name);
}

export function dayName(c: Cycle, dayId: string): string {
  return c.days.find((x) => x.id === dayId)?.name ?? "?";
}

/**
 * Reps and seconds of a session, counted apart: a time-counted exercise's sets are seconds and
 * never reach the reps total. Skipped entries count for neither.
 */
export function sessionTotals(s: AppState, sess: Session): { reps: number; secs: number } {
  let reps = 0;
  let secs = 0;
  for (const [slot, e] of Object.entries(sess.entries || {})) {
    if (e.skip) continue;
    const byTime = isTime(exById(s, entryEx(slot, e)));
    for (const v of e.sets) {
      if (byTime) secs += parseSeconds(v);
      else reps += parseReps(v);
    }
  }
  return { reps, secs };
}

/** "120 reps", "1:30", "120 reps · 1:30" or "0 reps": one session or several summed. */
export function volText(s: AppState, sessions: Session | readonly Session[]): string {
  const list = Array.isArray(sessions) ? sessions : [sessions as Session];
  let reps = 0;
  let secs = 0;
  for (const sess of list) {
    const t = sessionTotals(s, sess);
    reps += t.reps;
    secs += t.secs;
  }
  const out: string[] = [];
  if (reps) out.push(`${reps} reps`);
  if (secs) out.push(fmtSecs(secs));
  return out.join(" · ") || "0 reps";
}

/** "52 min": the workout time of one session or several summed; "" when none timed. */
export function durOf(sessions: Session | readonly Session[]): string {
  const list = Array.isArray(sessions) ? sessions : [sessions as Session];
  const secs = list.reduce((n, x) => n + (Number(x.dur) || 0), 0);
  return secs ? durText(secs) : "";
}

/** What a logged set shows: its formula as typed, else its value (seconds as 45s / 1:30). */
export function setText(en: Entry, i: number, byTime: boolean): string {
  const v = en.sets[i];
  const formula = en.expr?.[`sets.${i}`];
  if (formula) return formula;
  return byTime && typeof v === "number" ? fmtSecs(v) : String(v ?? "");
}

export type Load = { bw: boolean; wt: number };

/** A plan item's or entry's load: `bw` from the exercise, `wt` its own. */
export function itemLoad(it: Pick<DayItem, "wt">, x: Exercise | null): Load {
  return { bw: !!x?.bw, wt: Number(it.wt) || 0 };
}

/** "bodyweight + 10 kg", "bodyweight", "12.5 kg", or "" for no load. */
export function loadText(load: Load): string {
  if (load.bw) return "bodyweight" + (load.wt ? ` + ${load.wt} kg` : "");
  return load.wt ? `${load.wt} kg` : "";
}

/** Sessions across all cycles, for a backup's summary. */
export const sessionCount = (s: { cycles: readonly { sessions?: readonly unknown[] }[] }): number =>
  s.cycles.reduce((n, c) => n + (c.sessions || []).length, 0);

/* ---- changes ---- */

function edit(s: AppState, change: (draft: AppState) => void): AppState {
  const draft = structuredClone(s);
  change(draft);
  return draft;
}

/* A deleted exercise is no record to archive or restore. */
function recordIn(s: AppState, kind: RecordKind, id: string): { archived?: string } | undefined {
  if (kind === "ex") return libraryEx(s, id) ?? undefined;
  return kind === "tpl" ? tplById(s, id) : cycById(s, id);
}

/**
 * `after`, a change to the plans of `before`, with its default settled: the same plan while it is
 * active, else the first active one, else none.
 */
export function keepDefault(before: AppState, after: AppState): AppState {
  const { defaultPlanId: _old, ...rest } = after;
  const was = defaultTpl(before)?.id;
  const id = defaultTpl({ ...after, defaultPlanId: was })?.id;
  return id === undefined ? rest : { ...rest, defaultPlanId: id };
}

/**
 * Archives a record on `day`: it leaves lists, pickers and "new" flows but keeps its history.
 * When the default plan is archived, the first active one takes over. The caller stops a timer
 * running on a cycle.
 */
export function archiveRecord(s: AppState, kind: RecordKind, id: string, day = today()): AppState {
  const after = edit(s, (d) => {
    const x = recordIn(d, kind, id);
    if (!x) throw new Error(`No ${kind} record with id "${id}" to archive`);
    x.archived = day;
  });
  return kind === "tpl" ? keepDefault(s, after) : after;
}

/** Restores an archived record. A restored plan becomes the default only when there is none. */
export function restoreRecord(s: AppState, kind: RecordKind, id: string): AppState {
  const after = edit(s, (d) => {
    const x = recordIn(d, kind, id);
    if (!x) throw new Error(`No ${kind} record with id "${id}" to restore`);
    delete x.archived;
  });
  return kind === "tpl" ? keepDefault(s, after) : after;
}

/**
 * Marks a cycle Done on `day` (read-only: no logging, no editing) or reopens it. The caller
 * stops a timer running on it.
 */
export function setCycleDone(s: AppState, id: string, on: boolean, day = today()): AppState {
  return edit(s, (d) => {
    const c = cycById(d, id);
    if (!c) throw new Error(`No cycle with id "${id}" to mark done`);
    if (on) c.done = day;
    else delete c.done;
  });
}

/** The list with one item moved from `from` to `to`, or null when the move is out of range. */
export function reorder<T>(list: readonly T[], from: number, to: number): T[] | null {
  if (to < 0 || to >= list.length || from < 0 || from >= list.length || from === to) return null;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
