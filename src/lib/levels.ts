/**
 * Exercise levels and the ten colours a value list can wear. The live list is
 * `state.settings.levels`, edited on Settings; these are the five defaults a new app (or data
 * from before Settings existed) starts with. Exercises store a level by integer id, so removing
 * a level never shifts the ids of higher ones.
 */
import type { Colour, Level } from "@/lib/types";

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
