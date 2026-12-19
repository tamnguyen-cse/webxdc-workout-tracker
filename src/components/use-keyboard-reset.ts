import { useEffect } from "react";

import { keyboardReset, lockedAt } from "@/lib/page-lock";

const typing = () =>
  !!document.activeElement?.matches("input, select, textarea, [contenteditable]");

/**
 * Puts the window back after the on-screen keyboard closes (`keyboardReset` says why and
 * where). Runs when the visual viewport resizes and just after a field loses focus, unless
 * focus moved on to another field: iOS must keep that one in view.
 */
export function useKeyboardReset(): void {
  useEffect(() => {
    const root = document.documentElement;
    const reset = () => {
      if (typing()) return;
      const view = {
        x: scrollX,
        y: scrollY,
        max: root.scrollHeight - innerHeight,
        offsetTop: visualViewport?.offsetTop ?? 0,
      };
      const y = keyboardReset(view, lockedAt(root));
      if (y !== null) scrollTo(0, y);
    };
    const later = () => setTimeout(reset, 50);
    visualViewport?.addEventListener("resize", reset);
    document.addEventListener("focusout", later);
    return () => {
      visualViewport?.removeEventListener("resize", reset);
      document.removeEventListener("focusout", later);
    };
  }, []);
}
