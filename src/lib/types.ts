/**
 * The stored data model: the JSON shape every release has saved under `workout-tracker-v5`,
 * so data already on a device and every backup file load. Migration flags (`_lvlV`, `_repsV`,
 * `_setsV`, `_planDoseV`, `_settingsV`) mark one-time upgrades that ran. Plans, cycles and logs
 * name an exercise by id only.
 */

/** One exercise in a plan or cycle day. `reps` holds seconds for a time-counted exercise. */
export type DayItem = {
  ex: string;
  /** A cycle day's log slot, set only when the day holds the same exercise more than once. */
  key?: string;
  sets: number;
  reps?: number;
  /** Kilograms: added to body weight for a bodyweight exercise, the lifted weight otherwise. */
  wt?: number;
  notes?: string;
};

export type Day = {
  id: string;
  name: string;
  color?: string;
  items: DayItem[];
};

export type Exercise = {
  id: string;
  name: string;
  level: number;
  notes: string;
  video: string;
  /** "time": sets and plan reps count seconds. Absent means reps. */
  by?: "reps" | "time";
  /** Bodyweight exercise. */
  bw?: boolean;
  archived?: string;
  /** ISO date it was deleted. The record stays so its logs keep a name; nothing offers it. */
  deleted?: string;
};

export type TemplateVersion = { v: number; updated: string; days: Day[] };

export type Template = {
  id: string;
  name: string;
  updated?: string;
  versions: TemplateVersion[];
  archived?: string;
};

/** A logged set: reps, or seconds for a time-counted exercise; "" = not done. */
export type SetValue = number | "";

export type Entry = {
  /** The exercise, when the entry's slot is a key rather than the exercise id. */
  ex?: string;
  sets: SetValue[];
  /** Formulas as typed, by field: `sets.<i>` → "16+2". */
  expr?: Record<string, string>;
  note?: string;
  skip?: boolean;
  wt?: number;
};

export type Session = {
  date: string;
  dayId: string;
  /** Workout time in seconds from the stopwatch; absent = not timed. */
  dur?: number;
  entries: Record<string, Entry>;
};

export type Cycle = {
  id: string;
  n?: number;
  name: string;
  templateId?: string;
  templateV?: number;
  created?: string;
  days: Day[];
  sessions: Session[];
  /** ISO date the cycle was marked Done; a done cycle is read-only. */
  done?: string;
  archived?: string;
};

export type Colour =
  | "gray"
  | "brown"
  | "orange"
  | "yellow"
  | "green"
  | "cyan"
  | "blue"
  | "purple"
  | "pink"
  | "red";

export type Level = { id: number; name: string; color: Colour };

export type Gender = "m" | "f";

/** Body data, kept as typed: numbers or "" while blank. */
export type Personal = {
  height: number | string;
  weight: number | string;
  gender: Gender;
  age: number | string;
  freq: number | string;
};

export type AppState = {
  exercises: Exercise[];
  templates: Template[];
  cycles: Cycle[];
  /** The one default plan. Read it with `defaultTpl`: it can name a plan that is gone. */
  defaultPlanId?: string;
  settings: { levels: Level[] };
  personal: Personal;
  _lvlV?: number;
  _repsV?: number;
  _setsV?: number;
  _planDoseV?: number;
  _settingsV?: number;
};
