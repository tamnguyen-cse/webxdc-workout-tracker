/**
 * What each list tab's hero card says: what is happening now, which the list below does not
 * show at a glance. The heading line under the title (`summary.ts`) holds the inventory, so no
 * figure here repeats it. A figure with no value reads "—", never a 0 that looks like data.
 */
import { flatSessions } from "@/lib/analytics";
import { exHistory, type HistoryRow } from "@/lib/history";
import { entryEx } from "@/lib/migrations";
import { curV, defaultTpl, durOf, exCount, hasSets, libraryEx, live } from "@/lib/model";
import { cyclesFrom } from "@/lib/plans";
import { bmiCategory, loggedPerWeek, personalResults } from "@/lib/personal";
import type { AppState, Cycle } from "@/lib/types";
import { isoDate, plural } from "@/lib/units";

export type HeroStat = { value: string; label: string };
export type HeroCard = { kicker: string; stats: HeroStat[] };

export const NONE = "—";

const DAY_MS = 86_400_000;

const dayNumber = (iso: string): number => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
};

/** Whole days from `from` to `to`, both YYYY-MM-DD. */
export const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

/** The Monday that starts the week holding `now`, as YYYY-MM-DD. */
export function weekStart(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoDate(d);
}

const lastDate = (c: Cycle): string =>
  c.sessions.reduce((max, s) => (s.date > max ? s.date : max), "");

/**
 * The cycle being worked through: of the active cycles not marked Done, the one logged most
 * recently, else the one created last. Null when every cycle is done or archived.
 */
export function cycleInProgress(s: AppState): Cycle | null {
  let pick: Cycle | null = null;
  for (const c of live(s.cycles)) {
    if (c.done) continue;
    if (!pick) {
      pick = c;
      continue;
    }
    const byLog = lastDate(c).localeCompare(lastDate(pick));
    if (byLog > 0 || (byLog === 0 && (c.created ?? "") >= (pick.created ?? ""))) pick = c;
  }
  return pick;
}

/** "today", "1 day", "5 days": how long since the latest session; "—" with none. */
export function sinceLastSession(s: AppState, now: Date): string {
  const flat = flatSessions(s);
  const latest = flat[flat.length - 1];
  if (!latest) return NONE;
  const days = daysBetween(latest.s.date, isoDate(now));
  return days <= 0 ? "today" : plural(days, "day");
}

function roundStat(c: Cycle): HeroStat {
  if (!c.days.length) return { value: String(c.sessions.length), label: "sessions this cycle" };
  const dayIds = new Set(c.days.map((d) => d.id));
  const logged = new Set(c.sessions.map((x) => x.dayId).filter((id) => dayIds.has(id))).size;
  return { value: `${logged} of ${c.days.length}`, label: "days logged this round" };
}

/** Log: the cycle in progress, this week's sessions, the gap since the last one. */
export function logHero(s: AppState, now: Date = new Date()): HeroCard {
  const from = weekStart(now);
  const to = isoDate(now);
  const week = flatSessions(s).filter(({ s: x }) => x.date >= from && x.date <= to).length;
  const stats: HeroStat[] = [
    { value: flatSessions(s).length ? String(week) : NONE, label: "this week" },
    { value: sinceLastSession(s, now), label: "since last session" },
  ];
  const c = cycleInProgress(s);
  if (!c) return { kicker: "No cycle in progress", stats };
  return {
    kicker: `${c.name} · in progress`,
    stats: [...stats, roundStat(c), { value: durOf(c.sessions) || NONE, label: "time this cycle" }],
  };
}

/** Plan: the default plan's shape, its latest version and how many cycles it started. */
export function planHero(s: AppState): HeroCard {
  const t = defaultTpl(s);
  if (!t) {
    return {
      kicker: "No default plan",
      stats: [
        { value: NONE, label: "days" },
        { value: NONE, label: "exercises" },
      ],
    };
  }
  const v = curV(t);
  const updated = v.updated || t.updated;
  return {
    kicker: `Default plan · ${t.name}`,
    stats: [
      { value: String(v.days.length), label: "days" },
      { value: String(exCount(s, v.days)), label: "exercises" },
      { value: `v${v.v}`, label: updated ? `updated ${updated}` : "version" },
      { value: String(cyclesFrom(s, t.id)), label: "cycles run" },
    ],
  };
}

/** Exercise ids the default plan's current version uses, each once. */
function planExercises(s: AppState): Set<string> {
  const t = defaultTpl(s);
  if (!t) return new Set();
  return new Set(curV(t).days.flatMap((d) => (d.items || []).map((i) => i.ex)));
}

/** Ids of library exercises with at least one entry that logged a set and was not skipped. */
function loggedExercises(s: AppState): Set<string> {
  const out = new Set<string>();
  for (const c of s.cycles)
    for (const sess of c.sessions)
      for (const [slot, en] of Object.entries(sess.entries || {})) {
        const id = entryEx(slot, en);
        if (!en.skip && hasSets(en) && libraryEx(s, id)) out.add(id);
      }
  return out;
}

/* A best is the heaviest load, then the most reps (or seconds) in one set, as `bestKpi`. */
const beats = (a: HistoryRow, b: HistoryRow): boolean =>
  a.load.wt > b.load.wt || (a.load.wt === b.load.wt && a.maxSet > b.maxSet);

/**
 * Whether a session on or after `since` beat every session before it. An exercise first
 * logged in the window has nothing to beat, so it does not count.
 */
export function hasNewBest(rows: readonly HistoryRow[], since: string): boolean {
  const active = rows.filter((r) => !r.skip && r.chips.length);
  const before = active.filter((r) => r.date < since);
  if (!before.length) return false;
  const top = before.reduce((a, b) => (beats(b, a) ? b : a), before[0]);
  return active.some((r) => r.date >= since && beats(r, top));
}

/** Workout: how much of the library the plan uses, what is untried, and recent bests. */
export function workoutHero(s: AppState, now: Date = new Date()): HeroCard {
  const xs = live(s.exercises);
  const levels: HeroStat = { value: String(s.settings.levels.length), label: "levels" };
  if (!xs.length)
    return { kicker: "Library", stats: [{ value: NONE, label: "in your plan" }, levels] };
  const inPlan = planExercises(s);
  const logged = loggedExercises(s);
  const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
  const from = isoDate(since);
  const bests = xs.filter((x) => hasNewBest(exHistory(s, x.id), from)).length;
  return {
    kicker: "Library",
    stats: [
      {
        value: inPlan.size ? String(xs.filter((x) => inPlan.has(x.id)).length) : NONE,
        label: "in your plan",
      },
      { value: String(xs.filter((x) => !logged.has(x.id)).length), label: "not logged yet" },
      levels,
      { value: logged.size ? String(bests) : NONE, label: "new bests · 30 days" },
    ],
  };
}

/**
 * Personal: the calculators' headline numbers. Daily calories are TDEE when the workouts per week
 * are set, else BMR, labelled as such. Sessions a week count the last four weeks.
 */
export function personalHero(s: AppState, now: Date = new Date()): HeroCard {
  const r = personalResults(s.personal);
  const kcal = r.tdee ?? r.bmr;
  return {
    kicker: r.bmi ? `Body data · ${bmiCategory(r.bmi).label}` : "Add height and weight",
    stats: [
      { value: r.bmi ? r.bmi.toFixed(1) : NONE, label: "BMI" },
      { value: kcal ? String(kcal) : NONE, label: r.tdee ? "kcal a day" : "kcal at rest" },
      { value: r.protein ? `${r.protein[0]}–${r.protein[1]} g` : NONE, label: "protein a day" },
      { value: String(loggedPerWeek(s, now)), label: "sessions a week · 4 weeks" },
    ],
  };
}
