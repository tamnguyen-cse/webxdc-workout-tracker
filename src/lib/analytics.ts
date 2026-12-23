/**
 * The Analytics tab's numbers: date ranges, sessions in range, per-exercise strength per
 * session, time by day and by cycle, and round chart gridlines. Drawing the charts is the
 * view's job.
 */
import { levelOf } from "@/lib/levels";
import { entryEx, isTime } from "@/lib/migrations";
import { dayName, exById, hasSets, itemLoad, live, loadText, sessionTotals } from "@/lib/model";
import type { AppState, Cycle, Exercise, Session } from "@/lib/types";
import { durText, fmtSecs, isoDate, parseReps, parseSeconds, plural } from "@/lib/units";

export type RangeKey = "2w" | "1m" | "2m" | "3m" | "6m" | "1y";

/** Each range's key (stored), label, and the short label its tab shows. */
export const STAT_RANGES: readonly {
  key: RangeKey;
  label: string;
  short: string;
  months: number;
}[] = [
  { key: "2w", label: "Last 2 weeks", short: "2W", months: 0 },
  { key: "1m", label: "Last 1 month", short: "1M", months: 1 },
  { key: "2m", label: "Last 2 months", short: "2M", months: 2 },
  { key: "3m", label: "Last 3 months", short: "3M", months: 3 },
  { key: "6m", label: "Last 6 months", short: "6M", months: 6 },
  { key: "1y", label: "Last year", short: "1Y", months: 12 },
];

const rangeEntry = (key: string) => STAT_RANGES.find((r) => r.key === key) ?? STAT_RANGES[0];

/** A known range key, else the first ("2w"). */
export const validRange = (key: string): RangeKey => rangeEntry(key).key;

export const rangeLabel = (key: string): string => rangeEntry(key).label;

/** `months` calendar months before `base`, the day clamped (May 31 − 1 month → Apr 30). */
export function subtractMonths(base: Date, months: number): Date {
  const out = new Date(base.getFullYear(), base.getMonth() - months, 1);
  const last = new Date(out.getFullYear(), out.getMonth() + 1, 0).getDate();
  out.setDate(Math.min(base.getDate(), last));
  return out;
}

/** The first day of the range as YYYY-MM-DD; "2w" is 14 calendar days including today. */
export function rangeStart(key: string, now: Date = new Date()): string {
  const { months } = rangeEntry(key);
  if (months > 0) return isoDate(subtractMonths(now, months));
  const from = new Date(now);
  from.setDate(from.getDate() - 13);
  return isoDate(from);
}

export type Dated = { c: Cycle; s: Session };

/** Every session with its cycle, oldest first. */
export function flatSessions(state: AppState): Dated[] {
  const out: Dated[] = [];
  for (const c of state.cycles) for (const s of c.sessions) out.push({ c, s });
  return out.sort((a, b) => a.s.date.localeCompare(b.s.date));
}

export function rangeSessions(state: AppState, key: string, now: Date = new Date()): Dated[] {
  const start = rangeStart(key, now);
  return flatSessions(state).filter(({ s }) => s.date >= start);
}

/** Calendar days in the range, today included. */
export function rangeDays(key: string, now: Date = new Date()): number {
  const [y, m, d] = rangeStart(key, now).split("-").map(Number);
  const start = Date.UTC(y, m - 1, d);
  const end = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end - start) / 86_400_000) + 1;
}

export type RangeFigures = {
  sessions: number;
  /** Sessions per week over `days`; a span under a week counts as one week. */
  perWeek: number;
  /** Timed workout seconds; untimed sessions add nothing. */
  secs: number;
  /** Reps logged; time-counted sets and skipped entries add nothing. */
  reps: number;
};

/** The totals Analytics' hero shows for the sessions in a range `days` long. */
export function rangeFigures(state: AppState, flat: readonly Dated[], days: number): RangeFigures {
  let reps = 0;
  for (const { s } of flat) reps += sessionTotals(state, s).reps;
  const secs = flat.reduce((n, { s }) => n + (Number(s.dur) || 0), 0);
  return { sessions: flat.length, perWeek: flat.length / Math.max(1, days / 7), secs, reps };
}

/** The hero card's figures as text: "—" where the range has nothing to show. */
export function rangeFigureStats(f: RangeFigures): { value: string; label: string }[] {
  const none = "—";
  const any = f.sessions > 0;
  return [
    { value: any ? String(f.sessions) : none, label: "sessions" },
    { value: any ? String(round1(f.perWeek)) : none, label: "per week" },
    { value: f.secs ? durText(f.secs) : none, label: "time trained" },
    { value: f.reps ? String(f.reps) : none, label: "reps logged" },
  ];
}

/** The session with the latest date, or undefined when nothing is logged. */
export function latestSession(state: AppState): Dated | undefined {
  const flat = flatSessions(state);
  return flat[flat.length - 1];
}

/** Where Analytics opens unless the latest session is older: the last 3 months. */
export const DEFAULT_RANGE: RangeKey = "3m";

/**
 * The last 3 months, or the shortest longer range that holds the latest session, so Analytics
 * never opens on empty charts while sessions exist. A latest session older than every range
 * gets the widest one; with nothing logged, the last 3 months.
 */
export function defaultRange(state: AppState, now: Date = new Date()): RangeKey {
  const latest = latestSession(state);
  if (!latest) return DEFAULT_RANGE;
  const from = STAT_RANGES.findIndex((r) => r.key === DEFAULT_RANGE);
  const fits = STAT_RANGES.slice(from).find((r) => latest.s.date >= rangeStart(r.key, now));
  return (fits ?? STAT_RANGES[STAT_RANGES.length - 1]).key;
}

/**
 * The id of the exercise with sets in the most recent session that logged any, or "" when none
 * did. An archived or deleted exercise is passed over: Analytics does not offer it.
 */
export function latestExercise(state: AppState): string {
  const flat = flatSessions(state);
  const offered = new Set(live(state.exercises).map((x) => x.id));
  for (let i = flat.length - 1; i >= 0; i--) {
    const entries = Object.entries(flat[i].s.entries || {}).reverse();
    for (const [slot, en] of entries) {
      const id = entryEx(slot, en);
      if (!en.skip && hasSets(en) && offered.has(id)) return id;
    }
  }
  return "";
}

/** Where Analytics opens: the range holding the latest session and its latest exercise. */
export const defaultStatFilter = (
  state: AppState,
  now: Date = new Date(),
): { range: RangeKey; ex: string } => ({
  range: defaultRange(state, now),
  ex: latestExercise(state),
});

/**
 * What an empty range says: when the latest session was, so empty charts never read as "no
 * data at all"; null when the range has sessions or nothing is logged.
 */
export function emptyRangeText(
  state: AppState,
  key: string,
  now: Date = new Date(),
): string | null {
  if (rangeSessions(state, key, now).length) return null;
  const latest = latestSession(state);
  if (!latest) return null;
  return `No sessions in the ${rangeLabel(key).toLowerCase()}; the latest was on ${latest.s.date}.`;
}

/**
 * The exercises Analytics can chart, by name: the active ones, the id as the value.
 * Exercises that share a name add what the Workout tab shows of each (level, type, unit), then
 * a number if that is the same too.
 */
export function exerciseOptions(state: AppState): { value: string; label: string }[] {
  const xs = live(state.exercises).sort((a, b) => a.name.localeCompare(b.name));
  const used = new Map<string, number>();
  return xs.map((x) => {
    if (xs.filter((y) => y.name === x.name).length === 1) return { value: x.id, label: x.name };
    const level = levelOf(state.settings.levels, x.level).name;
    const type = x.bw ? "bodyweight" : "weights";
    const details = [level, type, isTime(x) ? "time" : "reps"];
    const label = `${x.name} · ${details.join(", ")}`;
    const n = (used.get(label) ?? 0) + 1;
    used.set(label, n);
    return { value: x.id, label: n === 1 ? label : `${label} (${n})` };
  });
}

export type ExSessionStats = {
  /** Sets logged. */
  n: number;
  sum: number;
  avg: number;
  /** Set-weighted average added (or lifted) weight, kg. */
  wt: number;
  /** Set-weighted average weight including body weight for a bodyweight exercise, kg. */
  effWt: number;
  strength: number;
  bw: boolean;
};

/** One exercise's sets in a session, or null when none were logged. */
export function exSessionStats(
  state: AppState,
  sess: Session,
  exId: string,
  byTime: boolean,
  bodyWeight: number | null,
): ExSessionStats | null {
  let n = 0;
  let sum = 0;
  let wtSum = 0;
  let effWtSum = 0;
  const x = exById(state, exId);
  const bwKg = bodyWeight || 0;
  for (const [slot, en] of Object.entries(sess.entries || {})) {
    if (entryEx(slot, en) !== exId || en.skip) continue;
    const vals = (en.sets || [])
      .filter((v) => String(v).trim())
      .map((v) => (byTime ? parseSeconds(v) : parseReps(v)));
    if (!vals.length) continue;
    const load = itemLoad(en, x);
    n += vals.length;
    sum += vals.reduce((a, b) => a + b, 0);
    wtSum += load.wt * vals.length;
    effWtSum += ((load.bw ? bwKg : 0) + load.wt) * vals.length;
  }
  if (!n) return null;
  const avg = sum / n;
  const effWt = effWtSum / n;
  return { n, sum, avg, wt: wtSum / n, effWt, strength: avg * effWt, bw: !!x?.bw };
}

export type DayTime = { date: string; dur: number; count: number; days: string[] };

/** Timed workout seconds summed per calendar day, oldest first. */
export function timeByDay(flat: readonly Dated[]): DayTime[] {
  const byDate = new Map<string, DayTime>();
  for (const { c, s } of flat) {
    const dur = Number(s.dur) || 0;
    if (!dur) continue;
    const d = byDate.get(s.date) ?? { date: s.date, dur: 0, count: 0, days: [] };
    d.dur += dur;
    d.count += 1;
    d.days.push(c.days.find((x) => x.id === s.dayId)?.name ?? "?");
    byDate.set(s.date, d);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export type CycleTime = {
  c: Cycle;
  total: number;
  avg: number;
  count: number;
  first: string;
  last: string;
};

/** Average timed session length per cycle with a timed session on or after `start`. */
export function avgTimeByCycle(state: AppState, start: string): CycleTime[] {
  const rows: CycleTime[] = [];
  for (const c of state.cycles) {
    const timed = (c.sessions || []).filter((s) => Number(s.dur) > 0);
    if (!timed.length || !timed.some((s) => s.date >= start)) continue;
    const total = timed.reduce((sum, s) => sum + (Number(s.dur) || 0), 0);
    const dates = timed.map((s) => s.date).sort();
    rows.push({
      c,
      total,
      avg: Math.round(total / timed.length),
      count: timed.length,
      first: dates[0],
      last: dates[dates.length - 1],
    });
  }
  return rows.sort(
    (a, b) =>
      a.first.localeCompare(b.first) || a.last.localeCompare(b.last) || (a.c.n || 0) - (b.c.n || 0),
  );
}

const TIME_STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200];

export const round1 = (v: number): number => Math.round(v * 10) / 10;

/** 1234 → "1.2k", 12.34 → "12.3". */
export const fmtCompact = (v: number): string =>
  v >= 1000 ? `${round1(v / 1000)}k` : String(round1(v));

/**
 * Round gridline values from 0 up past `max`: about four steps of 1, 2, 2.5 or 5 × 10ⁿ (at
 * least 0.1, matching the one-decimal rounding), or whole clock units (15s, 1:00, 5:00 …)
 * for seconds.
 */
export function niceTicks(max: number, byTime = false): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = byTime
    ? (TIME_STEPS.find((v) => v >= raw) ?? Math.ceil(raw / 3600) * 3600)
    : Math.max(0.1, [1, 2, 2.5, 5, 10].map((f) => f * mag).find((v) => v >= raw) ?? 10 * mag);
  const out: number[] = [];
  for (let v = 0; v < max + step - 1e-9; v += step) out.push(round1(v));
  return out;
}

/** One point on a line chart: its x label, its value, and the readout line it shows. */
export type ChartPoint = { label: string; y: number; tip: string };

export function strengthFormulaDesc(isBw: boolean, byTime: boolean, bodyWeight: number | null) {
  const avgLabel = byTime ? "avg time (s)" : "avg reps";
  if (!isBw) return `Strength = ${avgLabel} × avg weight.`;
  if (bodyWeight !== null)
    return `Strength = ${avgLabel} × avg (bodyweight ${bodyWeight} kg + added weight).`;
  return (
    `Strength = ${avgLabel} × avg (bodyweight + added weight). ` +
    "Set your weight in Personal to include bodyweight (currently 0 kg)."
  );
}

const prefix = (c: Cycle, s: Session) => `${s.date} · ${c.name} · ${dayName(c, s.dayId)} · `;
const label = (s: Session) => s.date.slice(5);

export type StrengthCharts = {
  byTime: boolean;
  isBw: boolean;
  /** Average reps (or seconds) per set. */
  reps: ChartPoint[];
  /** Average added (or lifted) weight. */
  weight: ChartPoint[];
  strength: ChartPoint[];
  desc: string;
};

/** The three charts of exercise `x` for the sessions in range, one point per session. */
export function strengthCharts(
  state: AppState,
  flat: readonly Dated[],
  x: Exercise | undefined,
  bodyWeight: number | null,
): StrengthCharts {
  const byTime = isTime(x);
  const rows = flat.flatMap(({ c, s }) => {
    const st = x ? exSessionStats(state, s, x.id, byTime, bodyWeight) : null;
    return st ? [{ c, s, st }] : [];
  });
  const isBw = !!x?.bw;
  const amount = (v: number) => (byTime ? fmtSecs(v) : plural(round1(v), "rep"));
  const unit = byTime ? " kg·s" : " kg";
  return {
    byTime,
    isBw,
    reps: rows.map(({ c, s, st }) => ({
      label: label(s),
      y: round1(st.avg),
      tip: `${prefix(c, s)}${amount(st.avg)} per set · ${amount(st.sum)} across ${plural(st.n, "set")}`,
    })),
    weight: rows.map(({ c, s, st }) => ({
      label: label(s),
      y: round1(st.wt),
      tip:
        prefix(c, s) +
        (st.wt
          ? `${loadText({ bw: st.bw, wt: round1(st.wt) })} avg`
          : st.bw
            ? "bodyweight only (+0 kg)"
            : "0 kg"),
    })),
    strength: rows.map(({ c, s, st }) => ({
      label: label(s),
      y: round1(st.strength),
      tip: `${prefix(c, s)}${round1(st.strength)}${unit} (${amount(st.avg)}/set × ${round1(st.effWt)} kg avg)`,
    })),
    desc: strengthFormulaDesc(isBw, byTime, bodyWeight),
  };
}

export const timeByDayPoints = (flat: readonly Dated[]): ChartPoint[] =>
  timeByDay(flat).map((d) => ({
    label: d.date.slice(5),
    y: d.dur,
    tip: `${d.date} · ${durText(d.dur)} (${fmtSecs(d.dur)}) · ${plural(d.count, "session")} (${d.days.join(", ")})`,
  }));

const shortLabel = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

export const cycleTimePoints = (state: AppState, start: string): ChartPoint[] =>
  avgTimeByCycle(state, start).map((r) => ({
    label: shortLabel(r.c.name, 10),
    y: r.avg,
    tip:
      `${r.c.name} · ${durText(r.avg)} avg (${fmtSecs(r.avg)}) · ${durText(r.total)} total ` +
      `across ${plural(r.count, "timed session")} (${r.first === r.last ? r.first : `${r.first} – ${r.last}`})`,
  }));
