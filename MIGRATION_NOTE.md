# Migration note: log entries reference exercises by id only

Written 2026-12-23 against `01d8081`. **Status: implemented** on
`feat/exercise-refs`; checks in Snaptic, Delta Chat and on a device are still open.
Read `AGENTS.md` first; its invariants on stored data apply to every step.

## Problem

A log entry already points at its exercise by id (the slot, or `ex` when the slot is a repeat key
such as `x5~2`), but it also stores copies of two exercise fields:

| Field | Written by | Read by |
|---|---|---|
| `Entry.name` | `blankEntries`, `openDay` (`src/lib/cycles.ts`), `migrateLibrary` | `exName`, `latestExercise`, `exerciseNames`, `exSessionStats`, `cycle-page.tsx`, `session-editor.tsx` |
| `Entry.bw` | `blankEntries`, `openDay` | `itemLoad` (only when the exercise is gone), `session-editor.tsx` |

Consequences:

- Renaming an exercise leaves the old name in its logs. `exerciseNames` merges library names with
  logged names, so Analytics lists both, and the old one has empty charts.
- Analytics selects by name, so two exercises with the same name share one choice and their
  sessions are mixed.

The copies have one real use: naming a log after its exercise was deleted.

## Target shape

```ts
type Exercise = {
  // existing fields unchanged
  archived?: string;
  /** ISO date it was deleted. The record stays so its logs keep a name; nothing offers it. */
  deleted?: string;
};

type Entry = {
  ex?: string; // only when the slot is a repeat key
  sets: SetValue[];
  expr?: Record<string, string>;
  note?: string;
  skip?: boolean;
  wt?: number;
  // removed: name, bw
};
```

Rule: an entry names its exercise by id only, and no path removes an exercise record. An id
without a record therefore means the exercise has not arrived yet: Snaptic syncs `exercises` and
the cycles apart. The entry reads "(removed from library)" until it does, then resolves.

## Migration

One step at the end of the chain in `upgrade()`, for every cycle's sessions:

1. Resolve the entry's exercise with `entryEx(slot, entry)`.
2. If no record has that id and at least one of its entries copies a non-empty `name` (data from
   an older build), add one: that id, the latest copied `name` and `bw`, level 0, blank notes and
   video. Set `deleted` and `archived` to the date of the latest session that logs it, never
   today's date, so two devices migrating the same data write the same record. Without a copied
   name, add nothing: a deleted record made here could win the sync over the live exercise.
3. Remove `name` and `bw` from the entry.

**It runs on every load and has no version flag.** This departs from the flag rule in
`AGENTS.md` on purpose: flags are top-level fields that Snaptic syncs apart from the cycles, so a
device still on the old build can send a cycle with copied fields after the flag is set. The step
changes nothing on clean data. Update the invariant when this lands.

`STORAGE_KEY` stays `workout-tracker-v5`.

## Code changes

- `types.ts`, `migrations.ts`: the shape and the step above.
- `cycles.ts`: `blankEntries` and `openDay` stop writing `name` and `bw`.
- `session-editor.tsx`, `cycle-page.tsx`, `exName`, `itemLoad`: read the exercise record.
- `library.ts`: `deleteExercise` is always a soft delete: it sets `deleted` and `archived`, and
  removes the exercise from every plan and cycle day as before. No path removes an exercise
  record, "Delete Forever" on the Archive shelf included.
- `analytics.ts`, `analytics-tab.tsx`, `nav.tsx`, `workout-tab.tsx`: choose and match by exercise
  id; list active `exercises` only.
- **A deleted exercise cannot be selected or reopened anywhere**: the Workout list and its
  search, the Archive shelf, Restore, Duplicate, the plan editor's picker and its default for a new
  row, the Analytics picker and its opening choice. Counts (page summaries, hero cards, level
  use) leave it out. It appears only as a name on sessions already logged.
- `newCycle` and `duplicateCycle` skip items whose exercise is deleted, so a plan synced from an
  older copy cannot bring one back.
- `cycles.ts`: saving a session keeps logged entries its day no longer lists (relationship
  finding 1). This belongs in the same change: a `deleted` record is useless if the next save
  drops the logs it names.

## Compatibility

- **Old backups** load: the step runs on restore.
- **Devices on release 1.0.0** (the Prism build) resolve names by id, so they read the new data.
  They do not know `deleted`; `archived` keeps those records out of their pickers, and they appear
  on their Archive shelf.
- **Rollback**: an older build works on migrated data. The removed copies are not restored, and
  none are needed while the exercise record exists.

## Behaviour change

Archiving an exercise takes it out of every plan's current version. Older versions and started
cycles keep it, restoring does not put it back, and new cycles skip an archived exercise a plan
still lists. A plan that lists one cannot be saved.

Analytics charts active exercises only. An archived one keeps its history on its own page and gets
its charts back when restored; a deleted one keeps only its logs in the cycle history.

## Relationships between objects

Reviewed 2026-12-23. "Reference" stores an id; "copy" stores the data again.

| From | To | How | When the target goes |
|---|---|---|---|
| `Template.versions[].days[].items[].ex` | Exercise | reference | delete strips the item from every version |
| `Cycle.days[].items[].ex` | Exercise | reference | delete strips the item from every cycle |
| `Session.entries` slot or `Entry.ex` | Exercise | reference, plus copied `name` and `bw` | entry stays, named by the copy |
| `Cycle.templateId` + `templateV` | Template version | reference | kept; shown as "deleted plan vN" |
| `Cycle.days` | Template version days | copy, day ids kept | unaffected, on purpose |
| `Session.dayId` | Day of its own cycle | reference | cycle days are never removed |
| entry slot | `DayItem.key`, else `DayItem.ex` | shared key | see finding 1 |
| `Exercise.level` | `settings.levels[].id` | reference | kept; see finding 4 |
| Timer `cycleId` + `dayId` | Cycle day | reference, own storage key | timer is cleared |
| Analytics choice | Exercise | by name | see Problem above |

Findings, each reproduced in a temporary test unless marked:

1. **Saving a session can erase logs.** Delete an exercise, then edit and save a session that
   logged it: its sets are gone, though the delete dialog says logged sets stay. `openDay` builds
   the draft from the day's items only, and `saveCycle` replaces all entries with the draft.
2. **Changing "Counted by" rewrites history.** Sets carry no unit, so switching an exercise from
   reps to time turns 5 logged reps into 5 seconds. The editor gives no warning.
3. **An open plan editor can save a deleted exercise.** The draft still holds the id, and
   `savePlan` does not check that it exists.
4. **Removing a custom level loses its name.** Exercises keep the id and show "level N", while
   the dialog says they keep the level.
5. **A duplicated plan keeps its day ids.** `lastDayLog` matches by day id alone, so a cycle of
   the copy takes weights from cycles of the original plan.
6. **Two plans can both be the default.** `isDefault` sits on each plan and plans sync one by
   one, so two devices can each set one. `upgrade()` keeps both; the app uses the first.
7. **A session has no id** (from reading the code). It is identified by date and day, enough
   while a cycle logs each day once.

## Steps

1. **Migration.** Everything above, finding 1 and the Analytics choice by id.
2. **Protect logged data.**
   - Finding 2: "Counted by" is locked once the exercise has a logged set, in the editor and in
     `saveExercise`. The editor says why, and to duplicate the exercise to count it another way.
     Data already logged in the wrong unit is not converted; the user makes a correct exercise.
     Any cycle counts, archived ones too, and so does a skipped entry that holds sets, since
     unskipping shows them again. Blank entries do not lock it.
   - Finding 3: saving a plan checks that every exercise exists and is not deleted. Otherwise it
     refuses and names the day to fix, and the draft stays open. This holds for an unchanged draft
     too; its row says to pick another exercise, and Back leaves the plan as it was.
3. **Delete `prism/`** (done 2026-12-23, ahead of the device checks). The released build stays in
   the `v1.0.0` tag. The parity test passed one last time, on synthetic and real data; the results
   it checked on synthetic data are now plain tests of this app. Migrations of older data stay, so
   every backup still loads.
4. **Smaller fixes** (done 2026-12-23).
   - Finding 4: removing a level that exercises use asks which level they move to, then moves
     them and removes it in one change. The only level left cannot be removed while in use.
   - Finding 5: `lastDayLog` also requires the same `templateId`.
   - Finding 6: a top-level `defaultPlanId` names the one default plan, and `isDefault` leaves the
     plans. As a single synced value, two devices that disagree end with one choice, never two
     defaults. It is not in `settings`, which syncs as one value: a level edited on one device
     would undo a default picked on another. `upgrade()` runs on every load: with no
     `defaultPlanId` it takes the first active plan marked `isDefault`, and it always removes
     `isDefault`. An id that names no active plan falls back to the first active plan when read;
     archiving or deleting the default picks the next active plan.

Finding 7 stays as it is: add a session id only if one day may be logged twice in a cycle.

## Before release

- Make a backup on each device.
- Tests: re-saving a session keeps a deleted exercise's sets; rename shows one choice;
  same-named exercises stay apart; a deleted exercise is offered nowhere; an orphaned entry with
  a copied name gets its record, one without gets none and resolves when its exercise arrives;
  running `upgrade()` twice equals running it once; repeat slots (`x5~2`); a backup with copied
  fields restores clean.
- Snaptic: **do not add `exercises` to `collections` for this release.** `bot.example.toml` lists
  `templates` and `cycles`, so `exercises` syncs as one value and the last device to save wins. But
  that value is stored as one record with no id, and once `exercises` is a collection the runtime
  drops such a record: the new build would open without the exercise library. A changed list also
  makes `snaptic-bot review` refuse. The change needs a conversion step in Snaptic first.

## Moving data already in use

`upgrade()` converts data when it is read, and the first change made in the app saves the result.
Nothing is converted by hand. How the data reaches the new build depends on where the app runs:

- **Snaptic**: `pack workout-tracker` posts the new build and carries every synced record into it.
  Open every device online first, so its last edits are sent. Check the record count in the bot's
  notice, then use only the newest message.
- **Delta Chat without the Snaptic bot**: a new `.xdc` message has its own empty storage. Make a
  backup in the old app and restore it in the new one.

Keep the old message and a backup until the new one is checked.
