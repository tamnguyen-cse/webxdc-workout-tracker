/**
 * Loading and saving the app's data. localStorage is the live copy on this device (a webxdc
 * app gets its own storage per chat instance); `data/seed.js` (`window.WT_SEED`) is read only
 * when the device has nothing saved, and never written back.
 */
import { upgrade } from "@/lib/migrations";
import type { AppState, Personal } from "@/lib/types";

/** Never change it to reset data: add a migration to upgrade() instead. */
export const STORAGE_KEY = "workout-tracker-v5";
/* 2026-10-31…11-05 the key was bumped to -v6, which hid the -v5 data. A browser that saved
   under -v6 in that window still loads it while -v5 is empty. */
export const STRAY_KEY = "workout-tracker-v6";
/** The workout timer's own key: the running clock lives outside the data. */
export const TIMERS_KEY = "workout-tracker-timers";
/** Every key Erase everything clears, with the Prism build's gallery and theme keys. */
export const APP_KEYS = [
  STORAGE_KEY,
  STRAY_KEY,
  TIMERS_KEY,
  "workout-tracker-cols",
  "workout-tracker-theme",
] as const;

type Shaped = { templates: unknown[]; cycles: unknown[]; personal?: Personal };

const isShaped = (value: unknown): value is Shaped =>
  typeof value === "object" &&
  value !== null &&
  Array.isArray((value as Record<string, unknown>)["templates"]) &&
  Array.isArray((value as Record<string, unknown>)["cycles"]);

const EMPTY_SEED: Shaped = { templates: [], cycles: [] };

/** The seed data/seed.js set, or an empty start when it is missing or malformed. */
export function readSeed(seed: unknown): Shaped {
  return isShaped(seed) ? seed : EMPTY_SEED;
}

/**
 * Parses text as this app's data (stored or a backup file), not yet upgraded.
 *
 * @throws Error naming what is wrong: not JSON, or no plans and cycles lists.
 */
export function parseStored(text: string, where: string): Shaped {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    throw new Error(`${where} is not JSON (${why})`, { cause: error });
  }
  if (!isShaped(value))
    throw new Error(`${where} is not Workout Tracker data (no plans or cycles)`);
  return value;
}

/**
 * Reads the app's data, upgraded to the current shape: the saved copy, else the copy under the
 * stray -v6 key, else the seed.
 *
 * @throws Error when the saved copy cannot be read; the caller must then not overwrite it.
 */
export function loadState(storage: Pick<Storage, "getItem">, seed: unknown): AppState {
  const text = storage.getItem(STORAGE_KEY);
  if (text !== null) return upgrade(parseStored(text, `Saved data under "${STORAGE_KEY}"`));
  const stray = storage.getItem(STRAY_KEY);
  if (stray !== null) {
    try {
      return upgrade(parseStored(stray, STRAY_KEY));
    } catch (error) {
      // Nothing writes the stray key any more, so a damaged copy there is ignored.
      console.warn(`Ignoring unreadable data under "${STRAY_KEY}"`, error);
    }
  }
  return upgrade(readSeed(seed));
}

export function saveState(storage: Pick<Storage, "setItem">, state: AppState): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Saves `state` and says why it could not, so a full storage never takes the app down.
 *
 * @returns null when saved, else a message for the user.
 */
export function trySave(storage: Pick<Storage, "setItem">, state: AppState): string | null {
  try {
    saveState(storage, state);
    return null;
  } catch (error) {
    if (error instanceof Error && error.name === "QuotaExceededError")
      return "Not saved: storage is full. Make a backup.";
    return `Not saved: ${reason(error)}`;
  }
}

/**
 * Runs a change on `data`. A change that throws leaves the data as it was and says why.
 *
 * @returns the changed data and null, or the same data and a message for the user.
 */
export function tryChange(
  data: AppState,
  next: (current: AppState) => AppState,
): { data: AppState; problem: string | null } {
  try {
    return { data: next(data), problem: null };
  } catch (error) {
    return { data, problem: `Not changed: ${reason(error)}` };
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function checkBackupDays(days: unknown, hasExercises: boolean, where: string): void {
  if (!Array.isArray(days)) throw new Error(`${where} in the backup has no days list`);
  for (const d of days) {
    if (!isRecord(d)) throw new Error("A day in the backup is not an object");
    if (!hasExercises && d["items"] !== undefined)
      throw new Error("The backup is missing its exercises list");
  }
}

function checkBackupTemplate(t: unknown, hasExercises: boolean): void {
  if (!isRecord(t) || !Array.isArray(t["versions"]) || !t["versions"].length)
    throw new Error("A plan in the backup has no versions");
  for (const v of t["versions"]) {
    if (!isRecord(v)) throw new Error("A plan version in the backup has no days list");
    checkBackupDays(v["days"], hasExercises, "A plan version");
  }
}

function checkBackupCycle(c: unknown, hasExercises: boolean): void {
  if (!isRecord(c)) throw new Error("A cycle in the backup is not an object");
  checkBackupDays(c["days"], hasExercises, "A cycle");
  if (!Array.isArray(c["sessions"])) throw new Error("A cycle in the backup has no sessions list");
}

function checkBackupShape(data: Shaped): void {
  const raw = data as Record<string, unknown>;
  const hasExercises = raw["exercises"] !== undefined;
  if (hasExercises && !Array.isArray(raw["exercises"]))
    throw new Error("The backup's exercises list is not an array");
  for (const t of data.templates) checkBackupTemplate(t, hasExercises);
  for (const c of data.cycles) checkBackupCycle(c, hasExercises);
}

/**
 * A backup file's data, upgraded, to replace everything. A backup without body data keeps
 * this device's `personal`.
 *
 * @throws Error when the file is not a Workout Tracker backup.
 */
export function readBackup(text: string, current: Personal): AppState {
  const data = parseStored(text, "The file");
  checkBackupShape(data);
  return upgrade(data.personal ? data : { ...data, personal: structuredClone(current) });
}

/** The backup file's name: workout-tracker-backup-YYYY-MM-DD.json. */
export const backupName = (day: string): string => `workout-tracker-backup-${day}.json`;

/** A backup's text: the whole state, indented as the Prism app wrote it. */
export const backupText = (state: AppState): string => JSON.stringify(state, null, 2);
