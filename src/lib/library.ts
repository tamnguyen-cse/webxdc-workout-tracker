/**
 * The Workout tab's exercise library: listing, saving, duplicating and deleting exercises.
 * Plans, cycles and logs only reference an exercise by id, so an edit here shows everywhere it
 * is used, and a delete keeps the record, marked, so its logs still have a name. Every change
 * returns a new state.
 */
import { isTime } from "@/lib/migrations";
import { archiveRecord, curV, hasLoggedSets, library, libraryEx, live } from "@/lib/model";
import type { AppState, Day, Exercise } from "@/lib/types";
import { today, uid } from "@/lib/units";

/** The fields the exercise editor edits. */
export type ExerciseDraft = {
  name: string;
  by: "reps" | "time";
  level: number;
  bw: boolean;
  notes: string;
  video: string;
};

/** The level a new exercise starts with: strength when the list has it, else the first. */
export function defaultLevelId(s: AppState): number {
  const ls = s.settings.levels;
  return ls.some((l) => l.id === 2) ? 2 : (ls[0]?.id ?? 0);
}

export const blankDraft = (s: AppState): ExerciseDraft => ({
  name: "",
  by: "reps",
  level: defaultLevelId(s),
  bw: false,
  notes: "",
  video: "",
});

export const draftOf = (x: Exercise): ExerciseDraft => ({
  name: x.name,
  by: x.by === "time" ? "time" : "reps",
  level: x.level || 0,
  bw: !!x.bw,
  notes: x.notes || "",
  video: x.video || "",
});

/** Whether the draft differs from the saved exercise (or, for a new one, holds anything). */
export function exerciseDirty(d: ExerciseDraft, x: Exercise | null): boolean {
  if (!x) return !!(d.name.trim() || d.notes.trim() || d.video || d.by === "time" || d.bw);
  const saved = draftOf(x);
  return (
    d.name.trim() !== saved.name ||
    d.notes !== saved.notes ||
    d.video !== saved.video ||
    d.level !== saved.level ||
    d.by !== saved.by ||
    d.bw !== saved.bw
  );
}

/** A link as typed: blank stays blank, a bare domain gets https://. */
export function normaliseLink(raw: string): string {
  const v = raw.trim();
  return v && !/^https?:\/\//i.test(v) ? `https://${v}` : v;
}

/**
 * Saves the draft over exercise `id`, or as a new exercise when `id` is null. A logged set carries
 * no unit of its own, so once one exists "Counted by" is locked: changing it would turn 5 logged
 * reps into 5 seconds.
 *
 * @throws Error when the name is blank, the exercise is missing or deleted, or the draft changes a
 *   locked unit.
 */
export function saveExercise(
  s: AppState,
  id: string | null,
  d: ExerciseDraft,
  newId: string = uid(),
): { state: AppState; id: string } {
  const name = d.name.trim();
  if (!name) throw new Error("Give the exercise a name first.");
  // A level removed while the editor was open has moved its exercises on: keep where this one went.
  const listed = s.settings.levels.some((l) => l.id === d.level);
  const kept = id ? libraryEx(s, id)?.level : undefined;
  const fields = {
    name,
    by: d.by,
    level: listed ? d.level : (kept ?? defaultLevelId(s)),
    bw: d.bw,
    notes: d.notes,
    video: normaliseLink(d.video),
  };
  if (!id)
    return { state: { ...s, exercises: [...s.exercises, { id: newId, ...fields }] }, id: newId };
  const saved = libraryEx(s, id);
  if (!saved) throw new Error(`No exercise with id "${id}" to save`);
  if (isTime(d) !== isTime(saved) && hasLoggedSets(s, id))
    throw new Error(
      `"${saved.name}" has logged sets, so it stays counted by ${isTime(saved) ? "time" : "reps"}. ` +
        "Duplicate it to count it another way.",
    );
  const exercises = s.exercises.map((x) => (x.id === id ? { ...x, ...fields } : x));
  return { state: { ...s, exercises }, id };
}

/** "Pull (copy)", then "Pull (copy 2)", …: names are not keys, but repeats confuse. */
export function copyName(base: string, taken: (name: string) => boolean): string {
  let n = `${base} (copy)`;
  let i = 2;
  while (taken(n)) n = `${base} (copy ${i++})`;
  return n;
}

/** A new library entry with every field of `id`, named "… (copy)", used nowhere yet. */
export function duplicateExercise(
  s: AppState,
  id: string,
  newId: string = uid(),
): { state: AppState; id: string } {
  const x = libraryEx(s, id);
  if (!x) throw new Error(`No exercise with id "${id}" to duplicate`);
  const base = (x.name || "Exercise").trim() || "Exercise";
  const copy: Exercise = {
    id: newId,
    name: copyName(base, (n) => library(s).some((y) => y.name === n)),
    level: x.level || 0,
    bw: !!x.bw,
    by: x.by === "time" ? "time" : "reps",
    notes: x.notes || "",
    video: x.video || "",
  };
  return { state: { ...s, exercises: [...s.exercises, copy] }, id: newId };
}

/** Plan days (across every version) that list the exercise. */
export function planDayRefs(s: AppState, exId: string): number {
  let n = 0;
  for (const t of s.templates)
    for (const v of t.versions)
      for (const d of v.days) n += (d.items || []).filter((i) => i.ex === exId).length;
  return n;
}

const strip = (days: Day[], exId: string): Day[] =>
  days.map((d) => ({ ...d, items: (d.items || []).filter((i) => i.ex !== exId) }));

/** Names of the plans whose current version lists the exercise. */
export const plansUsing = (s: AppState, exId: string): string[] =>
  s.templates
    .filter((t) => curV(t).days.some((d) => (d.items || []).some((i) => i.ex === exId)))
    .map((t) => t.name);

/**
 * Archives an exercise on `day` and takes it out of every plan's current version. Older versions
 * and cycles already started keep it, so a cycle never changes midway. Restoring it does not put
 * it back.
 */
export function archiveExercise(s: AppState, id: string, day = today()): AppState {
  const archived = archiveRecord(s, "ex", id, day);
  return {
    ...archived,
    templates: archived.templates.map((t) => ({
      ...t,
      versions: t.versions.map((v) => (v === curV(t) ? { ...v, days: strip(v.days, id) } : v)),
    })),
  };
}

/**
 * Deletes an exercise on `day`, for good: it leaves every list, picker, plan and cycle day. Its
 * record stays, marked deleted, because its logged sets take their name and unit from it.
 */
export function deleteExercise(s: AppState, id: string, day = today()): AppState {
  return {
    ...s,
    exercises: s.exercises.map((x) =>
      x.id === id && !x.deleted ? { ...x, archived: day, deleted: day } : x,
    ),
    templates: s.templates.map((t) => ({
      ...t,
      versions: t.versions.map((v) => ({ ...v, days: strip(v.days, id) })),
    })),
    cycles: s.cycles.map((c) => ({ ...c, days: strip(c.days, id) })),
  };
}

/** The library as the tab lists it: by level, then name; filtered by name or notes. */
export function libraryList(list: readonly Exercise[], query: string): Exercise[] {
  const q = query.trim().toLowerCase();
  const sorted = [...list].sort(
    (a, b) => (a.level || 0) - (b.level || 0) || a.name.localeCompare(b.name),
  );
  return q
    ? sorted.filter((x) => `${x.name || ""} ${x.notes || ""}`.toLowerCase().includes(q))
    : sorted;
}

/** Exercises a plan day can pick: the active ones, by name. */
export const pickable = (s: AppState): Exercise[] =>
  live(s.exercises).sort((a, b) => a.name.localeCompare(b.name));
