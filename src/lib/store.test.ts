import { describe, expect, it } from "vitest";

import { upgrade } from "@/lib/migrations";
import {
  STORAGE_KEY,
  backupName,
  backupText,
  loadState,
  readBackup,
  saveState,
  tryChange,
  trySave,
} from "@/lib/store";
import { setDefault } from "@/lib/plans";
import { LEGACY_EMBEDDED, LEGACY_LIBRARY } from "@/lib/test-fixtures";
import type { Personal } from "@/lib/types";

const memoryStorage = (items: Record<string, string> = {}) => {
  const map = new Map(Object.entries(items));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  };
};

const SEED = {
  exercises: [{ id: "s", name: "Seeded", level: 0, notes: "", video: "" }],
  templates: [],
  cycles: [],
};

describe("loadState", () => {
  it("starts from the seed on a fresh install", () => {
    const s = loadState(memoryStorage(), SEED);
    expect(s.exercises.map((x) => x.name)).toEqual(["Seeded"]);
    expect(s.settings.levels).toHaveLength(5);
  });

  it("starts empty when the seed is missing or malformed", () => {
    expect(loadState(memoryStorage(), undefined).cycles).toEqual([]);
    expect(loadState(memoryStorage(), { templates: "x" }).templates).toEqual([]);
  });

  it("reads back what saveState wrote, upgraded once", () => {
    const storage = memoryStorage();
    const first = loadState(memoryStorage({ [STORAGE_KEY]: JSON.stringify(LEGACY_LIBRARY) }), SEED);
    saveState(storage, first);
    expect(loadState(storage, SEED)).toEqual(first);
  });

  it("prefers the saved copy over the seed", () => {
    const saved = { templates: [], cycles: [{ id: "c", name: "Saved", days: [], sessions: [] }] };
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify(saved) });
    expect(loadState(storage, SEED).cycles[0].name).toBe("Saved");
  });

  it("refuses a saved copy that is not JSON, so it is never overwritten", () => {
    const storage = memoryStorage({ [STORAGE_KEY]: "{not json" });
    expect(() => loadState(storage, SEED)).toThrow(`under "${STORAGE_KEY}" is not JSON`);
  });

  it("refuses a saved copy without plans and cycles", () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '{"templates":[]}' });
    expect(() => loadState(storage, SEED)).toThrow("is not Workout Tracker data");
  });
});

describe("readBackup", () => {
  const here: Personal = { height: 170, weight: 70, gender: "f", age: 40, freq: 3 };

  it("loads an old backup with two plans marked default with one default", () => {
    const [plan] = LEGACY_EMBEDDED.templates;
    const templates = [plan, { ...plan, id: "t2" }];
    const s = readBackup(JSON.stringify({ ...LEGACY_EMBEDDED, templates }), here);
    expect(s.defaultPlanId).toBe("t1");
    expect(s.templates.filter((t) => "isDefault" in t)).toEqual([]);
    expect(readBackup(backupText(setDefault(s, "t2")), here).defaultPlanId).toBe("t2");
  });

  it("keeps this device's body data when the backup has none", () => {
    const text = JSON.stringify({ templates: [], cycles: [] });
    expect(readBackup(text, here).personal).toEqual(here);
  });

  it("takes the backup's body data when it has some", () => {
    expect(readBackup(JSON.stringify(LEGACY_LIBRARY), here).personal.height).toBe(180);
  });

  it("round-trips a backup made by backupText", () => {
    const s = readBackup(JSON.stringify(LEGACY_LIBRARY), here);
    expect(readBackup(backupText(s), here)).toEqual(s);
  });

  it("restores a pre-library backup with embedded exercises", () => {
    const s = readBackup(JSON.stringify(LEGACY_EMBEDDED), here);
    expect(s.exercises.map((x) => x.name)).toEqual(["Pull-up", "Core Endurance", "Dip"]);
    expect(s.templates[0].versions[0].days[0].items).toHaveLength(2);
  });

  it("restores a backup whose logs copied exercise fields", () => {
    const data = upgrade(LEGACY_LIBRARY);
    const [session] = data.cycles[0].sessions;
    const entries = {
      p: { ...session.entries["p"], name: "Push-up", bw: false },
      gone: { sets: [3], name: "Old dip", bw: true },
    };
    const cycles = [{ ...data.cycles[0], sessions: [{ ...session, entries }] }];
    const s = readBackup(backupText({ ...data, cycles }), here);
    expect(s.cycles[0].sessions[0].entries).toEqual({
      p: session.entries["p"],
      gone: { sets: [3] },
    });
    expect(s.exercises.at(-1)).toMatchObject({
      id: "gone",
      name: "Old dip",
      deleted: session.date,
    });
  });

  it("rejects a current-format backup missing its exercises list", () => {
    const repro = JSON.stringify({
      templates: [
        {
          id: "t",
          name: "P",
          versions: [
            { v: 1, days: [{ id: "d", name: "A", items: [{ ex: "x1", sets: 3, reps: 5 }] }] },
          ],
        },
      ],
      cycles: [],
    });
    expect(() => readBackup(repro, here)).toThrow("missing its exercises list");
  });

  it("rejects backups with malformed exercises, plans or cycles", () => {
    expect(() =>
      readBackup(JSON.stringify({ exercises: {}, templates: [], cycles: [] }), here),
    ).toThrow("exercises list is not an array");
    expect(() =>
      readBackup(
        JSON.stringify({ exercises: [], templates: [{ id: "t", name: "P" }], cycles: [] }),
        here,
      ),
    ).toThrow("has no versions");
    expect(() =>
      readBackup(
        JSON.stringify({
          exercises: [],
          templates: [{ id: "t", name: "P", versions: [] }],
          cycles: [],
        }),
        here,
      ),
    ).toThrow("has no versions");
    expect(() =>
      readBackup(
        JSON.stringify({
          exercises: [],
          templates: [{ id: "t", name: "P", versions: [{ v: 1 }] }],
          cycles: [],
        }),
        here,
      ),
    ).toThrow("has no days list");
    expect(() =>
      readBackup(
        JSON.stringify({ exercises: [], templates: [], cycles: [{ id: "c", days: [] }] }),
        here,
      ),
    ).toThrow("has no sessions list");
    expect(() =>
      readBackup(
        JSON.stringify({ exercises: [], templates: [], cycles: [{ id: "c", sessions: [] }] }),
        here,
      ),
    ).toThrow("has no days list");
  });

  it("rejects a file that is not JSON or not this app's", () => {
    expect(() => readBackup("hello", here)).toThrow("The file is not JSON");
    expect(() => readBackup('{"cycles":[]}', here)).toThrow("is not Workout Tracker data");
    expect(() => readBackup("null", here)).toThrow("is not Workout Tracker data");
  });

  it("names the file by day", () => {
    expect(backupName("2026-12-10")).toBe("workout-tracker-backup-2026-12-10.json");
  });
});

const failing = (error: Error) => ({
  setItem: () => {
    throw error;
  },
});

describe("trySave and tryChange", () => {
  const state = loadState(memoryStorage(), SEED);

  it("saves and reports nothing when storage takes the data", () => {
    const storage = memoryStorage();
    expect(trySave(storage, state)).toBeNull();
    expect(storage.getItem(STORAGE_KEY)).toBe(JSON.stringify(state));
  });

  it("reports a full storage instead of throwing", () => {
    const full = Object.assign(new Error("quota"), { name: "QuotaExceededError" });
    expect(trySave(failing(full), state)).toBe("Not saved: storage is full. Make a backup.");
  });

  it("reports any other write failure with its reason", () => {
    expect(trySave(failing(new Error("denied")), state)).toBe("Not saved: denied");
  });

  it("applies a change that succeeds", () => {
    const result = tryChange(state, (s) => ({ ...s, cycles: [] }));
    expect(result.problem).toBeNull();
    expect(result.data).not.toBe(state);
  });

  it("keeps the data and reports a change that throws", () => {
    const result = tryChange(state, () => {
      throw new Error("No cycle c1");
    });
    expect(result).toEqual({ data: state, problem: "Not changed: No cycle c1" });
    expect(result.data).toBe(state);
  });
});
