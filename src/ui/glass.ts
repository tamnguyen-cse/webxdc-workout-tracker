/**
 * The glass's tempo and the toasts' timing: what keeps the motion smooth on a phone.
 */
import { useEffect } from "react";

import { setGlassTempo } from "@/components/liquid-glass";
import { warmLean } from "@/components/liquid-glass/glass-gather";

/**
 * Sets the house tempo once, before the app renders: every list that opens (select, menu,
 * popover) is in place by 250 ms instead of about 530. The default stretch drags on a long
 * list.
 */
export function startGlass(): void {
  setGlassTempo("quick");
}

/**
 * How long a toast waits after the dialog it follows: the dialog's pane takes 150 ms to go,
 * and a toast that arrives meanwhile draws the page in while the pane is still on it, so the
 * two motions share frames and stutter.
 */
export const AFTER_DIALOG_MS = 200;

/**
 * Builds the toast's page lean (its WebGL context, program and first picture of the page)
 * while the app is idle. Otherwise the first toast builds it mid-motion. Toasts stand at the
 * top right. Safari has no requestIdleCallback. Call it once, in the app's shell.
 */
export function useWarmToasts(): void {
  useEffect(() => {
    const warm = () => warmLean({ x: innerWidth - 120, y: 48 });
    if ("requestIdleCallback" in window) {
      const id = requestIdleCallback(warm, { timeout: 2000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 800);
    return () => clearTimeout(id);
  }, []);
}

/**
 * The glass of every dialog and alert pane: `<GlassDialogContent {...PANE_GLASS}>`. The kit's
 * defaults (tint 0.6, a 10 px frost, the page dimmed 30 %) left the cards behind an alert
 * readable through its text.
 */
export const PANE_GLASS = { tint: 0.85, blur: 20, dim: 0.45 } as const;

/**
 * Tinted glass in the page's own colours, with `material="tinted"`. Clear glass pictures what
 * lies around it: over a coloured band it took the band's tone (dark on blue, light on
 * orange), in a page's bar it bent the app's top bar and mirrored page text in its rim. A
 * tinted control without a background of its own shows the kit's white in dark theme too.
 */
export const TINTED = "bg-white text-neutral-900 dark:bg-neutral-800 dark:text-white";

/**
 * The same colours for a popup's trigger (menu, ⋯ menu, popover), which takes no `material`:
 * give it `data-glass-fill=""` and this class, and its glass and the list it opens take the
 * trigger's background. The `!` beats the kit's own background.
 */
export const TINTED_FILL = "!bg-white text-neutral-900 dark:!bg-neutral-800 dark:text-white";

/**
 * The selected pill of a `GlassTabs` (`highlightClassName`), opaque: the moving lens takes the
 * pill's colour without its alpha, so a 12 % white pill travelled as solid white. These are
 * what 7 % black on white and 12 % white on neutral-900 look like.
 */
export const TAB_HIGHLIGHT = "bg-[#ededed] dark:bg-[#333333]";
