/**
 * An exercise's logged history, as its view shows it: every logged session newest first, with
 * the change from the session before, the Best / Latest / Sessions summary, and the sessions
 * grouped by cycle. Ported from the Prism app's js/view-dialog.js.
 */
import { round1 } from "@/lib/analytics";
import { colourOf } from "@/lib/levels";
import { entryEx, isTime } from "@/lib/migrations";
import { dayName, exById, itemLoad, loadText, setText, type Load } from "@/lib/model";
import type { AppState, Colour, Entry, Exercise } from "@/lib/types";
import { fmtSecs, parseReps, parseSeconds, plural } from "@/lib/units";

/** "12 · 12 · 10 @ 5 kg", "skipped", or "" when nothing was entered. */
export function entryText(en: Entry, byTime: boolean, x: Exercise | null): string {
  if (en.skip) return "skipped";
  const t = en.sets
    .map((_v, i) => setText(en, i, byTime))
    .filter((v) => v.trim())
    .join(" · ");
  const load = loadText(itemLoad(en, x));
  return t && load ? `${t} @ ${load}` : t; // a load alone is not a logged set
}

/** One logged set; `at` is its place in the entry. */
export type SetChip = { at: number; text: string; val: number; expr: string };

export type EntryMetrics = {
  skip: boolean;
  chips: SetChip[];
  total: number;
  maxSet: number;
  avg: number;
  load: Load;
};

export function entryMetrics(en: Entry, x: Exercise | null): EntryMetrics {
  const byTime = isTime(x);
  const load = itemLoad(en, x);
  const skip = !!en.skip;
  const chips: SetChip[] = [];
  if (!skip)
    (en.sets || []).forEach((v, i) => {
      const text = setText(en, i, byTime).trim();
      if (!text) return;
      const val = typeof v === "number" ? v : byTime ? parseSeconds(v) : parseReps(v);
      chips.push({ at: i, text, val, expr: en.expr?.[`sets.${i}`] ?? "" });
    });
  const total = chips.reduce((sum, c) => sum + c.val, 0);
  const maxSet = chips.reduce((m, c) => Math.max(m, c.val), 0);
  return { skip, chips, total, maxSet, avg: chips.length ? total / chips.length : 0, load };
}

export type Tone = "green" | "orange";
export type Delta = { text: string; tone: Tone };

function fmtDeltaAmt(diff: number, byTime: boolean, perSet: boolean): string {
  const abs = Math.abs(diff);
  const arrow = diff > 0 ? "↑ +" : "↓ -";
  if (byTime) return arrow + fmtSecs(Math.round(abs)) + (perSet ? "/set" : "");
  const n = round1(abs);
  return arrow + (perSet ? `${n}/set` : plural(n, "rep"));
}

const tone = (d: number): Tone => (d > 0 ? "green" : "orange");

/** Change pills against the previous non-skipped session. */
export function entryDelta(cur: EntryMetrics, prev: EntryMetrics | null, byTime: boolean): Delta[] {
  if (!prev || cur.skip || !cur.chips.length || !prev.chips.length) return [];
  const out: Delta[] = [];
  const dWt = round1(cur.load.wt - prev.load.wt);
  if (dWt !== 0) out.push({ text: `${dWt > 0 ? "↑ +" : "↓ "}${dWt} kg`, tone: tone(dWt) });
  if (cur.chips.length === prev.chips.length) {
    const dTot = byTime ? Math.round(cur.total - prev.total) : round1(cur.total - prev.total);
    if (dTot !== 0) out.push({ text: fmtDeltaAmt(dTot, byTime, false), tone: tone(dTot) });
    return out;
  }
  const dAvg = byTime ? Math.round(cur.avg - prev.avg) : round1(cur.avg - prev.avg);
  if (dAvg !== 0) out.push({ text: fmtDeltaAmt(dAvg, byTime, true), tone: tone(dAvg) });
  else {
    const dSets = cur.chips.length - prev.chips.length;
    out.push({
      text: `${dSets > 0 ? "↑ +" : "↓ -"}${plural(Math.abs(dSets), "set")}`,
      tone: tone(dSets),
    });
  }
  return out;
}

export type HistoryRow = EntryMetrics & {
  date: string;
  cycleId: string;
  cycle: string;
  cycleN: number;
  archived: boolean;
  dayId: string;
  day: string;
  dayOrder: number;
  dayColor: Colour;
  slotIdx: number;
  en: Entry;
  delta: Delta[];
};

/** Every logged session of an exercise, newest first, each with its change from the one before. */
export function exHistory(s: AppState, exId: string): HistoryRow[] {
  const x = exById(s, exId);
  const byTime = isTime(x);
  const rows: HistoryRow[] = [];
  for (const c of s.cycles) {
    const dayIdx = new Map((c.days || []).map((d, i) => [d.id, i]));
    for (const sess of c.sessions || []) {
      const dayObj = (c.days || []).find((d) => d.id === sess.dayId);
      let slotIdx = 0;
      for (const [slot, en] of Object.entries(sess.entries || {})) {
        if (entryEx(slot, en) !== exId || !entryText(en, byTime, x)) continue;
        rows.push({
          date: sess.date,
          cycleId: c.id,
          cycle: c.name,
          cycleN: c.n || 0,
          archived: !!c.archived,
          dayId: sess.dayId,
          day: dayName(c, sess.dayId),
          dayOrder: dayIdx.get(sess.dayId) ?? Infinity,
          dayColor: colourOf(dayObj?.color),
          slotIdx: slotIdx++,
          en,
          delta: [],
          ...entryMetrics(en, x),
        });
      }
    }
  }
  rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.cycleN - b.cycleN ||
      a.dayOrder - b.dayOrder ||
      a.slotIdx - b.slotIdx,
  );
  let prev: HistoryRow | null = null;
  for (const r of rows) {
    r.delta = entryDelta(r, prev, byTime);
    if (!r.skip && r.chips.length) prev = r;
  }
  return rows.reverse();
}

/** "+10 kg" for bodyweight plus weight, "BW", "12.5 kg", or null for no load. */
export function compactLoadBadge(load: Load): { text: string; title: string } | null {
  if (load.bw && load.wt > 0)
    return { text: `+${load.wt} kg`, title: `bodyweight + ${load.wt} kg` };
  if (load.bw) return { text: "BW", title: "bodyweight only" };
  if (load.wt > 0) return { text: `${load.wt} kg`, title: `${load.wt} kg` };
  return null;
}

export type Kpi = { val: string; sub: string };

/** The best session: the heaviest load's best set, else the most reps (or seconds) in a set. */
export function bestKpi(active: readonly HistoryRow[], byTime: boolean): Kpi {
  if (!active.length) return { val: "—", sub: "All sessions skipped" };
  const maxWt = Math.max(...active.map((r) => r.load.wt));
  if (maxWt > 0) {
    const atMax = active.filter((r) => r.load.wt === maxWt);
    const best = atMax.reduce((a, b) => (b.maxSet > a.maxSet ? b : a), atMax[0]);
    const setAmt = byTime ? fmtSecs(best.maxSet) : plural(best.maxSet, "rep");
    return {
      val: `${best.load.bw ? "+" : ""}${best.load.wt} kg`,
      sub: `${best.load.bw ? "BW · " : ""}best set ${setAmt} · ${best.date}`,
    };
  }
  const best = active.reduce(
    (a, b) => (b.maxSet > a.maxSet || (b.maxSet === a.maxSet && b.total > a.total) ? b : a),
    active[0],
  );
  return {
    val: byTime ? fmtSecs(best.maxSet) : plural(best.maxSet, "rep"),
    sub: `best set · total ${byTime ? fmtSecs(best.total) : best.total} · ${best.date}`,
  };
}

/** Best, Latest and Sessions, for an exercise with at least one logged session. */
export function historySummary(hist: readonly HistoryRow[], byTime: boolean): Kpi[] {
  const active = hist.filter((r) => !r.skip && r.chips.length);
  const latest = hist[0];
  const lb = latest.skip ? null : compactLoadBadge(latest.load);
  const cycles = new Set(hist.map((r) => r.cycleId)).size;
  const skipped = hist.length - active.length;
  return [
    bestKpi(active, byTime),
    {
      val: latest.skip ? "Skipped" : latest.chips.map((c) => c.text).join(" · "),
      sub: `${latest.date}${lb ? ` · ${lb.text}` : ""} · ${latest.cycle}`,
    },
    {
      val: String(hist.length),
      sub: `across ${plural(cycles, "cycle")}${skipped ? ` · ${skipped} skipped` : ""}`,
    },
  ];
}

function cycleSummary(rows: readonly HistoryRow[], byTime: boolean): string {
  const active = rows.filter((r) => !r.skip && r.chips.length);
  const base = plural(rows.length, "session");
  if (!active.length) return `${base} · skipped`;
  let sets = 0;
  let sum = 0;
  let wtSum = 0;
  let anyBw = false;
  for (const r of active) {
    sets += r.chips.length;
    sum += r.total;
    wtSum += r.load.wt * r.chips.length;
    anyBw = anyBw || r.load.bw;
  }
  const avg = sum / sets;
  const avgWt = round1(wtSum / sets);
  const avgText = byTime ? fmtSecs(avg) : `${round1(avg)} reps`;
  const loadPart = avgWt > 0 ? ` @ ${anyBw ? "+" : ""}${avgWt} kg` : "";
  return `${base} · avg ${avgText}/set${loadPart}`;
}

export type CycleGroup = {
  id: string;
  name: string;
  cycleN: number;
  archived: boolean;
  latestDate: string;
  rows: HistoryRow[];
  summary: string;
};

/** The history by cycle, the cycle logged most recently first. */
export function cycleGroups(hist: readonly HistoryRow[], byTime: boolean): CycleGroup[] {
  const byId = new Map<string, CycleGroup>();
  for (const r of hist) {
    let g = byId.get(r.cycleId);
    if (!g) {
      g = {
        id: r.cycleId,
        name: r.cycle,
        cycleN: r.cycleN,
        archived: r.archived,
        latestDate: r.date,
        rows: [],
        summary: "",
      };
      byId.set(r.cycleId, g);
    }
    if (r.date > g.latestDate) g.latestDate = r.date;
    g.rows.push(r);
  }
  return [...byId.values()]
    .sort((a, b) => b.latestDate.localeCompare(a.latestDate) || b.cycleN - a.cycleN)
    .map((g) => ({ ...g, summary: cycleSummary(g.rows, byTime) }));
}
