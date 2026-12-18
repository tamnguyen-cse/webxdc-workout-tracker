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
