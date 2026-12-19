/**
 * The one-line summary under each page's title: the tab's inventory. What is happening now
 * goes on the tab's hero card (`heroes.ts`, Analytics' `rangeFigures`), so no figure appears in
 * both places.
 */
import { latestSession } from "@/lib/analytics";
import { live, sessionCount } from "@/lib/model";
import { bmiCategory, personalResults } from "@/lib/personal";
import type { AppState } from "@/lib/types";
import { plural } from "@/lib/units";

export type Page = "log" | "plan" | "workout" | "personal" | "stats" | "settings";

const archivedTail = (all: number, active: number) =>
  all > active ? ` · ${all - active} archived` : "";

function logSummary(s: AppState): string {
  const cs = live(s.cycles);
  if (!s.cycles.length) return "Start a cycle from your default plan";
  const sess = sessionCount({ cycles: cs });
  return (
    plural(cs.length, "cycle") +
    (sess ? ` · ${plural(sess, "session")}` : "") +
    archivedTail(s.cycles.length, cs.length)
  );
}

function planSummary(s: AppState): string {
  const ts = live(s.templates);
  if (!s.templates.length) return "Reusable sets of days and exercises";
  return plural(ts.length, "plan") + archivedTail(s.templates.length, ts.length);
}

function workoutSummary(s: AppState): string {
  const xs = live(s.exercises);
  if (!s.exercises.length) return "Your exercise library";
  return plural(xs.length, "exercise") + archivedTail(s.exercises.length, xs.length);
}

function personalSummary(s: AppState): string {
  const r = personalResults(s.personal);
  const parts: string[] = [];
  if (r.bmi) parts.push(`BMI ${r.bmi.toFixed(1)} (${bmiCategory(r.bmi).label.toLowerCase()})`);
  if (r.tdee) parts.push(`TDEE ${r.tdee} kcal/day`);
  else if (r.bmr) parts.push(`BMR ${r.bmr} kcal/day`);
  return parts.length ? parts.join(" · ") : "Body metrics, BMI, BMR & TDEE calculators";
}

/* The range and its session count sit on the Analytics hero card; the heading keeps the date. */
function statsSummary(s: AppState): string {
  const latest = latestSession(s);
  return latest ? `Latest session ${latest.s.date}` : "No sessions logged yet";
}

/**
 * The page's heading line. `_statRange` is unread since the range's figures moved to the
 * Analytics hero card; it goes once `app.tsx` stops passing it.
 */
export function pageSummary(s: AppState, page: Page, _statRange?: string): string {
  switch (page) {
    case "log":
      return logSummary(s);
    case "plan":
      return planSummary(s);
    case "workout":
      return workoutSummary(s);
    case "personal":
      return personalSummary(s);
    case "stats":
      return statsSummary(s);
    case "settings":
      return "Exercise levels, data on this device, about";
  }
}
