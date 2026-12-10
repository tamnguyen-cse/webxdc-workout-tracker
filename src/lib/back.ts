/**
 * The messenger's Back button. Snaptic on iOS floats Close over the app; while there is a
 * screen to leave (Settings, a dialog), Back stands in for Close and its `webxdc-back` event
 * leaves the screen opened last, as Esc would. A tap meant for the app then never closes the
 * whole app. Other messengers answer `applied: false` and keep Close.
 */
import { useEffect, useRef } from "react";

import { webxdc } from "@/lib/webxdc";

const screens: (() => void)[] = [];
let shown = false;

function syncButton(): void {
  const want = screens.length > 0;
  if (want === shown) return;
  shown = want;
  const x = webxdc();
  if (!x?.setBackButton) return;
  x.setBackButton(want).catch((error: unknown) => {
    console.error(`setBackButton(${want}) failed:`, error);
  });
}

/** Leaves the screen opened last. Returns false when there is none. */
export function goBack(): boolean {
  const leave = screens[screens.length - 1];
  if (!leave) return false;
  leave();
  return true;
}

if (typeof window !== "undefined") window.addEventListener("webxdc-back", () => void goBack());

/** While `open`, Back leaves this screen by calling `leave`. */
export function useBackScreen(open: boolean, leave: () => void): void {
  const latest = useRef(leave);
  useEffect(() => {
    latest.current = leave;
  }, [leave]);
  useEffect(() => {
    if (!open) return;
    const entry = () => latest.current();
    screens.push(entry);
    syncButton();
    return () => {
      const at = screens.lastIndexOf(entry);
      if (at >= 0) screens.splice(at, 1);
      syncButton();
    };
  }, [open]);
}

/**
 * Asks Snaptic's minimal bar to hide its title and draw nothing behind it, so the app's own
 * title and Settings share its row. Resolves whether the bar changed (`html.glass-bar` then
 * lays the header out in that row).
 */
export async function requestGlassTitleBar(): Promise<boolean> {
  const x = webxdc();
  if (!x?.setTitleBar) return false;
  try {
    const { applied } = await x.setTitleBar({ title: "hidden", edge: "none" });
    return applied === true;
  } catch (error) {
    console.error("setTitleBar({ title: 'hidden', edge: 'none' }) failed:", error);
    return false;
  }
}
