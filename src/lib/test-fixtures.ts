/* Synthetic stored data in the shapes older builds saved, for the migration tests and as
   sample data. Never real data: that lives in ../_data/workout-tracker/, outside this public repo. */

/** The oldest shape: every day embeds its exercises, with free-text targets and sets. */
export const LEGACY_EMBEDDED = {
  _synced: "2026-10-01",
  templates: [
    {
      id: "t1",
      name: "Rings",
      isDefault: true,
      versions: [
        {
          v: 1,
          updated: "2026-09-01",
          days: [
            {
              id: "d1",
              name: "Pull",
              color: "blue",
              exercises: [
                { id: "a", name: "Pull-up", target: "x12", level: 2, sets: 4, notes: "slow" },
                { id: "b", name: "Core Endurance", target: "30s", level: 3 },
              ],
            },
          ],
        },
      ],
    },
  ],
  cycles: [
    {
      id: "c1",
      n: 1,
      name: "Cycle 1",
      templateId: "t1",
      templateV: 1,
      created: "2026-09-02",
      days: [
        {
          id: "d1",
          name: "Pull",
          exercises: [
            {
              id: "a2",
              name: "Pull-up",
              target: "20 · 18 · 18",
              video: "https://example.com/v",
              notes: "ring",
            },
            { id: "c", name: "Dip", level: 4 },
          ],
        },
      ],
      sessions: [
        {
          date: "2026-09-03",
          dayId: "d1",
          entries: {
            a2: { sets: ["16+2", "12", ""], note: "" },
            c: { sets: ["8", "7x3", "oops"], note: "tired" },
          },
        },
      ],
    },
  ],
};

/** A later shape: one library, levels remapped, but text sets, a plan dose on the library and
    no settings yet. Holds a time-counted exercise and one exercise twice in a day. */
export const LEGACY_LIBRARY = {
  _lvlV: 2,
  _repsV: 1,
  exercises: [
    { id: "p", name: "Push-up", level: 2, notes: "", video: "", sets: 4, reps: 15, wt: 5 },
    { id: "h", name: "Hollow hold", level: 1, notes: "", video: "", by: "time", reps: 45 },
    { id: "r", name: "Ring row", level: 2, notes: "", video: "" },
  ],
  templates: [
    {
      id: "t1",
      name: "Base",
      versions: [
        {
          v: 1,
          updated: "2026-10-01",
          days: [
            {
              id: "d1",
              name: "Push",
              items: [{ ex: "p" }, { ex: "h", sets: 3 }, { ex: "r", sets: 3, bw: true }],
            },
          ],
        },
      ],
    },
    { id: "t2", name: "Old", archived: "2026-10-05", versions: [{ v: 1, updated: "", days: [] }] },
  ],
  cycles: [
    {
      id: "c1",
      name: "Cycle 1",
      templateId: "t1",
      templateV: 1,
      days: [
        {
          id: "d1",
          name: "Push",
          items: [{ ex: "p", sets: 3, reps: 10 }, { ex: "h" }, { ex: "p", sets: 2, wt: 10 }],
        },
      ],
      sessions: [
        {
          date: "2026-10-02",
          dayId: "d1",
          dur: 3120,
          entries: {
            p: { sets: ["10", "9+1", "8"], note: "", wt: 5 },
            h: { sets: ["45s", "1:30", "40+5", "1:02:03", "nope"], note: "" },
          },
        },
        {
          date: "2026-10-04",
          dayId: "d1",
          entries: {
            p: { sets: [12, 11, ""], note: "", skip: true },
            h: { sets: [30, 60], note: "", expr: { "sets.1": "30+30" } },
          },
        },
      ],
    },
  ],
  personal: { height: 180, weight: 75, gender: "m", age: 31, freq: 4 },
};
