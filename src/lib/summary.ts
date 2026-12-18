/** The one-line live summary under each page's title, as the Prism app wrote it. */
import { latestSession, rangeLabel, rangeSessions } from "@/lib/analytics";
import { defaultTpl, live, sessionCount } from "@/lib/model";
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
  const dates = cs.flatMap((c) => c.sessions.map((x) => x.date)).sort();
  const last = dates[dates.length - 1];
  return (
    plural(cs.length, "cycle") +
    (sess ? ` · ${plural(sess, "session")}` : "") +
    (last ? ` · latest ${last}` : "") +
    archivedTail(s.cycles.length, cs.length)
  );
}

function planSummary(s: AppState): string {
  const ts = live(s.templates);
  if (!s.templates.length) return "Reusable sets of days and exercises";
  const dt = defaultTpl(s);
  return (
    plural(ts.length, "plan") +
    (dt ? ` · default: ${dt.name}` : "") +
    archivedTail(s.templates.length, ts.length)
  );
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

function statsSummary(s: AppState, range: string, now: Date): string {
  const flat = rangeSessions(s, range, now);
  const label = rangeLabel(range);
  if (!flat.length) {
    const latest = latestSession(s);
    return `${label} · no sessions${latest ? ` · latest ${latest.s.date}` : ""}`;
  }
  return `${label} · ${plural(flat.length, "session")} · latest ${flat[flat.length - 1].s.date}`;
}

export function pageSummary(s: AppState, page: Page, statRange = "2w", now = new Date()): string {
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
      return statsSummary(s, statRange, now);
    case "settings":
      return "Exercise levels, data on this device, about";
  }
}
