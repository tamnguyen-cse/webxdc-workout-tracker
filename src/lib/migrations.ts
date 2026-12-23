/**
 * One-time upgrades of stored data, each marked by a version flag, chained in upgrade(), and
 * three steps that run on every load: the settings clean-up, the default plan and the log
 * entries' references.
 * Every path that brings in outside data (first load, the seed, a restored backup) runs
 * upgrade(). Data and backups saved by any earlier release load through it.
 */
import { calc, calcClean, clockCalc, hasOp } from "@/lib/formula";
import { DEFAULT_LEVELS, LVL_V1_TO_V2, colourOf } from "@/lib/levels";
import type { AppState, Day, DayItem, Entry, Exercise, SetValue } from "@/lib/types";
import { parseReps, parseSeconds, uid } from "@/lib/units";

/* Older data has shapes the current types do not describe (exercises inside days, free-text
   targets and sets), so the migrations below read it untyped and leave typed data behind. */
// oxlint-disable-next-line typescript/no-explicit-any -- legacy shapes, see above
type Loose = any;

/** The exercise behind a session entry stored under `slot`. */
export function entryEx(slot: string, en: Pick<Entry, "ex"> | undefined): string {
  return en?.ex || slot;
}

/** A day item's log slot: its key, else its exercise id. */
export function slotOf(it: Pick<DayItem, "ex" | "key">): string {
  return it.key || it.ex;
}

export function isTime(x: Pick<Exercise, "by"> | null | undefined): boolean {
  return !!x && x.by === "time";
}

/**
 * Gives every repeat of an exercise within a day its own log slot. The first occurrence keeps
 * the exercise id, so sessions logged before keys existed still line up; each later one gets
 * "<exId>~2", "~3", … Keys stay once set, so reordering never swaps logs. Mutates `days`.
 */
export function slotKeys(days: Day[]): Day[] {
  for (const d of days) {
    const items = d.items || [];
    const used = new Set(items.filter((it) => it.key).map((it) => it.key));
    for (const it of items) {
      if (it.key) continue;
      if (!used.has(it.ex)) {
        used.add(it.ex);
        continue;
      }
      let n = 2;
      while (used.has(`${it.ex}~${n}`)) n += 1;
      it.key = `${it.ex}~${n}`;
      used.add(it.key);
    }
  }
  return days;
}

/* Exercises embedded in every day (`days[].exercises`) fold into one library (`exercises[]`),
   deduped by name, and days become references (`days[].items`). */
function migrateLibrary(s: Loose): Loose {
  if (!s || Array.isArray(s.exercises)) return s;
  const lib: Loose[] = [];
  const byName: Record<string, Loose> = {};
  const idMap: Record<string, string> = {};
  const add = (x: Loose) => {
    let ex = byName[x.name];
    if (!ex) {
      ex = {
        id: x.id || uid(),
        name: x.name,
        target: x.target || "",
        level: x.level || 0,
        sets: x.sets || 3,
        notes: x.notes || "",
        video: x.video || "",
      };
      byName[x.name] = ex;
      lib.push(ex);
    } else {
      if (!ex.target && x.target) ex.target = x.target;
      if (!ex.video && x.video) ex.video = x.video;
      if (x.notes && !ex.notes.includes(x.notes))
        ex.notes = ex.notes ? `${ex.notes} · ${x.notes}` : x.notes;
    }
    if (x.id) idMap[x.id] = ex.id;
  };
  const allDays: Loose[] = [];
  for (const t of s.templates || [])
    for (const v of t.versions || []) allDays.push(...(v.days || []));
  for (const c of s.cycles || []) allDays.push(...(c.days || []));
  for (const d of allDays) for (const x of d.exercises || []) add(x);
  const conv = (list: Loose[]) =>
    (list || []).map((d) => ({
      id: d.id,
      name: d.name,
      color: d.color,
      items: Array.isArray(d.exercises)
        ? d.exercises.map((x: Loose) => ({ ex: idMap[x.id], sets: x.sets || 3 }))
        : Array.isArray(d.items)
          ? d.items
          : [],
    }));
  for (const t of s.templates || []) for (const v of t.versions || []) v.days = conv(v.days);
  for (const c of s.cycles || []) {
    c.days = conv(c.days);
    for (const sess of c.sessions || []) {
      const entries: Record<string, Loose> = {};
      for (const [oldId, en] of Object.entries<Loose>(sess.entries || {})) {
        const nid = idMap[oldId] || oldId;
        const ex = lib.find((l) => l.id === nid);
        entries[nid] = { ...en, name: en.name || (ex ? ex.name : "") };
      }
      sess.entries = entries;
    }
  }
  s.exercises = lib;
  return s;
}

/* Levels move from the 5-level v1 scale to v2 (LVL_V1_TO_V2); "…Endurance" exercises go
   straight to endurance (1). Level 4 = skill was added later without touching this remap. */
function migrateLevels(s: Loose): Loose {
  if (!s || s._lvlV === 2) return s;
  for (const x of s.exercises || []) {
    const mapped = LVL_V1_TO_V2[x.level || 0];
    x.level = /endurance/i.test(x.name || "") ? 1 : mapped === undefined ? 2 : mapped;
  }
  s._lvlV = 2;
  return s;
}

/* The free-text `target` ("x12", "20 · 18 · 18", "30s") becomes a numeric `reps` (0 = unset);
   a target that was more than a plain count is kept at the front of the notes. */
function migrateReps(s: Loose): Loose {
  if (!s || s._repsV === 1) return s;
  for (const x of s.exercises || []) {
    const t = String(x.target || "").trim();
    const m = t.match(/^x?(\d+)\b(?!s)/);
    x.reps = x.reps || (m ? +m[1] : 0);
    if (t && !/^x?\d+$/.test(t)) x.notes = `target ${t}${x.notes ? ` · ${x.notes}` : ""}`;
    delete x.target;
  }
  s._repsV = 1;
  return s;
}

function keepExprInPlace(en: Loose, key: string, expr: string): void {
  if (expr) en.expr = { ...en.expr, [key]: expr };
  else if (en.expr) {
    delete en.expr[key];
    if (!Object.keys(en.expr).length) delete en.expr;
  }
}

/** One old free-text set as a number; the typed formula or unreadable text is kept. */
function migrateSet(en: Loose, i: number, v: unknown, clock: boolean): SetValue {
  if (typeof v === "number") return v;
  const t = String(v ?? "").trim();
  if (!t) return "";
  const clean = calcClean(t, clock);
  const n = clock ? clockCalc(clean) : calc(clean);
  const typeable = clean === t.replace(/[xX×]/g, "*").replace(/÷/g, "/"); // nothing dropped
  if (typeable && !Number.isNaN(n)) {
    keepExprInPlace(en, `sets.${i}`, hasOp(clean) ? clean : "");
    return Math.max(0, n);
  }
  if (!(clock && /^\d+\s*s$/i.test(t)))
    // "45s" is just 45 seconds, nothing to keep
    en.note = `set ${i + 1} was ${t}${en.note ? ` · ${en.note}` : ""}`;
  return clock ? parseSeconds(t) : parseReps(t);
}

/* Free-text sets ("16+2", "1:30") become numbers, the formula kept in expr["sets.<i>"].
   _setsV 2 (2026-11-07) did reps only; 3 (2026-11-08) adds time sets. */
function migrateSetFormulas(s: Loose): Loose {
  if (!s || s._setsV === 3) return s;
  const byId: Record<string, Loose> = {};
  for (const x of s.exercises || []) byId[x.id] = x;
  for (const c of s.cycles || [])
    for (const sess of c.sessions || [])
      for (const [slot, en] of Object.entries<Loose>(sess.entries || {})) {
        const clock = isTime(byId[entryEx(slot, en)]);
        en.sets = (en.sets || []).map((v: unknown, i: number) => migrateSet(en, i, v, clock));
      }
  s._setsV = 3;
  return s;
}

/* Sets, reps and weight belong to each plan day item; bodyweight (`bw`) to the library
   exercise (2026-11-17). */
function migratePlanDose(s: Loose): Loose {
  if (!s || s._planDoseV === 2) return s;
  const byId: Record<string, Loose> = {};
  for (const x of s.exercises || []) byId[x.id] = x;
  const fill = (days: Loose[]) => {
    for (const d of days || [])
      for (const it of d.items || []) {
        const x = byId[it.ex];
        if (!it.sets) it.sets = (x && x.sets) || 3;
        if (it.reps === undefined && x && x.reps) it.reps = x.reps;
        if (it.wt === undefined && x && x.wt) it.wt = x.wt;
        if (it.bw && x && !x.bw) x.bw = true;
        delete it.bw;
      }
  };
  for (const t of s.templates || []) for (const v of t.versions || []) fill(v.days);
  for (const c of s.cycles || []) fill(c.days);
  for (const x of s.exercises || []) {
    delete x.sets;
    delete x.reps;
    delete x.wt;
  }
  s._planDoseV = 2;
  return s;
}

/* 2026-11-21: levels move into state.settings. Older data gets the five defaults once; after
   that an emptied list stays empty. */
function migrateSettings(s: Loose): Loose {
  if (!s || s._settingsV) return s;
  s.settings = s.settings && typeof s.settings === "object" ? s.settings : {};
  if (!Array.isArray(s.settings.levels)) s.settings.levels = DEFAULT_LEVELS.map((l) => ({ ...l }));
  s._settingsV = 1;
  return s;
}

function normalizeSettings(s: Loose): Loose {
  if (!s) return s;
  s.settings = s.settings && typeof s.settings === "object" ? s.settings : {};
  const seen = new Set<number>();
  s.settings.levels = (Array.isArray(s.settings.levels) ? s.settings.levels : [])
    .filter((l: Loose) => l && Number.isFinite(+l.id) && String(l.name || "").trim())
    .map((l: Loose) => ({
      id: Math.max(0, Math.floor(+l.id)),
      name: String(l.name).trim(),
      color: colourOf(l.color),
    }))
    .filter((l: { id: number }) => (seen.has(l.id) ? false : (seen.add(l.id), true)));
  return s;
}

/* 2026-12-23: one top-level `defaultPlanId` names the default plan; plans lose the `isDefault`
   they each carried, which let two devices mark two. No flag, as in `referenceExercises`: an
   older build can send a marked plan at any time. */
function singleDefaultPlan(s: Loose): Loose {
  if (!s) return s;
  const plans: Loose[] = s.templates || [];
  if (typeof s.defaultPlanId !== "string") {
    const marked = plans.find((t) => t.isDefault && !t.archived);
    if (marked) s.defaultPlanId = marked.id;
    else delete s.defaultPlanId;
  }
  for (const t of plans) delete t.isDefault;
  return s;
}

type Copied = { date: string; name: string; bw: boolean | undefined };

/* The record of an exercise that only its logs still know, from the copies they hold: the
   latest one wins. Its dates come from the data, never today, and ties do not depend on the
   order of cycles, so two devices with the same logs write the same record. */
function rebuiltExercise(id: string, copies: Copied[]): Exercise {
  const latest = [...copies].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      a.name.localeCompare(b.name) ||
      Number(!!b.bw) - Number(!!a.bw),
  );
  const { date } = latest[0];
  return {
    id,
    name: latest.find((c) => c.name)?.name ?? "",
    level: 0,
    notes: "",
    video: "",
    bw: !!latest.find((c) => c.bw !== undefined)?.bw,
    archived: date,
    deleted: date,
  };
}

/* 2026-12-23: a log entry names its exercise by id only. Entries lose the `name` and `bw` they
   used to copy, and an exercise that left the library while its logs still copy a name gets a
   record back, marked deleted. An unknown id without a copied name gets none: exercises sync
   apart from the cycles, so it has only not arrived yet, and a deleted record made here could
   win the sync over the live one. No flag, on purpose: flags sync apart from the cycles too, so
   an older build can send copied fields after a flag was set. Clean data comes out unchanged. */
function referenceExercises(s: Loose): Loose {
  if (!s) return s;
  const known = new Set<string>(s.exercises.map((x: Exercise) => x.id));
  const orphans = new Map<string, Copied[]>();
  for (const c of s.cycles || [])
    for (const sess of c.sessions || [])
      for (const [slot, en] of Object.entries<Loose>(sess.entries || {})) {
        const id = entryEx(slot, en);
        if (!known.has(id)) {
          const copy = { date: sess.date || "", name: String(en.name ?? "").trim(), bw: en.bw };
          orphans.set(id, [...(orphans.get(id) ?? []), copy]);
        }
        delete en.name;
        delete en.bw;
      }
  for (const id of [...orphans.keys()].sort()) {
    const copies = orphans.get(id) ?? [];
    if (copies.some((c) => c.name)) s.exercises.push(rebuiltExercise(id, copies));
  }
  return s;
}

/**
 * Runs every migration on a copy of `raw` and returns the current shape. The input is never
 * changed.
 */
export function upgrade(raw: unknown): AppState {
  let s: Loose = structuredClone(raw);
  if (s) delete s._synced; // stamp of the data/seed.js file sync, removed 2026-11-22
  s = migrateReps(migrateLevels(migrateLibrary(s)));
  if (s && !s.personal) s.personal = { height: "", weight: "", gender: "m", age: "", freq: "" };
  for (const c of s?.cycles || []) slotKeys(c.days || []);
  s = normalizeSettings(migrateSettings(migratePlanDose(migrateSetFormulas(s))));
  return referenceExercises(singleDefaultPlan(s));
}
