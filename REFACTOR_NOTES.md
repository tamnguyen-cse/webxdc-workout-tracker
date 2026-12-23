# Refactor notes: Prism → liquid glass

Handoff notes for the rewrite of workout-tracker from the Prism build (plain HTML/CSS/JS) to
React + Vite + Tailwind with the Liquid Glass UI kit. Written 2026-12-10, at the end of phase 4; updated at the end of phase 5.
Read this, then `AGENTS.md` (the contract: invariants, layout, conventions), then start work.

## Where things stand

- Repo: `~/Workspace/mine/vault/mini-apps/workout-tracker` (its own public git repo).
- Branch: `feat/liquid-glass`, cut from `main`. Never push to `main` directly.
- Commits so far:
  - `a3b910c refactor: move the Prism app into prism/`
  - `0a494c0 feat: start the liquid-glass app with the data layer in TypeScript` (phase 1)
  - `6ba1a9f feat: add the liquid-glass shell and Settings page` (phase 2)
  - `d5c36b0 feat: port the Workout and Plan tabs to liquid glass` (phase 3)
- Phase 4 was committed as `cfcb874 feat: port the Log tab, cycles and workout timer`.
- **Phase 5 is done but not committed** (Personal, Analytics, View in Analytics, shortcuts,
  swipes; see `notes.md` 2026-12-10 phase 5 for what changed and what was checked). Proposed
  subject: `feat: port Personal and Analytics, shortcuts and swipes`.
- Phase 4 at the time: Uncommitted: new `src/lib/cycles.ts`, `timer.ts`,
  `cycles-timer.test.ts`, `src/components/log-tab.tsx`, `cycle-page.tsx`,
  `session-editor.tsx`, `workout-timer.tsx`, `nav.tsx`, plus edits to `app.tsx`, `AGENTS.md`,
  `exercise-editor.tsx`, `exercise-page.tsx`, `icons.tsx`, `plan-editor.tsx`, `plan-tab.tsx`,
  `record-page.tsx`, `workout-tab.tsx`, `prism-parity.test.ts`. `pnpm check` passed on it
  (155 tests) and parity on real data passed (68).
- Working agreement with the user: finish a phase, report in plain language (what changed,
  any logic change, what was and was not verified), then ask "commit phase N and start phase
  N+1?". Commit only after a yes. Commit subject in imperative mood, ≤72 chars, ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Proposed phase 4 commit subject: `feat: port the Log tab, cycles and workout timer`.

## The six phases

1. **Data layer** (done): types, migrations, store, model, formula, levels, units, personal,
   analytics calculations in TypeScript, tested against the Prism JS.
2. **Shell and Settings** (done): top bar, page heading, glass tab dock, Snaptic title bar and
   Back, Settings (levels, backup, restore, erase), About and Help sheets, `ask()` dialog.
3. **Workout and Plan tabs** (done): lists with Active / Archive shelf, layout picker, pager,
   record pages (view and editor) for exercises and plans.
4. **Log tab, cycles, timer** (done, uncommitted): cycle list, cycle page, session editor with
   formula set fields, the one workout timer with its pill in every bar.
5. **Personal and Analytics, shortcuts, swipes** (done, uncommitted). "Phase 5" below is the
   brief it was built from.
6. **Verify on devices, then remove Prism**: test in Snaptic (iOS) and Delta Chat, then delete
   `prism/` and `src/lib/prism-parity.test.ts`, update docs. See "Phase 6" below.

## Logic changes so far (already told to the user)

- Phase 3: the user was told about each as it landed (see `README.local.md` Decisions table).
- Phase 4:
  - Deleting a logged session from the editor asks first (Prism deleted at once).
  - Cycle-day exercises reorder with ↑ / ↓ buttons, saved at once (Prism used drag).
  - An editor open in another tab stays open with its edits when the timer jump switches
    tabs (Prism asked to discard).
  - The timer pill sits in the top bar and every record page bar.
  - An exercise page's history row opens its cycle in the Log tab.
  - Bug fixed: editors now change drafts through functional updaters; filling three set
    fields at once used to keep only the last.

Any further behaviour change must be flagged to the user in the phase report.

## Conventions and patterns settled on

Everything in `AGENTS.md` "Domain invariants" and "Conventions" applies. The ones that came out
of this rewrite and are easiest to break:

- **Port from `prism/js/`, never from memory.** Read the Prism function, port it to a pure
  function in `src/lib/`, add it to `prism-parity.test.ts` when it computes something from data.
- **`src/components/liquid-glass/` is never edited.** Style only through props, `className`,
  `--glass-tint`. Glass goes on controls; panels stay plain (`material="tinted"` + a `bg-*`
  class over flat colour). Rows are 40 or 48 px (`size`). 8 px or more between glass buttons.
  Dialogs: Cancel first, verbs on buttons, at most 3 answers.
- **Data flow:** `useAppData()` gives `data`, `change(updater)` and `replace(state)`. Updaters
  are pure and never throw: validate before `change`, create ids with `uid()` outside and pass
  them in. Stored data that fails to parse is never overwritten.
- **Editors keep a local draft** and update it with `setScreen((cur) => …)`; the function
  param that alters state is named `alter` (oxlint `no-shadow` flags `change`). Child editors
  take an `update(fn)` / `onDraft(fn)` functional updater, never a ready value.
- **Screens:** a tab's list, view and editor are one `screen` state in the tab component.
  A view or editor is a `RecordPage` (`record-page.tsx`), a full-screen overlay marked
  `data-record-page`: Esc closes it unless a real dialog is open, ⌘/Ctrl+Enter calls `onSave`,
  its header carries `TimerPill`. Helpers there: `Prop`, `BlockHeading`, `Panel`.
- **Back:** every leavable screen calls `useBackScreen` (`src/lib/back.ts`) so Snaptic's Back
  button closes it. Hidden tabs answer no Back/Esc: read `VisibleContext` (`nav.tsx`).
- **Every tab stays mounted**; switching only toggles `hidden`. New tabs go in the `TABS` map
  in `app.tsx` and render inside `VisibleContext.Provider`.
- **Cross-tab navigation** goes through `NavContext` (`useNav()`): `openCycle(request)` and
  `jumpToTimer()`. The Log tab reacts to `cycleRequest` in an effect (lint-disabled for
  exhaustive deps, with the reason in the comment).
- **Questions to the user** go through `ask()` / `choose()` in `ask-dialog.tsx`. Never
  `window.confirm/alert/prompt`. Deleting vs archiving goes through `confirm-delete.ts`.
- **Toasts** after a dialog wait `AFTER_DIALOG_MS` (`afterDialog`).
- **Lists** use `list-tools.tsx`: `ShelfTabs`, `useView`/`ViewSelect`, `CardGrid` (measures
  columns), `Pager` (offset `p * PAGE_ROWS * cols`), `RowCard`, `focusRow`.
- **No `setState` inside effects** (React Compiler lint): derive values during render, and use
  effects only for outside-world side effects (storage, the live timer).
- **Inputs** are at least 16 px (the rule sits in `@layer base` in `src/styles.css`; outside a
  layer it overrides Tailwind sizes). Formula fields (`SetField`) are uncontrolled with a
  keyed version so a typed value is not overwritten mid-typing.
- **Imports** use `@/…`, never `../`. Files kebab-case. No `toSorted()`/`toReversed()` (Safari
  16; target is ES2022); oxlint's `no-array-sort`/`no-array-reverse` are off for that reason.
- **Timer storage** is `workout-tracker-timers` (`TIMERS_KEY`), never inside the data or
  backups. `loadTimer` also reads Prism's older per-day format. Save copies the time into the
  session's `dur`; a paused timer is cleared after Save, a running one keeps going.

## Gotchas hit and their fixes

- Vite warns it cannot bundle `data/seed.js` (classic script): the `seed-script` plugin in
  `vite.config.ts` injects the tag instead of writing it in `index.html`.
- An id read back out of a deferred `change` updater was empty: make ids outside.
- `RecordPage` matched its own `role=dialog`, so Esc never closed it: added `data-record-page`
  and excluded it from the "is a dialog open" check.
- `RecordPage` refocused on every render: focus effect runs once.
- Assigning a ref during render fails lint: move it into an effect.
- The dock overflowed by 3 px at 375 px wide: `GlassTabs` size `sm` below 390 px, `md`, then
  `lg` with icons from 640 px.
- Ten colour swatches per level wrapped to 3 lines: replaced with a colour popover.
- Parity test: Prism `setState` must run in `beforeEach`, not at collect time.
- BSD `sed` has no `\b`: use `perl -pi -e` for word-boundary edits.
- The PreToolUse hook wants lint bounded: run `timeout 300 pnpm lint`.

## Base code map

- `src/main.tsx`, `src/app.tsx`: entry; `App` wraps `WorkoutTimerProvider` around `Shell`
  (top bar with brand, `TimerPill`, gear; page heading with summary; sections; `GlassTabs`
  dock; `InfoSheets`, `AskDialog`, `GlassToaster`). Personal and Analytics currently render
  `<PendingView />`.
- `src/lib/` data and logic (pure, tested):
  - `types.ts` stored shape; `migrations.ts` `upgrade()` with flags `_lvlV`, `_repsV`,
    `_setsV`, `_planDoseV`, `_settingsV`; `store.ts` (`STORAGE_KEY` = `workout-tracker-v5`,
    `STRAY_KEY`, `TIMERS_KEY`, `APP_KEYS`, `loadState`, `parseStored`, `readBackup`);
    `use-app-data.ts`.
  - `model.ts` lookups, totals, archive/restore/Done; `formula.ts`; `units.ts`; `levels.ts`.
  - `library.ts` exercises; `plans.ts` plans (`itemKeys`); `history.ts` exercise history
    (`exHistory`, `bestKpi`, `historySummary`, `cycleGroups`, `entryText`); `paging.ts`.
  - `cycles.ts` cycles, session drafts (`openCycleDraft`, `typeSet`, `saveCycle`, …);
    `timer.ts` timer and the messenger's live timer (`startTimer`/`updateTimer`/`endTimer`/
    `getTimer`).
  - `personal.ts` (body data calculators: `PD_FIELDS`, `ACTIVITY`, `personalResults`, BMI,
    `loggedPerWeek`) and `analytics.ts` (`STAT_RANGES`, `rangeStart`, `flatSessions`,
    `exerciseNames`, `exSessionStats`, `timeByDay`, `avgTimeByCycle`, `niceTicks`,
    `fmtCompact`) are ported and tested but have **no UI yet**.
  - `back.ts`, `webxdc.ts`, `summary.ts`, `storage-use.ts`, `about.ts`.
  - Tests: `prism-parity.test.ts`, `store.test.ts`, `migrations.test.ts`, `model.test.ts`,
    `units-formula.test.ts`, `settings.test.ts`, `library-plans.test.ts`,
    `cycles-timer.test.ts`; fixtures in `test-fixtures.ts`.
- `src/components/`: one file per screen (see the Layout table in `AGENTS.md`).
- `public/data/seed.js`: synthetic seed (`window.WT_SEED`).
- `prism/`: the released Prism app. `prism/icon.png` symlinks `../icon.png`;
  `prism/build.sh` copies `../manifest.toml` and `../LICENSE` in and trashes them on exit.

## Phase 5: what is left

Port from these Prism files: `personal-tab.js`, `analytics.js`, `history-calendar.js`,
`shortcuts.js`, `tab-swipe.js`, `view-swipe.js`, and the "View in Analytics ↗" button in
`view-dialog.js` (around lines 316 and 576).

1. **Personal tab** (`personal-tab.js`): body data card (height, weight, age, training
   frequency), calculator rows (BMI with category colour, BMR/TDEE via `ACTIVITY`, logged
   sessions per week), and an editor for body data (Prism's `pd-*` modal) as a `RecordPage`
   with ⌘Enter save. Logic already in `src/lib/personal.ts`.
2. **Analytics tab** (`analytics.js`):
   - Filters: range select (`STAT_RANGES`) and exercise select (`exerciseNames`).
   - Charts: per-exercise strength charts (`exSessionStats`, body-weight and timed variants,
     formula descriptions from `strengthFormulaDesc`), time by day (`timeByDay`), average time
     by cycle (`avgTimeByCycle`). Prism draws SVG line charts with `niceTicks`, scale helpers
     and a tap/hover readout line per card. Build SVG by hand (no chart dependency); read the
     `dataviz` skill before drawing.
   - Session history calendar (`history-calendar.js`): month grid, ISO weeks starting Monday,
     🔥 on workout days, ← / → change month, picking a day lists its sessions; a row opens
     that cycle via `useNav().openCycle`.
   - Keep the selected range and exercise in component state.
3. **"View in Analytics ↗"** on the exercise page (`exercise-page.tsx`): switches to the
   Analytics tab with that exercise selected. Needs a new `NavContext` action (for example
   `openAnalytics(name)`) and tab switching from `app.tsx`.
4. **Keyboard shortcuts** (`shortcuts.js`): 1–5 switch tabs (Log, Plan, Workout, Personal,
   Analytics), `,` Settings, `C` continue the timer's session, `E` edit body data on Personal,
   `N` new record on the current tab, `/` search on Workout, ↑↓/J K rows, ← → pages or months,
   Enter/E open row, Delete/⌫ delete row (asks), `?` shortcut list. In a view: E/Enter edit,
   D duplicate, A restore, M mark done/reopen, ⌘⌫ delete (asks). Single-letter keys ignored
   while typing. Prism clicks the same button a mouse would; keep that idea so confirms stay
   in one place. Some keys already exist (Esc, ⌘Enter in `RecordPage`); do not double-bind.
   Add the list to the Help sheet (`info-sheets.tsx`).
5. **Swipes** (phone only, off with Reduced Motion):
   - Tab swipe (`tab-swipe.js`): sideways drag switches to the neighbouring tab. Ignored while
     a dialog/record page is open, on fields and the dock, inside sideways scrollers, and
     20 px from screen edges (iOS back gesture). Check that the kit's `GlassTabs` lens follows.
   - View swipe (`view-swipe.js`): swipe down on a read-only view closes it (not editors, not
     while an alert is open). Decide whether it applies to `RecordPage` views; tell the user if
     it is dropped or changed.
6. Add `src/lib` tests for any new pure logic, extend parity where Prism computes the same
   thing, update `AGENTS.md` (phase marker, Layout rows), `README.local.md` Decisions and
   `notes.md` (dated entry), then verify in the browser pane at 393×852, light and dark.

## Phase 6: what is left

Step 3 was done on 2026-12-23, before the device checks (owner's decision). Steps 1 and 2 are
still open: nothing has been checked on a device in Snaptic or Delta Chat.

1. Build the `.xdc` (`pnpm xdc`) and test on devices: Snaptic on iOS (glass title bar, Back
   button, live timer on the lock screen), Delta Chat (iOS and desktop), typing on a phone
   number pad, swipes by finger, paging with the real data set.
2. Fix what turns up; report each logic difference to the user.
3. (Done 2026-12-23) Delete `prism/` (with `git rm`, never `rm -rf`) and `src/lib/prism-parity.test.ts`, drop the
   `prism/` ignores in `.oxlintrc.json` and `.oxfmtrc.json`, drop the parity invariant and the
   phase paragraph in `AGENTS.md`, the `prism/build.sh` line in Commands, and update
   `README.md`.
4. Release through the `xdc-publish` skill only when the user asks.

## Commands

Run from the repo root.

```bash
pnpm install                 # first time; then `prek install`
pnpm dev                     # dev server
pnpm check                   # typecheck && lint && format:check && test (pre-commit gate)
pnpm format                  # fix formatting
timeout 300 pnpm lint        # lint alone (the hook wants a bound)
pnpm test cycles-timer       # one test file by name
pnpm build                   # dist/
pnpm xdc                     # build, then pack workout-tracker.xdc (build.sh)
WT_PARITY_DATA=../_data/workout-tracker/seed.js pnpm test prism-parity   # parity on real data
prism/build.sh               # the released Prism .xdc
```

Browser check used in phases 2–4: `pnpm build`, serve `dist/` with
`python3 -m http.server 8766 --bind 127.0.0.1 --directory dist`, open
`http://127.0.0.1:8766` in the browser pane at 393×852. Afterwards clear localStorage, reset
the viewport to desktop, stop the server, trash any `.xdc`.

## Privacy

- Public repo: synthetic data only. Real data is `../_data/workout-tracker/seed.js`; read it
  for parity, never copy it here or commit it.
- `README.local.md`, `notes.md`, `sources.md` are gitignored research files; keep updating
  them but never force-add them.
