# Workout Tracker

A webxdc mini app for planning workouts, logging every set and tracking progress, built with
React 19, Vite 8 and Tailwind CSS v4, wearing
[Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) components. It runs offline
inside the messenger and keeps its data on the device.

This app replaces release 1.0.0, a plain HTML/CSS/JS build kept only in the `v1.0.0` tag. Devices
and backups still hold data that build saved. Checks on devices, in Snaptic and Delta Chat, are
still open (`REFACTOR_NOTES.md`, phase 6).

## Style

- style: liquid-glass
- library: bilalgursen/liquid-glass@581f1af
- stamp: 2026-12-25.2

The `sync-app-style` skill's liquid-glass style (`styles/liquid-glass/` there): the kit in
`src/components/liquid-glass/`, the house adapter in `src/ui/`. To update, run that skill's
`style_status.py workout-tracker` and follow its `styles/README.md` §5.

Global standards live in `~/.claude/CLAUDE.md`; under another harness, adopt the shared tier in
`~/Workspace/ai-harness` with its `init-harness` skill. This file overrides only where needed.
The vault's rules are `../../CLAUDE.md`; mini app platform docs are `../_docs/platform/`.
Before writing UI with the kit, read the `liquid-glass` skill (its `SKILL.md`,
`references/layout.md` and `references/components.md`), or https://liquidglass.onemorethink.dev/llms-full.txt
where that skill is not installed.

## Stack

React 19, Vite 8 (Rolldown), Tailwind CSS v4 (`@tailwindcss/vite`), TypeScript 7, Vitest,
oxlint, oxfmt, pnpm 11 on Node 22. The kit takes behaviour from UI SDK
(`@ui-sdk/core`, `@ui-sdk/react`), pinned at `0.1.0-beta.13`, the version the kit was built on.

## Commands

```bash
pnpm install     # after cloning; then `prek install`
pnpm dev         # local dev server; `pnpm dev --host` to open it on a phone on the same Wi-Fi
pnpm check       # typecheck, lint, format:check, test: the pre-commit gate
pnpm build       # build into dist/, copy index.html, script.js, style.css to root (committed)
pnpm xdc         # build.sh: build, zip root files, manifest.toml, icon.png, LICENSE, data/seed.js
```

## Layout

| Path | What |
|---|---|
| `src/app.tsx` | Shell: top bar, page heading, every view (kept mounted), the `GlassTabBar` dock, toaster |
| `src/components/settings-view.tsx`, `level-list.tsx` | Settings: levels, backup, restore, erase |
| `src/components/info-sheets.tsx` | About and Help panes |
| `src/components/workout-tab.tsx`, `exercise-page.tsx`, `exercise-editor.tsx` | Workout: list, exercise page, editor |
| `src/components/plan-tab.tsx`, `plan-page.tsx`, `plan-editor.tsx` | Plan: list, plan page, editor |
| `src/components/log-tab.tsx`, `cycle-page.tsx`, `session-editor.tsx` | Log: list, cycle page, session editor with its stopwatch |
| `src/components/personal-tab.tsx` | Personal: body data, calculators, body data editor |
| `src/components/analytics-tab.tsx`, `line-chart.tsx`, `history-calendar.tsx` | Analytics: filters, SVG line charts with a readout line, the session calendar |
| `src/components/use-shortcuts.ts`, `use-tab-swipe.ts`, `use-sheet-swipe.ts` | Page keys (they press the `data-key` buttons of the tab on screen); phone tab swipe; swipe down to close a view |
| `src/components/workout-timer.tsx` | The one workout timer's provider and its pill in every bar |
| `src/components/nav.tsx` | Open a cycle or Analytics from another tab; which tab is on screen |
| `src/components/record-page.tsx` | A record's page over the tab (view or editor), its rows and panels |
| `src/components/tab-hero.tsx` | The top of a list tab: colour band with circles holding the page heading, a clear glass summary card and the tools row (search, Show and layout menu, +) |
| `src/components/pages.tsx` | Each page's title, tint and icon |
| `src/components/list-tools.tsx`, `choice-popover.tsx`, `pills.tsx`, `confirm-delete.ts` | Layout, pager, cards; a popover choice; pills; Delete or Archive |
| `src/components/ask-dialog.tsx` | `ask()`: the one alert every confirm goes through |
| `src/components/icons.tsx`, `colours.ts` | The app's own line icons (drawn with `Line` from `@/ui`); the ten value-list colours as classes |
| `src/components/liquid-glass/` | The kit, copied verbatim from bilalgursen/liquid-glass at the Style block's pin |
| `src/ui/` | The house adapter (`@/ui`), copied verbatim from the skill: Back, the `Back*` popups, `TitleBar`, theme, `webxdc()`, tempo, toast warm-up, shared icons, and every kit component app code uses |
| `src/lib/types.ts` | The stored data model |
| `src/lib/migrations.ts` | Upgrades chained in `upgrade()`, slot keys |
| `src/lib/store.ts` | Load (saved copy or seed), save, backup parse |
| `src/lib/model.ts` | Lookups, totals, archive / restore / Done as pure changes |
| `src/lib/formula.ts` | The formula input's parser (`8+2`, `1:30`), `expr` bookkeeping |
| `src/lib/levels.ts`, `personal.ts`, `analytics.ts`, `units.ts` | Levels, calculators, chart data, formatting |
| `src/lib/use-app-data.ts` | React state over localStorage, saving on every change |
| `src/lib/summary.ts`, `storage-use.ts`, `about.ts` | Page summaries, storage size and erase, About text |
| `src/lib/library.ts`, `plans.ts`, `history.ts`, `paging.ts` | Exercise and plan changes, an exercise's logged history, list pages |
| `src/lib/calendar.ts`, `shortcuts.ts`, `swipe.ts` | The calendar's month grid; which action a key asks for and the Help list; swipe thresholds |
| `src/lib/cycles.ts`, `timer.ts` | Cycles, the session draft and Save; the timer and the messenger's live timer |
| `data/seed.js` | Synthetic starting data (`window.WT_SEED`), a classic script (`public/data` and `public/icon.png` symlink to the root copies for the dev server) |
| `manifest.toml`, `icon.png` | The `.xdc`'s name and icon; `build.sh` puts them at its root |

## Domain invariants — do not violate

- **Never edit `src/components/liquid-glass/` or `src/ui/`.** Customise the glass only through
  props, `className` and `--glass-tint`, as the kit's skill requires. Both folders are copied
  whole from the skill when the Style block moves; an edit is lost on the next copy, so a
  change the app needs goes into the skill's adapter with a changelog entry.
- **App code imports glass only from `@/ui`**, never `@/components/liquid-glass*`; the
  `no-restricted-imports` rule refuses it outside `src/ui/`. The adapter is the one place a kit
  update is absorbed, so a direct import is code the next kit update breaks app by app.
  `src/components/tab-hero.tsx` keeps the app's own `TabHero` / `ListTools` (Archive shelf and
  layout in the menu), built from `@/ui` parts.
- **Check upstream `bilalgursen/liquid-glass` fixes on future kit updates** (tracked against
  `581f1af`, no local fork): (1) clear-glass light/dark tone (`engine.ts` `surfaceColorOf` /
  `glass-layer.tsx`) should follow theme mode (`dark` | `light`) rather than flipping on
  translucent ancestors — keep translucent backgrounds off ancestors of clear glass until fixed;
  (2) `engine.ts` `webglcontextlost` should tear down global listeners and `MutationObserver`s
  before resetting `engine = undefined`. Drop each item once verified fixed in the copied commit.
- **The kit is why three TypeScript flags are off** (`noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`): its source does not
  compile with them. Turn them back on only if the kit does. oxlint, oxfmt and prek skip the
  kit's folder for the same reason.
- **Every view stays mounted; switching tabs only hides the others.** Mounting a view builds
  its glass again (WebGL views, and a context of their own for the switch, checkbox and slider)
  while the tab lens is still travelling, which stutters on a phone.
- **A toast waits for the dialog it follows to close** (`AFTER_DIALOG_MS`), and the toast's
  page lean is warmed while idle (`useWarmToasts`). Two glass motions in the same frames, or a
  first toast that builds its WebGL context mid-motion, stutter on a phone.
- **`base: ""` and the `plain-relative-paths` plugin in `vite.config.ts` stay.** The messenger
  serves the `.xdc` from its own root, and the Snaptic packer refuses `./`, `/` and `..` in any
  `src` or `href` — only plain relative paths load and pack.
- **The app is offline.** webxdc blocks the network: no CDN, no web fonts, no remote images.
- **The stored JSON keeps its shape under `workout-tracker-v5`.** Data already on a device and
  every backup file must load, those saved by release 1.0.0 and before included, so its
  migrations and their fixtures (`test-fixtures.ts`) stay. A data model change is a migration in
  `upgrade()` marked by its own flag (`_setsV`, `_planDoseV`, …); never change `STORAGE_KEY` to reset: the 2026-10-31 bump to `-v6` hid all saved data.
  One exception: `referenceExercises`, which strips copied exercise fields from log entries, runs
  on every load with no flag. Snaptic syncs a flag apart from the cycles, so behind one, a cycle
  sent later by a device on an older build would keep its copies for good. Such a step must be
  idempotent and take every value, dates included, from the data: devices that migrate the same
  data with today's date write different records. It rebuilds a deleted record only for an unknown
  exercise whose entries copy a name: exercises sync apart from the cycles too, so an unknown id
  with no copied name has only not arrived, and a deleted record made for it could win the sync
  and delete a live exercise.
- **One top-level `defaultPlanId` names the default plan; a plan never carries a default mark.**
  Plans sync one by one, so with a mark on each, two devices could each mark one and leave two
  defaults. It is not in `settings`, which syncs as one value: a level edited on one device would
  undo a default picked on another. Read it only through `defaultTpl()`, which falls back to the
  first active plan: the id can name a plan archived or deleted on another device, and new cycles
  would then have no plan. A change that archives, restores, adds or deletes a plan goes through
  `keepDefault()`, or a restored plan would take the default back. `singleDefaultPlan` strips the
  old `isDefault` on every load with no flag, for the reason above.
- **A level in use is removed only by moving its exercises to another listed level**
  (`removeLevel`). An exercise left with the old id would show "level 7", its name gone.
- **A cycle takes its weights only from cycles of the same plan** (`lastDayLog` matches
  `templateId` and the day id). A duplicated plan keeps its day ids, so the day id alone would bring
  in the original plan's weights.
- **A log entry names its exercise by id only** (its slot, or `ex` for a repeat), never by copied
  fields. With copies, a rename left the old name in Analytics' picker with empty charts, and two
  exercises of one name shared their numbers.
- **An exercise is only ever soft-deleted** (`deleted`, with `archived`: a device still on release
  1.0.0 knows only that one, and would offer the exercise without it); only
  Erase everything and Restore a backup drop a record. Its logs take their name and unit from it,
  so without the record they lose both. List, pick, open and count exercises through `library()`,
  `libraryEx()`, `live()` and `dayItems()`; `state.exercises` and `exById()` still hold deleted
  ones, which must never be offered again. Save keeps logged entries the day no longer lists
  (`entriesToSave`), or editing a session would erase a deleted exercise's sets.
- **An archived exercise is in no plan's current version and no new cycle** (`archiveExercise`,
  `copyDays`, `planProblem`), never `archiveRecord` alone. Otherwise a new cycle logs an exercise
  that Analytics and the pickers hide. Started cycles keep it: taking it out would change a cycle
  midway.
- **"Counted by" is locked once an exercise has a logged set** (`hasLoggedSets`), in any cycle and
  in a skipped entry too. A set stores a bare number and takes its unit from the exercise, so a
  change turns 5 logged reps into 5 seconds; a duplicate is how to count it another way.
- **A plan is saved only when every row has an exercise from the library** (`planProblem`). An open
  draft, or a plan synced from an older copy, can still hold a deleted one.
- **Stored data that fails to parse is never overwritten.** `useAppData` shows the error and
  keeps changes in memory, so a newer or damaged copy survives until it is handled.
- **`data/seed.js` stays a classic script that sets `window.WT_SEED`.** Snaptic and a release
  swap it for real data without a rebuild (`../_docs/platform/snaptic-runtime.md`); the
  `classic-scripts` plugin in `vite.config.ts` injects both `webxdc.js` and `data/seed.js`. The
  seed here is synthetic; the author's real seed is `../_data/workout-tracker/seed.js`.
- **`change()` updaters stay pure and never throw.** React may run them later, twice in
  development, or not before the next line: validate before calling `change`, and make ids
  (`uid()`) outside it and pass them in. An id read back out of an updater is empty, and an
  error thrown inside one takes the whole app down.
- **An editor's draft changes through a function of its latest value** (`setScreen((cur) => …)`).
  A change built from the draft a component last rendered loses edits that land in the same
  frame: three set fields filled at once kept only the last.
- **The workout timer lives in `workout-tracker-timers`, never in the data.** It survives
  reloads and a locked phone and stays out of backups; Save copies its time into the session's
  `dur`. A timer whose cycle is gone, done or archived is cleared (`orphaned`).
- **A page in a hidden tab answers no Back or Esc** (`VisibleContext`). Every tab stays
  mounted, so a page left open in another tab would otherwise close first.
- **Every screen a user can leave registers with `useBackScreen`** (Settings, each dialog,
  record page, popover and menu). Snaptic's Back button replaces Close only while one is open
  and leaves the one opened last; a screen that skips it makes Back close the whole app
  mid-task. Popovers and menus come from `@/ui`'s `Back*` wrappers, never straight from the kit.
  `GlassSelect` has no `open` prop, so its list is the one exception.
- **Under Snaptic's minimal bar the app draws no Back and no band** (`useGlassBar()`).
  Snaptic's own Back leaves Settings and record pages; the title, the timer, Settings and a
  page's actions sit in the bar's row through `TitleBar`, 64 px clear of each end, over a
  soft fade the app draws. The bar is asked for `edge: "none"`: Snaptic's own `soft` edge
  would fade the app's buttons in that row too.
- **Theme is a per-device choice outside the data** (`THEME_KEY`, `workout-tracker-theme`, release
  1.0.0's key, so a choice made there carries over). `src/index.html` applies it before first
  paint; `dark:` follows `data-theme` through the `@custom-variant` in `styles.css`.
- **Lists open at the quick tempo** (`startGlass()` in `main.tsx`). The default
  stretch takes about half a second and drags on a long list such as Analytics' exercises.
- **Erasing everything takes the slide and then an alert.** The slide's `onConfirm` asks
  with `ask()` and throws on Cancel, so the thumb springs back and nothing is erased.
- **The app sits in `GlassSurfaceProvider surface="liquid"`** (`main.tsx`). Without it the kit's
  default, `hybrid`, changes the glass of every button, field and card. The dock's
  own tint and blur are set in `@/ui`'s `GlassTabBar`.
- **The dock's `value` is null while Settings is open.** With the last tab still chosen, a tap on
  it reports no change, so it would not leave Settings.
- **Clear glass needs something to bend.** Over a flat panel use `material="tinted"` with a
  `bg-*` class. `GlassCard` is a small card over colour, never a layout box.

## Conventions

- Files are kebab-case. Imports use the `@/` alias, never `../`.
- A page key presses the same button a mouse would: that button carries `data-key` (`new`,
  `edit`, `search`, `prev`, `next`, `delete-row`), so its confirm stays in one place. A record
  page's keys go through `RecordPage`'s `keys` prop, because its actions sit in a closed menu.
- The kit's layout rules hold: rows of 40 or 48 px set by `size`, 8 px or more between glass
  buttons, icons (with `aria-label`) for actions and words for choices, one
  `GlassActionButton` per screen, `GlassSlideToConfirm` and `GlassActionButton` handed the
  promise of the real work, dialog copy written the way Apple writes an alert (Cancel first,
  verbs on the buttons, `alert` for a question that must be answered).
- No `window.confirm` / `alert` / `prompt`: they show nothing in Delta Chat on iOS. Ask with
  `GlassDialog alert` and `createConfirm()`.
- Dependencies are pinned exactly; `.npmrc` holds a 24-hour minimum release age and blocks
  install scripts.
- The app's research (`README.local.md`, `notes.md`, `sources.md`) is gitignored; real data
  lives in `../_data/<app>/`, never in this public repo.
- Never `rm -rf`; use `trash`. Never `git push --force`.
- oxlint allows the stored migration flags (`_lvlV` …) past `no-underscore-dangle`, and
  `unicorn/no-array-sort` and `no-array-reverse` are off: `toSorted()` and `toReversed()` need
  Safari 16, and the build targets ES2022.
