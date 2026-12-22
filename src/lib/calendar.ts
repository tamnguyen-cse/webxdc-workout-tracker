/**
 * The session history calendar's numbers: sessions by date, month steps, the month grid (ISO
 * weeks start on Monday) and how busy each workout day looks. Browsing months is apart from
 * the chart date range.
 */
import { flatSessions } from "@/lib/analytics";
import { dayName, durOf, volText } from "@/lib/model";
import type { AppState } from "@/lib/types";

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** `dur`: the session's workout time, shown with a clock after `right`; "" when untimed. */
export type CalRow = { id: string; cycleId: string; label: string; right: string; dur: string };

/** Every session across all cycles, by date: "Cycle 3 · Push", "120 reps", "45 min". */
export function sessionDays(s: AppState): Record<string, CalRow[]> {
  const days: Record<string, CalRow[]> = {};
  for (const { c, s: sess } of flatSessions(s)) {
    (days[sess.date] ??= []).push({
      id: `${c.id}:${sess.dayId}`,
      cycleId: c.id,
      label: `${c.name} · ${dayName(c, sess.dayId)}`,
      right: volText(s, sess),
      dur: durOf(sess),
    });
  }
  return days;
}

/** "2026-01" + 1 → "2026-02"; crosses years both ways. */
export function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** The newest day in `month` (YYYY-MM) that has sessions, or "". */
export function lastDayIn(days: Record<string, CalRow[]>, month: string): string {
  return (
    Object.keys(days)
      .filter((d) => d.startsWith(`${month}-`) && days[d].length)
      .sort()
      .pop() ?? ""
  );
}

/** The month that opens first: the newest session's, else this month. */
export function startMonth(days: Record<string, CalRow[]>, today: string): string {
  return (Object.keys(days).sort().pop() ?? today).slice(0, 7);
}

export type MonthGrid = {
  /** Blank cells before the 1st, Monday first. */
  lead: number;
  /** Every date of the month, YYYY-MM-DD. */
  dates: string[];
  /** Workout days and sessions in the month. */
  workoutDays: number;
  sessions: number;
  /** The busiest day's count, at least 3, so a month of one-a-day stays light. */
  max: number;
};

export function monthGrid(days: Record<string, CalRow[]>, month: string): MonthGrid {
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const dates: string[] = [];
  for (let d = 1; d <= count; d++) dates.push(`${month}-${String(d).padStart(2, "0")}`);
  const busy = dates.filter((d) => days[d]?.length);
  const sessions = busy.reduce((n, d) => n + days[d].length, 0);
  const max = Math.max(3, ...busy.map((d) => days[d].length));
  return { lead, dates, workoutDays: busy.length, sessions, max };
}

/** How strongly a day is tinted: 0 for none, 1–3 scaled to the month's busiest day. */
export const dayLevel = (count: number, max: number): number =>
  count ? Math.max(1, Math.ceil((count / max) * 3)) : 0;
