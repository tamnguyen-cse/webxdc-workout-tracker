/**
 * The one-line summary under each page's title: the tab's inventory. What is happening now
 * goes on the tab's hero card (`heroes.ts`, Analytics' `rangeFigures`), so no figure appears in
 * both places.
 */
import { latestSession } from "@/lib/analytics";
import { library, live, sessionCount } from "@/lib/model";
import { PD_FIELDS, pdNum } from "@/lib/personal";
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
  const all = library(s);
  const xs = live(all);
  if (!all.length) return "Your exercise library";
  return plural(xs.length, "exercise") + archivedTail(all.length, xs.length);
}

/* BMI, calories and protein sit on the Personal hero card; the heading says what is filled in. */
function personalSummary(s: AppState): string {
  const set = PD_FIELDS.filter((f) => pdNum(s.personal, f.key) !== null).length;
  if (!set) return "Body data and calculators";
  return set === PD_FIELDS.length
    ? "Body data complete"
    : `${set} of ${PD_FIELDS.length} body details`;
}

/* The range and its session count sit on the Analytics hero card; the heading keeps the date. */
function statsSummary(s: AppState): string {
  const latest = latestSession(s);
  return latest ? `Latest session ${latest.s.date}` : "No sessions logged yet";
}

/** The page's heading line: what the page holds. The band's card shows what is happening now. */
export function pageSummary(s: AppState, page: Page): string {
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
