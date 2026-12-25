/**
 * The Plan tab: plans (templates) with numbered versions of days of exercises. Cycles copy a
 * version's days, so nothing here changes a cycle. Every change returns a new state.
 */
import { copyName, defaultLevelId } from "@/lib/library";
import { curV, keepDefault, libraryEx } from "@/lib/model";
import type { AppState, Colour, Day, DayItem, Template } from "@/lib/types";
import { today, uid } from "@/lib/units";

/** The plan list, the plan updated last first. */
export const planList = (list: readonly Template[]): Template[] =>
  [...list].sort((a, b) => String(b.updated).localeCompare(String(a.updated)));

const makePlan = (day: string, ids: { plan: string; day: string }): Template => ({
  id: ids.plan,
  name: "New plan",
  updated: day,
  versions: [
    { v: 1, updated: day, days: [{ id: ids.day, name: "Day 1", color: "blue", items: [] }] },
  ],
});

/** A new plan with one empty day; it becomes the default when no plan is active. */
export function newPlan(s: AppState, day = today(), ids = { plan: uid(), day: uid() }) {
  const t = makePlan(day, ids);
  return { state: keepDefault(s, { ...s, templates: [...s.templates, t] }), id: t.id };
}

/** Makes `id` the one default plan. */
export const setDefault = (s: AppState, id: string): AppState => ({ ...s, defaultPlanId: id });

/** A new plan from version `ver` of `id`: one version, the same days, never the default. */
export function duplicatePlan(s: AppState, id: string, ver: number, day = today(), newId = uid()) {
  const t = s.templates.find((x) => x.id === id);
  if (!t) throw new Error(`No plan with id "${id}" to duplicate`);
  const src = t.versions.find((x) => x.v === ver) ?? curV(t);
  const base = (t.name || "Plan").trim() || "Plan";
  const copy: Template = {
    id: newId,
    name: copyName(base, (n) => s.templates.some((y) => y.name === n)),
    updated: day,
    versions: [{ v: 1, updated: day, days: structuredClone(src.days) }],
  };
  return { state: { ...s, templates: [...s.templates, copy] }, id: newId };
}

/** Cycles created from the plan. */
export const cyclesFrom = (s: AppState, id: string): number =>
  s.cycles.filter((c) => c.templateId === id).length;

/**
 * The next version number for a plan: 1 past the highest remaining version and any cycle
 * made from the plan, so deleting the latest version never reuses a cycle's version number.
 */
export function nextVersion(s: AppState, t: Template): number {
  let max = 0;
  for (const v of t.versions) if (v.v > max) max = v.v;
  for (const c of s.cycles)
    if (c.templateId === t.id && (c.templateV ?? 0) > max) max = c.templateV ?? 0;
  return max + 1;
}

/**
 * Deletes version `ver` of a plan with several versions; the others keep their numbers, since
 * cycles name the version they came from.
 */
export function deleteVersion(s: AppState, id: string, ver: number, day = today()): AppState {
  return {
    ...s,
    templates: s.templates.map((t) => {
      if (t.id !== id) return t;
      if (t.versions.length < 2) throw new Error(`"${t.name}" has one version: delete the plan`);
      return { ...t, updated: day, versions: t.versions.filter((v) => v.v !== ver) };
    }),
  };
}

/** Deletes the whole plan; the first active plan becomes the default when it was. */
export const deletePlan = (s: AppState, id: string): AppState =>
  keepDefault(s, { ...s, templates: s.templates.filter((t) => t.id !== id) });

/* ---- the plan editor works on a draft; Save writes it ---- */

export type PlanDraft = {
  id: string;
  /** The version being edited, or the one a new version starts from. */
  viewV: number;
  /** Save adds the draft as the next version instead of overwriting `viewV`. */
  isNew: boolean;
  /** Save creates a new plan instead of updating an existing one. */
  fresh?: boolean;
  name: string;
  days: Day[];
};

const NEW_PLAN_NAME = "New plan";
const NEW_DAY_NAME = "Day 1";
const NEW_DAY_COLOR: Colour = "blue";

/** A draft for a brand-new plan, not yet added to `state.templates`. */
export function newPlanDraft(ids = { plan: uid(), day: uid() }): PlanDraft {
  return {
    id: ids.plan,
    viewV: 1,
    isNew: false,
    fresh: true,
    name: NEW_PLAN_NAME,
    days: [{ id: ids.day, name: NEW_DAY_NAME, color: NEW_DAY_COLOR, items: [] }],
  };
}

/** The quick "New exercise" form in the plan editor. */
export type QuickDraft = { name: string; bw: boolean; notes: string };

/** What the plan editor's screen holds: the draft, the day on show and the quick form. */
type PlanEdit = { draft: PlanDraft; dayId: string | null; quick: QuickDraft | null };

/* Changes to the editor's screen, as functions of its latest value, so two in one handler
   (close the quick form, then pick a day) both land. */

export const renamePlanDraft = <S extends PlanEdit>(cur: S, name: string): S => ({
  ...cur,
  draft: { ...cur.draft, name },
});

/** Replaces the draft; `dayId` undefined keeps the day on show. */
export const replacePlanDraft = <S extends PlanEdit>(
  cur: S,
  draft: PlanDraft,
  dayId?: string | null,
): S => ({ ...cur, draft, dayId: dayId === undefined ? cur.dayId : dayId });

export const showPlanDay = <S extends PlanEdit>(cur: S, dayId: string): S => ({ ...cur, dayId });

export const setQuick = <S extends PlanEdit>(cur: S, quick: QuickDraft | null): S => ({
  ...cur,
  quick,
});

export function openPlanDraft(t: Template, ver?: number, isNew = false): PlanDraft {
  const v = t.versions.find((x) => x.v === ver) ?? curV(t);
  return { id: t.id, viewV: v.v, isNew, name: t.name, days: structuredClone(v.days) };
}

/** Whether the draft differs from the version it was opened on (or the blank new plan). */
export function planDirty(s: AppState, d: PlanDraft): boolean {
  if (d.fresh) {
    const [only] = d.days;
    return (
      d.name.trim() !== NEW_PLAN_NAME ||
      d.days.length !== 1 ||
      !only ||
      only.name !== NEW_DAY_NAME ||
      only.color !== NEW_DAY_COLOR ||
      only.items.length > 0
    );
  }
  const t = s.templates.find((x) => x.id === d.id);
  const v = t?.versions.find((x) => x.v === d.viewV);
  return (
    !!t && !!v && (d.name.trim() !== t.name || JSON.stringify(d.days) !== JSON.stringify(v.days))
  );
}

export const dayLabel = (day: Pick<Day, "name"> | null | undefined): string =>
  (day?.name ?? "").trim() || "Untitled day";

/**
 * The first day Save refuses, and why: a row with no exercise picked, an exercise that is missing
 * or deleted, an archived one, or one without sets or a target. Null when the draft can be saved.
 */
export function planProblem(s: AppState, d: PlanDraft): { day: Day; message: string } | null {
  for (const day of d.days) {
    const items = day.items || [];
    if (items.some((it) => !it.ex))
      return { day, message: `A row in "${dayLabel(day)}" has no exercise. Pick one.` };
    if (items.some((it) => !libraryEx(s, it.ex)))
      return {
        day,
        message: `An exercise in "${dayLabel(day)}" is not in the library. Pick another one.`,
      };
    const archived = items.map((it) => libraryEx(s, it.ex)).find((x) => x?.archived);
    if (archived)
      return {
        day,
        message: `"${archived.name}" in "${dayLabel(day)}" is archived. Pick another one.`,
      };
    if (items.some((it) => !(it.sets >= 1) || !((it.reps ?? 0) >= 1)))
      return {
        day,
        message: `Enter sets and a target (reps or seconds) for every exercise in "${dayLabel(day)}".`,
      };
  }
  return null;
}

export type SaveResult = { state: AppState; savedV: number | null };

/**
 * Writes the draft: creates the plan when `fresh` (becoming the default when no plan is active),
 * adds a new version when `isNew` (even unchanged: asking for it was the edit), else overwrites
 * `viewV` when something changed. An unchanged edit saves nothing (savedV null), so opening a
 * plan and pressing Save never bumps its date.
 *
 * @throws Error naming the first day with a problem (see `planProblem`), changed or not.
 */
export function savePlan(s: AppState, d: PlanDraft, day = today()): SaveResult {
  const problem = planProblem(s, d);
  if (problem) throw new Error(problem.message);
  if (d.fresh) {
    const created: Template = {
      id: d.id,
      name: d.name.trim() || NEW_PLAN_NAME,
      updated: day,
      versions: [{ v: 1, updated: day, days: structuredClone(d.days) }],
    };
    return {
      state: keepDefault(s, { ...s, templates: [...s.templates, created] }),
      savedV: 1,
    };
  }
  const t = s.templates.find((x) => x.id === d.id);
  if (!t) throw new Error(`No plan with id "${d.id}" to save`);
  let versions = t.versions;
  let savedV: number;
  if (d.isNew) {
    savedV = nextVersion(s, t);
    versions = [...versions, { v: savedV, updated: day, days: structuredClone(d.days) }];
  } else if (planDirty(s, d)) {
    savedV = d.viewV;
    versions = versions.map((v) =>
      v.v === d.viewV ? { ...v, days: structuredClone(d.days), updated: day } : v,
    );
  } else return { state: s, savedV: null };
  const saved: Template = { ...t, versions, name: d.name.trim() || t.name, updated: day };
  return {
    state: { ...s, templates: s.templates.map((x) => (x.id === t.id ? saved : x)) },
    savedV,
  };
}

/* ---- draft edits; each returns a new draft ---- */

const withDay = (d: PlanDraft, dayId: string, change: (day: Day) => Day): PlanDraft => ({
  ...d,
  days: d.days.map((day) => (day.id === dayId ? change(day) : day)),
});

export function addDay(d: PlanDraft, id = uid()): PlanDraft {
  return {
    ...d,
    days: [...d.days, { id, name: `Day ${d.days.length + 1}`, color: "blue", items: [] }],
  };
}

export const removeDay = (d: PlanDraft, dayId: string): PlanDraft => ({
  ...d,
  days: d.days.filter((day) => day.id !== dayId),
});

export const renameDay = (d: PlanDraft, dayId: string, name: string) =>
  withDay(d, dayId, (day) => ({ ...day, name }));

export const colourDay = (d: PlanDraft, dayId: string, color: Colour) =>
  withDay(d, dayId, (day) => ({ ...day, color }));

/** Adds an exercise (the first active one by name, or none) to the day. */
export const addItem = (d: PlanDraft, dayId: string, ex: string): PlanDraft =>
  withDay(d, dayId, (day) => ({ ...day, items: [...day.items, { ex } as DayItem] }));

export const removeItem = (d: PlanDraft, dayId: string, at: number): PlanDraft =>
  withDay(d, dayId, (day) => ({ ...day, items: day.items.filter((_it, i) => i !== at) }));

export const moveItem = (d: PlanDraft, dayId: string, from: number, to: number): PlanDraft =>
  withDay(d, dayId, (day) => {
    if (to < 0 || to >= day.items.length) return day;
    const items = [...day.items];
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    return { ...day, items };
  });

/** A different exercise clears the row's dose, weight and notes, so they are set for it. */
export const pickItem = (d: PlanDraft, dayId: string, at: number, ex: string): PlanDraft =>
  withDay(d, dayId, (day) => ({
    ...day,
    items: day.items.map((it, i) =>
      i === at ? ({ ex, ...(it.key ? { key: it.key } : {}) } as DayItem) : it,
    ),
  }));

export type ItemField = "sets" | "reps" | "wt" | "notes";

/**
 * Sets one field of a day's exercise from its typed text. Sets and reps take whole numbers of
 * 1 or more; weight 0 or more kg; a blank (or invalid count) removes the field.
 */
export function setItemField(
  d: PlanDraft,
  dayId: string,
  at: number,
  field: ItemField,
  raw: string,
) {
  return withDay(d, dayId, (day) => ({
    ...day,
    items: day.items.map((it, i) => {
      if (i !== at) return it;
      const next: Record<string, unknown> = { ...it };
      const v = raw.trim();
      if (field === "sets" || field === "reps") {
        const n = Math.floor(Number(v)) || 0;
        if (n >= 1) next[field] = n;
        else delete next[field];
      } else if (!v) delete next[field];
      else next[field] = field === "wt" ? Math.max(0, Number(v.replace(",", ".")) || 0) : raw;
      return next as DayItem;
    }),
  }));
}

/**
 * Creates a library exercise from the plan editor (name, bodyweight, note) and adds it to the
 * day. The exercise is saved at once; the day keeps it only when the plan is saved.
 *
 * @throws Error when the name is blank.
 */
export function quickCreate(
  s: AppState,
  d: PlanDraft,
  dayId: string,
  q: { name: string; bw: boolean; notes: string },
  newId = uid(),
): { state: AppState; draft: PlanDraft } {
  const name = q.name.trim();
  if (!name) throw new Error("Give the exercise a name first.");
  const ex = {
    id: newId,
    name,
    by: "reps" as const,
    level: defaultLevelId(s),
    bw: q.bw,
    notes: q.notes.trim(),
    video: "",
  };
  return { state: { ...s, exercises: [...s.exercises, ex] }, draft: addItem(d, dayId, newId) };
}

/** A stable React key per item of a day: its exercise id, "~2", "~3" on repeats. */
export function itemKeys(items: readonly DayItem[]): string[] {
  const seen = new Map<string, number>();
  return items.map((it) => {
    const n = (seen.get(it.ex) ?? 0) + 1;
    seen.set(it.ex, n);
    return n === 1 ? it.ex || "none" : `${it.ex || "none"}~${n}`;
  });
}
