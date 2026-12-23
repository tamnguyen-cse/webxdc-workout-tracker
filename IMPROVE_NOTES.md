# Improve notes: bug fixes after the liquid-glass port

Handoff notes for agents fixing the bugs found by a bugs-only audit of the React app on
`feat/liquid-glass` at `bde9f06` (2026-12-11). Each fix is self-contained: read this file,
`AGENTS.md`, and the files a fix names, then work the phases in order. File:line references are
as of `bde9f06`; re-find the code with the quoted snippet if lines have moved.

## Owner decisions (2026-12-12)

- **Prism is frozen.** (Deleted 2026-12-23, with its parity test; checks on devices in Snaptic and
  Delta Chat are still open.) `prism/` gets no fixes; it is deleted in refactor phase 6
  (`REFACTOR_NOTES.md`). Fix only the React app. A rule shared with Prism changes on the React
  side only.
- **Kit bugs go upstream, not into the copy.** Never edit `src/components/liquid-glass/`
  (`AGENTS.md` invariant). The owner verifies each kit bug and opens the upstream issue on
  `bilalgursen/liquid-glass`; agents only draft the report (phase 6).
- **Plan version numbers:** next number = 1 + the largest of the plan's remaining
  `versions[].v` and the `templateV` of every cycle made from it. No data model change.
- **The stray `-v6` key is dead.** The owner's devices hold no `workout-tracker-v6` copy; remove
  the fallback (P5-01).
- **Tests need no new dependencies.** Vitest runs in node with no DOM. Put each fix's logic in a
  pure function in `src/lib/` and unit-test it there. Do not add jsdom or Testing Library.

Phases and item ids are numbered in order after review dropped some bugs from the audit's list.

## Rules for every fix

- Branch from `feat/liquid-glass` (or `main` once it is merged), one branch per phase. Never
  commit to `main`; never force-push.
- Conventional commits, imperative, subject ≤ 72 chars, one fix per commit:
  `fix(log): …`, `fix(settings): …`, `docs: …`. Stage files by explicit path.
- Each fix adds a test in `src/lib/*.test.ts` that fails before the change and passes after.
  Use `src/lib/test-fixtures.ts` for data; pin the clock with fake timers when dates matter.
- Gate before every commit: `pnpm check` exits 0 with zero warnings. After any change under
  `src/`, run `pnpm build` and commit the rebuilt root `index.html`, `script.js`, `style.css` in
  the same commit (the `build-fresh` hook fails otherwise). Never hand-edit those three files.
- `src/lib/prism-parity.test.ts` must keep passing until `prism/` is deleted. It compares
  `niceTicks` (maxima `0, 0.4, 1, 7, …`) and `upgrade()` on its fixtures. Put new edge cases in
  the module's own test file, not in the parity test. If a React-only fix makes an existing
  parity case fail, stop and report it rather than editing Prism.
- `change()` updaters stay pure and never throw: validate against `data` before calling
  `change`. Editor screens change through `setScreen((cur) => …)`, never `{ ...screen }`.
- Refused actions show `toast.error` naming what failed. No `window.confirm`/`alert`; confirms
  go through `ask()`.
- No `pnpm dev`, browsers or messenger sessions. Checks marked MANUAL are for the owner: list
  the ones that remain in the PR body.

## Phase 1: crashes

### P1-01 [medium] A storage write failure inside the setState updater blanks the app
`src/lib/use-app-data.ts:38-42`: `change` calls `saveState(localStorage, updated)` inside the
`setLoaded` updater. `saveState` (`src/lib/store.ts`) is a bare `setItem` and throws
`QuotaExceededError` when storage is full. React re-runs the updater during render, the error
propagates, and with no error boundary (`src/main.tsx` renders `<StrictMode><App/></StrictMode>`)
React unmounts the root: a blank page and a lost edit. Model functions that throw on a missing id
(`library.ts:87`, `model.ts:161`, `model.ts:186`, `cycles.ts:21`) do the same through `change`.
`replace()` also calls `saveState` unguarded.

Fix:
1. Keep the updater pure. Compute the next state in the updater; save in a `useEffect` keyed on
   `data` that does nothing while `error` is set (unreadable stored data is never overwritten).
   Keep a ref to the last state written and save only when `data` differs from it. Do not skip
   "the first render" with a flag: `<StrictMode>` runs every effect twice on mount, so the flag
   flips on the first run and the second run saves anyway. `replace()` then only sets the state
   and clears `error`; the effect saves it, so a restore is never written twice.
2. Wrap every `saveState` call (`change`'s effect and `replace`) in try/catch. On failure keep
   the in-memory data and show `toast.error("Not saved: storage is full. Make a backup.")`.
3. Catch errors thrown by `next` inside the updater and return `current` unchanged, reporting
   the error through the toast.
4. Add a top-level error boundary around `<App/>` in `src/main.tsx` that shows a message
   instead of a blank page.

Test: a Storage stub whose `setItem` throws; saving reports the failure and the data still
updates in memory. Put the save-and-report logic in a pure helper to test it in node.

### P1-02 [high] Adding a level whose name already exists blanks the app
`src/components/level-list.tsx:31-36` wraps `change((current) => addLevel(current, name))` in
try/catch, but `addLevel` (`src/lib/levels.ts:64-66`) throws inside the updater, so the catch
never runs, no toast shows and the root unmounts. Repro: Settings → Exercise levels, type an
existing level's name in any case, press Add. Do after P1-01.

Fix: add `levelNameError(s: AppState, raw: string): string | null` to `src/lib/levels.ts`
(blank and case-insensitive duplicate checks). In `add()`, check `data` first and
`toast.error(message)` on a hit. Make the updater safe on stale data:
`change((cur) => (levelNameError(cur, name) ? cur : addLevel(cur, name)))`. Drop the useless
try/catch.

Test: `levelNameError` returns a message for a duplicate in another case and for a blank name,
and `null` for a new name.

## Phase 2: wrong state in the UI

### P2-01 [medium] A timer from a cycle marked Done or archived comes back when reopened
`src/components/workout-timer.tsx:72-77`: when `orphaned(data, timer)` turns true, the `gone`
effect clears the ref, the stored key and the live timer, but never calls `setTimerState(null)`.
Reopening or restoring the cycle flips `gone` back to false and the stale timer reappears,
counting from its original `since`; a later Save can record its stale `secs` as `dur`.

Fix: in the `gone` effect replace the three manual lines with `put(null); endLive();` and add
`put` to the deps (`[gone, put]`).

Test: a pure helper for the sequence "timer started on a cycle → cycle marked done → reopened"
ends with no timer and no stored `workout-tracker-timers` value.

### P2-02 [medium] Enter in the running timer's read-only time field pauses the timer
`src/components/session-editor.tsx:117`: `onKeyDown={(e) => e.key === "Enter" && typed()}` has
no guard. The field is `readOnly={run}` but still takes focus, so Enter calls `typed()`, which
calls `setPaused` and stops the clock. With the timer stopped, Enter with nothing typed marks
the day dirty although nothing changed.

Fix: `onKeyDown={(e) => e.key === "Enter" && typing !== null && typed()}`, and
`if (run) return;` at the top of `typed()`.

Test: move the "should Enter commit the typed time" decision into a pure function; it returns
false while running and when nothing was typed.

### P2-03 [medium] Deleting the open day's session leaves its values in the inputs
`src/components/log-tab.tsx:469-481` rebuilds the open day's draft with
`pickDay(deleteSession(...), rest, dayId)`. `openDay` (`src/lib/cycles.ts:204`) always returns
`version: 0`, and the set, weight and note inputs are uncontrolled (`defaultValue`) and keyed
only by `ds.version`, so they keep showing the deleted values. After one edit, Save writes the
blank draft values for every untouched field.

The handler also builds the new screen from the `screen` and `data` it captured before
`await ask(...)`, the stale-draft pattern the rules forbid.

Fix: when `dayId === draft.dayId`, give the rebuilt day draft `version: ds.version + 1` so every
input remounts. Put the rebuild in a pure `src/lib/cycles.ts` function that takes the state after
the delete and the current draft, and call it inside `setScreen((cur) => …)` with the deleted
state computed from the latest data, not from the closure.

Test: the rebuilt draft's version is greater than the old one.

### P2-04 [medium] The quick "New exercise" form stays open after a day switch, add or delete
`src/components/plan-editor.tsx:285-286, 303-304, 372-373` call `onQuick(null)` and then
`onDay`/`onDraft` in one handler. In `src/components/plan-tab.tsx` those callbacks (title
onChange 393, `onDraft` 414-416, `onDay` 420, `onQuick` 421) do `setScreen({ ...screen, … })`
from the rendered screen, so the second update brings `quick` back. "Create & Add" then adds the
exercise to the newly picked day.

Fix: write all four as functions of the latest value, like `edit` at 418, e.g.
`onDay={(dayId) => setScreen((cur) => (cur?.mode === "edit" ? { ...cur, dayId } : cur))}`.

Test: move the screen updaters into a pure function; applying "close quick" then "change day"
leaves `quick` null.

### P2-05 [low] ⌘Enter saves the editor while an alert is open over it
`src/components/record-page.tsx:59-63`: the ⌘/Ctrl+Enter branch runs before the
`event.defaultPrevented || event.isComposing` guard (64) and the
`document.querySelector(OVER_PAGE)` guard (66). ⌘Enter during "Discard unsaved changes?" saves
the edits the alert offers to discard.

Fix: move both guards above the ⌘Enter branch. Keep Escape and the view keys after them.

Test: move the key-routing decision into a pure function; ⌘Enter with an open overlay, a
prevented event or an IME composition does not save.

### P2-06 [low] The layout choice is not shared between mounted list tabs
`src/components/list-tools.tsx:13`: `useView` keeps its own `useState` per caller, though its
doc says the layout is shared. Every tab stays mounted, so changing the layout in the Plan tab
leaves Workout and Log on the old layout until reload.

Fix: one shared value. A small store module (current value, listeners, setter that calls
`saveView`) read through `useSyncExternalStore(subscribe, () => current)`.

Test: put the store in `src/lib/`; a set notifies every subscriber and persists the value.

## Phase 3: data and charts

### P3-01 [low] `niceTicks` makes duplicate gridlines and labels for small maxima
`src/lib/analytics.ts:178-188` rounds ticks to one decimal while the step can be 0.025 or 0.05:
`niceTicks(0.1)` is `[0,0,0.1,0.1,0.1]`. The weight chart reaches such maxima, and
`src/components/line-chart.tsx:106-107` keys ticks by value, so React logs duplicate keys and can
drop or double gridlines.

Fix (React only): for non-time charts keep the step at least 0.1:
`Math.max(0.1, [1, 2, 2.5, 5, 10].map((f) => f * mag).find((v) => v >= raw))`.

Test, in the analytics tests (not the parity test): for 0.1 and 0.2,
`new Set(niceTicks(m)).size === niceTicks(m).length`. The floor changes only maxima below 0.4 and
the smallest non-zero parity maximum is 0.4, so the parity test should still pass; run it.

### P3-02 [low] A new plan version reuses a deleted latest version's number
`savePlan` (`src/lib/plans.ts:139`) numbers the next version `curV(t).v + 1`, and
`src/components/plan-tab.tsx:169` shows the same. `deleteVersion` can delete the latest, so a
cycle labelled "Plan v3" then names different content.

Fix (owner decision): add `nextVersion(s: AppState, t: Template): number` to `src/lib/plans.ts`,
returning 1 + the largest of `t.versions[].v` and the `templateV` of every cycle whose
`templateId === t.id`. Use it in `savePlan` and in `plan-tab.tsx:169`.

Test in `src/lib/library-plans.test.ts`: plan v1-v3, a cycle with `templateV: 3`,
`deleteVersion(3)`, then a new version saves as 4.

## Phase 4: Settings

### P4-01 [low] The backup download revokes its blob URL right after `click()`
`src/components/settings-view.tsx:112-118` creates an object URL, clicks a detached anchor and
revokes the URL in the same task. Safari/WebKit can then save nothing or an empty file. This
path runs only in a plain browser (no `webxdc.sendToChat`).

Fix: keep the URL in a variable, append the anchor to `document.body`, click, remove it, and
revoke later: `setTimeout(() => URL.revokeObjectURL(url), 1000)`.

Test: none in node (it is DOM-only). MANUAL: in Safari, Settings → Backup saves a non-empty file.

### P4-02 [low] Cancelling the erase alert leaves the slide in its red error state
`settings-view.tsx:239` rejects with `EraseCancelled` when the user taps Cancel, and the kit's
`GlassSlideToConfirm` treats every rejection as a failure (red label, no shimmer) until the next
slide.

Fix in `settings-view.tsx` only: `const [eraseKey, setEraseKey] = useState(0)`, pass
`key={eraseKey}` to the erase slide, and in `onConfirmError` call `setEraseKey((k) => k + 1)`
when `error instanceof EraseCancelled` (keep the toast for every other error).

Test: move the "cancelled vs failed" decision into a pure function and test both cases.

### P4-03 [medium] Restore accepts any file with templates and cycles arrays, then saves it
`readBackup` (`src/lib/store.ts:89`) only checks that `templates` and `cycles` are arrays, then
runs `upgrade()` and the restore saves the result. A current-format backup that lacks
`exercises` is treated as the pre-library format: `migrateLibrary`
(`src/lib/migrations.ts:94`, `items: (d.exercises || []).map(…)`) empties every plan and cycle
day, and that is saved. Repro file:
`{"templates":[{"id":"t","name":"P","versions":[{"v":1,"days":[{"id":"d","name":"A","items":[{"ex":"x1","sets":3,"reps":5}]}]}]}],"cycles":[]}`.
A template without `versions` or a cycle without `days`/`sessions` is also saved as is, and the
screens that read them assume the arrays exist.

Fix:
1. Give `readBackup` a stricter shape check before `upgrade()` that throws an Error naming the
   first problem (the restore's catch shows it as "Restore failed"): `exercises`, when present,
   is an array, and when absent no day has `items`; every template has a non-empty `versions`
   array whose entries have `days`; every cycle has `days` and `sessions` arrays.
2. In `migrateLibrary`, keep a day's existing `items` when it has no `exercises`. Step 1 only
   guards restores; `loadState` keeps its loose check (step 3), so data already on a device can
   still reach `migrateLibrary` in that shape.
3. Leave `loadState`'s check as it is: it must never refuse data already on the device.

Test in `src/lib/store.test.ts`: the repro file is refused or keeps its items; a template
without versions and a cycle without sessions are refused; a valid backup and a real
pre-library backup still restore. Confirm the parity `upgrade` case still passes.

## Phase 5: cleanup

### P5-01 [low] Remove the stray `-v6` fallback
`loadState` in `src/lib/store.ts` falls back to `workout-tracker-v6` when `-v5` is empty. The
key was written only from 2026-10-31 to 11-05 and no device holds it.

Fix: drop the `STRAY_KEY` branch from `loadState` and its comment, update the `loadState` doc,
and remove the tests that cover the fallback. Keep `STRAY_KEY` in `APP_KEYS` only if Erase must
still clear old copies; otherwise remove the constant. Leave `prism/js/helpers.js` alone.

Test: `pnpm test store` passes, and `rg -n "STRAY_KEY|-v6" src` finds only what you chose to
keep.

## Phase 6: liquid-glass kit (owner verifies, then reports upstream)

No code changes. For each bug, an agent may draft an upstream issue (title, repro, suggested
fix from the notes below) in the PR or a scratch file; the owner verifies it and files it on
`bilalgursen/liquid-glass`. When a fixed kit is released, recopy the whole folder and record the
new commit in `AGENTS.md`.

- **P6-01** `engine.ts:880` `isVisibleColor` rejects only fully transparent colours, so
  `surfaceColorOf` returns a translucent ancestor (e.g. `bg-white/10`) and callers read it as
  opaque white on a dark page: wrong tint, tone and text colour. Suggested fix: composite
  translucent backgrounds over the next ancestor, or skip them, until an opaque colour. Until
  then keep translucent backgrounds off ancestors of clear glass.
- **P6-02** `engine.ts:3115-3131` on `webglcontextlost` drops the engine without removing its
  window/document listeners or disconnecting its MutationObservers; the next
  `getGlassEngine()` adds a second set. Suggested fix: one AbortController for the listeners,
  `abort()` and `disconnect()` in the handler.
- **P6-03** `glass-accordion.tsx:409-416` closing a pill mid-opening measures the heading at
  full host width, then snaps narrower when the tween ends. Suggested fix: measure the trigger's
  own width. Not used by the app.
- **P6-04** `glass-action-button.tsx:288` `work.then(change, fail)` leaves a throw in
  `turn.change` unhandled and the button shows success. Suggested fix: try/catch around
  `turn.change`, `work.then(change).catch(fail)`. Not used by the app.
- **P6-05** `glass-date-reel.tsx:447` an inverted min/max year range gives a negative count:
  the year column is blank and stuck. Suggested fix: extend the default bound or clamp count to
  at least 1. Not used by the app.
- **P6-06** `glass-date-reel.tsx:399` two reels landing in one frame compose from the last
  render's segments, so the second commit overwrites the first. Suggested fix: compose from
  `reelSegments(reels)`. Not used by the app.
- **P6-07** `glass-search.tsx:297` a rejected (non-abort) layer search keeps the previous
  query's results listed as matches. Suggested fix: delete that layer's results on a non-abort
  rejection. Not used by the app.

## Phase 7: docs

### P7-01 [low] `AGENTS.md` describes the build, packing, Vite base and seed wrongly
- Line 100 says `base: "./"` stays; `vite.config.ts:39` is `base: ""` with the
  `plain-relative-paths` plugin. Say that, and that the packer refuses `./`, `/` and `..`.
- Line 38: `pnpm build` also copies `index.html`, `script.js`, `style.css` to the root.
- Line 39: `pnpm xdc` (`build.sh`) zips the root files with `manifest.toml`, `icon.png`,
  `LICENSE` and `data/seed.js`, not `dist/`.
- Line 108 (the seed invariant) names a `seed-script` plugin: it is `classic-scripts`
  (`vite.config.ts:15`), injecting both `webxdc.js` and `data/seed.js`.
- Line 80: the seed is `data/seed.js`; `public/data` and `public/icon.png` are symlinks.
- The intro (lines 8-13) and the Layout row for `prism/`: say Prism is frozen (no fixes) until
  the migration's phase 6 deletes it (the phases in `AGENTS.md`, not the ones in this file).

## When every phase is done

The audit backlog in `.claude/backlog/2026-12-11-workout-tracker/` exists only for this work. It
is gitignored and never committed. Once phases 1-5 and 7 are merged and the phase 6 reports are
drafted, delete the folder with `trash .claude/backlog/2026-12-11-workout-tracker`, and remove
`.claude/backlog/` itself if it is then empty.
