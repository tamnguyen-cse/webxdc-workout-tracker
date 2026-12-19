import { useEffect } from "react";

import { keyboardReset, lockedAt } from "@/lib/page-lock";

const FIELD = "input, select, textarea, [contenteditable]";

const typing = () => !!document.activeElement?.matches(FIELD);

/* Checked again once the keyboard has finished sliding away: iOS can report the old view
   until its animation ends. */
const SETTLED_MS = 400;

/**
 * Puts the window back after the on-screen keyboard closes (`keyboardReset` says why and
 * where). Remembers where the window stood when a field first took focus, and resets when the
 * visual viewport or window resizes and just after a field loses focus, unless focus moved on
 * to another field: iOS must keep that one in view.
 */
export function useKeyboardReset(): void {
  useEffect(() => {
    const root = document.documentElement;
    let before: number | null = null;
    const reset = () => {
      if (typing()) return;
      const view = {
        x: scrollX,
        y: scrollY,
        max: root.scrollHeight - innerHeight,
        offsetTop: visualViewport?.offsetTop ?? 0,
      };
      const to = keyboardReset(view, lockedAt(root), before);
      if (!to) return;
      if (to.nudge) scrollTo(0, to.y > 0 ? to.y - 1 : to.y + 1);
      scrollTo(0, to.y);
    };
    const onFocusIn = (e: FocusEvent) => {
      const from = e.relatedTarget instanceof Element && e.relatedTarget.matches(FIELD);
      if (!from && e.target instanceof Element && e.target.matches(FIELD)) before = scrollY;
    };
    const onFocusOut = () => {
      setTimeout(reset, 50);
      setTimeout(() => {
        reset();
        if (!typing()) before = null;
      }, SETTLED_MS);
    };
    visualViewport?.addEventListener("resize", reset);
    addEventListener("resize", reset);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      visualViewport?.removeEventListener("resize", reset);
      removeEventListener("resize", reset);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);
}
