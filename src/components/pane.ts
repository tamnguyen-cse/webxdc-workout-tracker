/**
 * Where a tall pane sits: `<GlassDialogContent {...PANE_GLASS} className={PANE_PLACE}>`.
 *
 * The kit centres a dialog in the whole viewport with 1rem to spare, so a tall pane reaches the
 * top of the screen. Under Snaptic's minimal bar `env(safe-area-inset-top)` includes the bar, and
 * its Back and `⋯` buttons covered the pane's title and first lines. These classes keep the pane
 * between the top inset and the bottom one, 12 px clear of each; the kit's `m-auto` still centres
 * a short pane in that space. Outside Snaptic the top inset is the status bar or 0, so a pane sits
 * as before. The kit appends `className` last, so `!` wins over its own `inset-0` and `max-h-*`.
 */
export const PANE_PLACE =
  "top-[calc(env(safe-area-inset-top)+12px)]! bottom-[max(12px,env(safe-area-inset-bottom))]! " +
  "max-h-[calc(100dvh_-_env(safe-area-inset-top)_-_12px_-_max(12px,env(safe-area-inset-bottom)))]!";
