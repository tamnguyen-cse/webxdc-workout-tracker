/**
 * The About and Help sheets' words. Add a CHANGES entry (newest first) for every build handed
 * out: its top version is the one shown everywhere.
 */

export const ABOUT = {
  summary: "Plan calisthenics workouts, log every set, and see your progress over time.",
  features: [
    "Plan: build workout plans as days of exercises with sets, reps or seconds and weight; " +
      "every edit keeps the earlier version.",
    "Log: run a plan as a cycle and log each session — type 16+2 and it adds up — with a " +
      "workout timer that keeps running while you train.",
    "Workout: your exercise library with levels, notes and video links, plus your best and " +
      "latest sets for each.",
    "Personal: BMI, BMR, daily calories and protein from your body data.",
    "Analytics: reps, weight and workout time over a date range, and a calendar of sessions.",
    "Archive exercises, plans and cycles you no longer use; their history stays.",
  ],
  data: [
    {
      title: "Stays on this device",
      text: "Nothing is uploaded. Erasing the app or this device's storage deletes it.",
    },
    {
      title: "Works offline",
      text: "The app never connects to the internet; it only opens links you tap.",
    },
    {
      title: "Back up to keep a copy",
      text: "Settings → Make a backup saves everything in one file you can restore later.",
    },
  ],
} as const;

export type Change = { v: string; date: string; what: string };

/* Versions were numbered on 2026-11-22, from the milestones in the research README. */
export const CHANGES: readonly Change[] = [
  {
    v: "2.0.0",
    date: "2026-11-22",
    what:
      "Runs as a Delta Chat mini app: data stays on the device, with backup, restore and " +
      "erase in Settings, and this About page. Analytics by date range, a Logged summary " +
      "on each exercise, day tabs in the plan editor.",
  },
  {
    v: "1.6.0",
    date: "2026-11-21",
    what: "Settings page with editable exercise levels, and the new indigo look.",
  },
  {
    v: "1.5.0",
    date: "2026-11-17",
    what: "One workout timer for the whole app, recorded on each session.",
  },
  {
    v: "1.4.0",
    date: "2026-11-07",
    what:
      "Archive, cycles marked Done, the same exercise twice in one day, average reps and " +
      "weight in Analytics.",
  },
  {
    v: "1.3.0",
    date: "2026-10-31",
    what: "Personal tab with body data and BMI, BMR and calorie calculators.",
  },
  {
    v: "1.2.0",
    date: "2026-10-09",
    what: "Exercises counted by time, duplicate plans, and a View picker for lists.",
  },
  {
    v: "1.1.0",
    date: "2026-09-24",
    what: "Workout exercise library, keyboard shortcuts, and light / dark themes.",
  },
  {
    v: "1.0.0",
    date: "2026-09-22",
    what: "First version: plans, cycles and set logging, replacing the Google Sheet.",
  },
];

export const APP_VERSION = CHANGES[0].v;
export const APP_UPDATED = CHANGES[0].date;

export const HELP = {
  steps: [
    ["Add your exercises", "Workout tab → New: name, level, reps or time, notes and a video link."],
    [
      "Build a plan",
      "Plan tab → New: add days, put exercises in each with sets, reps or seconds and " +
        "weight, then Save. Set as default picks the plan new cycles use.",
    ],
    [
      "Start a cycle",
      "Log tab → New cycle copies the default plan, so later plan edits never change it.",
    ],
    [
      "Log a session",
      "Open the cycle, Edit, pick the day and type each set — 16+2 adds up. Start the " +
        "timer while you train, then Save. Mark the cycle Done when it is finished.",
    ],
    [
      "See your progress",
      "Analytics: pick a date range and an exercise; tap a calendar day for its sessions.",
    ],
  ],
} as const;
