/**
 * Exercise levels and the ten colours a value list can wear. The live list is
 * `state.settings.levels`, edited on Settings; these are the five defaults a new app (or data
 * from before Settings existed) starts with. Exercises store a level by integer id, so removing
 * a level never shifts the ids of higher ones; it moves the exercises that use it to another.
 */
import type { AppState, Colour, Level } from "@/lib/types";

export const COLOURS: readonly Colour[] = [
  "gray",
  "brown",
  "orange",
  "yellow",
  "green",
  "cyan",
  "blue",
  "purple",
  "pink",
  "red",
];

export const colourOf = (c: unknown): Colour =>
  COLOURS.includes(c as Colour) ? (c as Colour) : "gray";

/**
 * v1 was: 0 mobility/prehab · 1 activation · 2 main lift · 3 core · 4 cardio, remapped by
 * migrateLevels, so a level 4 from that era reads as cardio 3, never skill.
 */
export const DEFAULT_LEVELS: readonly Level[] = [
  { id: 0, name: "mobility", color: "gray" },
  { id: 1, name: "endurance", color: "green" },
  { id: 2, name: "strength", color: "blue" },
  { id: 3, name: "cardio", color: "orange" },
  { id: 4, name: "skill", color: "purple" },
];

/** activation → mobility, main lift / core → strength, cardio → cardio. */
export const LVL_V1_TO_V2: readonly number[] = [0, 0, 2, 2, 3];

/** The level with that id: from the live list, else a default, else "level <n>" in gray. */
export function levelOf(levels: readonly Level[], id: unknown): Level {
  const n = Math.max(0, Math.floor(Number(id)) || 0);
  return (
    levels.find((l) => l.id === n) ??
    DEFAULT_LEVELS.find((l) => l.id === n) ?? { id: n, name: `level ${n}`, color: "gray" }
  );
}

/* ---- changes made on the Settings page; each returns a new state ---- */

/** How many exercises carry the level, deleted ones aside. */
export const levelUse = (s: AppState, id: number): number =>
  s.exercises.filter((x) => !x.deleted && (x.level || 0) === id).length;

/**
 * Why `raw` cannot name a new level: blank, or already in the list in any case.
 *
 * @returns the message for the user, or null when the name is free.
 */
export function levelNameError(s: AppState, raw: string): string | null {
  const name = raw.trim();
  if (!name) return "A level needs a name.";
  if (s.settings.levels.some((l) => l.name.toLowerCase() === name.toLowerCase()))
    return `“${name}” is already in the list.`;
  return null;
}

/**
 * Adds a level after every id in use (on a level or an exercise), in the first colour no level
 * wears yet, so a new one stands apart.
 *
 * @throws Error when the name is blank or already in the list.
 */
export function addLevel(s: AppState, raw: string): AppState {
  const problem = levelNameError(s, raw);
  if (problem) throw new Error(problem);
  const name = raw.trim();
  const levels = s.settings.levels;
  const maxId = Math.max(-1, ...levels.map((l) => l.id), ...s.exercises.map((x) => x.level || 0));
  const color = COLOURS.find((c) => c !== "gray" && !levels.some((l) => l.color === c)) ?? "gray";
  return { ...s, settings: { ...s.settings, levels: [...levels, { id: maxId + 1, name, color }] } };
}

/**
 * Removes a level from the list and moves the exercises that carry it, deleted ones too, to
 * level `to`. While exercises use the level, nothing changes without another listed level to
 * move them to: they would keep an id whose name is gone.
 */
export function removeLevel(s: AppState, id: number, to: number | null = null): AppState {
  const levels = s.settings.levels.filter((l) => l.id !== id);
  const target = levels.find((l) => l.id === to);
  if (!target && levelUse(s, id)) return s;
  const exercises = target
    ? s.exercises.map((x) => ((x.level || 0) === id ? { ...x, level: target.id } : x))
    : s.exercises;
  return { ...s, exercises, settings: { ...s.settings, levels } };
}

export function setLevelColour(s: AppState, id: number, color: Colour): AppState {
  const levels = s.settings.levels.map((l) => (l.id === id ? { ...l, color } : l));
  return { ...s, settings: { ...s.settings, levels } };
}
