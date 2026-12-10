/**
 * The Personal tab's calculators. BMR is Mifflin–St Jeor (1990); TDEE = BMR × the activity
 * factor for the weekly workout count; BMI bands are the WHO adult ones (not for under-18s).
 * Each result shows as soon as the fields it needs are filled in.
 */
import type { AppState, Colour, Personal } from "@/lib/types";
import { isoDate } from "@/lib/units";

export type NumericField = "height" | "weight" | "age" | "freq";

export type FieldSpec = {
  key: NumericField;
  label: string;
  icon: string;
  min: number;
  max: number;
  step: number;
  unit: string;
};

export const PD_FIELDS: readonly FieldSpec[] = [
  { key: "height", label: "Height", icon: "📏", min: 100, max: 250, step: 1, unit: "cm" },
  { key: "weight", label: "Weight", icon: "⚖", min: 25, max: 350, step: 0.1, unit: "kg" },
  { key: "age", label: "Age", icon: "🎂", min: 15, max: 100, step: 1, unit: "years" },
  { key: "freq", label: "Workouts/week", icon: "🏋", min: 0, max: 14, step: 1, unit: "per week" },
];

export type Activity = { upTo: number; factor: number; label: string };

/** The first row whose limit covers the weekly workout count. */
export const ACTIVITY: readonly Activity[] = [
  { upTo: 0, factor: 1.2, label: "sedentary" },
  { upTo: 3, factor: 1.375, label: "lightly active" },
  { upTo: 5, factor: 1.55, label: "moderately active" },
  { upTo: 7, factor: 1.725, label: "very active" },
  { upTo: Infinity, factor: 1.9, label: "extra active" },
];

/** A field's number, or null when blank or outside its plausible range. */
export function pdNum(p: Personal, key: NumericField): number | null {
  const f = PD_FIELDS.find((x) => x.key === key);
  const raw = p[key];
  if (!f || raw === "" || raw === undefined || raw === null) return null;
  const v = Number(raw);
  return Number.isFinite(v) && v >= f.min && v <= f.max ? v : null;
}

export const activityOf = (freq: number): Activity =>
  ACTIVITY.find((a) => freq <= a.upTo) ?? ACTIVITY[ACTIVITY.length - 1];

export function bmiCategory(v: number): { label: string; color: Colour } {
  if (v < 18.5) return { label: "Underweight", color: "blue" };
  if (v < 25) return { label: "Normal", color: "green" };
  if (v < 30) return { label: "Overweight", color: "orange" };
  return { label: "Obese", color: "red" };
}

export type PersonalResults = {
  bmi: number | null;
  /** Healthy weight range in kg for the height (BMI 18.5–24.9). */
  range: [number, number] | null;
  bmr: number | null;
  tdee: number | null;
  act: Activity | null;
  /** Daily protein in grams, 1.6–2.2 g per kg. */
  protein: [number, number] | null;
};

/** Every calculator the filled-in fields allow; a missing input leaves its result null. */
export function personalResults(p: Personal): PersonalResults {
  const h = pdNum(p, "height");
  const w = pdNum(p, "weight");
  const a = pdNum(p, "age");
  const f = pdNum(p, "freq");
  const r: PersonalResults = {
    bmi: null,
    range: null,
    bmr: null,
    tdee: null,
    act: null,
    protein: null,
  };
  if (h && w) r.bmi = w / Math.pow(h / 100, 2);
  if (h) {
    const [lo, hi] = [18.5, 24.9].map((b) => Math.round(b * Math.pow(h / 100, 2) * 10) / 10);
    r.range = [lo, hi];
  }
  if (w) r.protein = [Math.round(w * 1.6), Math.round(w * 2.2)];
  if (h && w && a) r.bmr = Math.round(10 * w + 6.25 * h - 5 * a + (p.gender === "f" ? -161 : 5));
  if (f !== null) r.act = activityOf(f);
  if (r.bmr && r.act) r.tdee = Math.round(r.bmr * r.act.factor);
  return r;
}

/** Sessions logged per week over the last 28 days (local dates), to one decimal. */
export function loggedPerWeek(s: AppState, now: Date = new Date()): number {
  const from = new Date(now);
  from.setDate(from.getDate() - 27);
  const start = isoDate(from);
  let n = 0;
  for (const c of s.cycles) for (const sess of c.sessions) if (sess.date >= start) n += 1;
  return Math.round((n / 4) * 10) / 10;
}

/** The body data editor's draft: every field as typed. */
export type PersonalDraft = {
  height: string;
  weight: string;
  gender: Personal["gender"];
  age: string;
  freq: string;
};

const DRAFT_KEYS = ["height", "weight", "gender", "age", "freq"] as const;

const text = (v: number | string | undefined) => (v === undefined || v === null ? "" : String(v));

export function personalDraft(p: Personal): PersonalDraft {
  return {
    height: text(p.height),
    weight: text(p.weight),
    gender: p.gender === "f" ? "f" : "m",
    age: text(p.age),
    freq: text(p.freq),
  };
}

/** Whether the draft differs from the saved body data, compared as text like Prism. */
export const personalDirty = (d: PersonalDraft, p: Personal): boolean =>
  DRAFT_KEYS.some((k) => String(d[k] ?? "") !== String(p[k] ?? ""));

/** Filled-in fields whose value falls outside their plausible range. */
export const outOfRange = (d: PersonalDraft): FieldSpec[] =>
  PD_FIELDS.filter((f) => d[f.key].trim() !== "" && pdNum(d, f.key) === null);

/** The draft as stored: trimmed text, as the Prism editor saved it. */
export const savePersonal = (d: PersonalDraft): Personal => ({
  height: d.height.trim(),
  weight: d.weight.trim(),
  gender: d.gender,
  age: d.age.trim(),
  freq: d.freq.trim(),
});
