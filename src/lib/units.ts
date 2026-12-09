/** Ids, dates, and how reps, seconds and counts read. */

/** A short unique enough id for one device's records ("x" + 7 base-36 characters). */
export function uid(): string {
  return "x" + Math.random().toString(36).slice(2, 9);
}

/** A local date as YYYY-MM-DD. */
export function isoDate(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

/** Today on this device's clock, as YYYY-MM-DD. */
export function today(now: Date = new Date()): string {
  return isoDate(now);
}

/** Reps from a logged value: a number as is, text sums its digit runs ("16+2" → 18). */
export function parseReps(v: unknown): number {
  if (typeof v === "number") return v;
  const runs = String(v ?? "").match(/\d+/g);
  return runs ? runs.reduce((sum, run) => sum + Number(run), 0) : 0;
}

/**
 * Seconds from a logged set: a number as is, "45" / "45s" → 45, "1:30" → 90,
 * "1:02:03" → 3723; any other text sums its numbers as parseReps does.
 */
export function parseSeconds(v: unknown): number {
  if (typeof v === "number") return v;
  const t = String(v ?? "")
    .trim()
    .match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (t) {
    const [, a, b, c] = t;
    return c === undefined ? +a * 60 + +b : +a * 3600 + +b * 60 + +c;
  }
  return parseReps(v);
}

/** 45 → "45s", 90 → "1:30", 3723 → "1:02:03": seconds shown the way they are typed. */
export function fmtSecs(n: number): string {
  const s = Math.max(0, Math.round(n) || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  if (h) return `${h}:${String(m).padStart(2, "0")}:${ss}`;
  if (m) return `${m}:${ss}`;
  return `${s}s`;
}

/** 3120 → "52 min", 4500 → "1 h 15 min", 30 → "<1 min": a workout's length in words. */
export function durText(secs: number): string {
  if (secs > 0 && secs < 60) return "<1 min";
  const m = Math.round(secs / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** "1 entry", "2 entries", "2 days": a consonant + y takes -ies, everything else -s. */
export function plural(n: number, word: string): string {
  if (n === 1) return `${n} ${word}`;
  return `${n} ${/[^aeiou]y$/.test(word) ? word.slice(0, -1) + "ies" : word + "s"}`;
}

/** "3 sets × 12 reps", "3 sets × 45s" for a time-counted exercise, or "3 sets" with no target. */
export function doseText(sets: number | undefined, reps: number | undefined, by?: string): string {
  const s = plural(sets || 3, "set");
  if (!reps) return s;
  return `${s} × ${by === "time" ? fmtSecs(reps) : plural(reps, "rep")}`;
}
