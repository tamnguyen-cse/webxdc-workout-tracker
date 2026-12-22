/** The part of `<html>` this lock writes, so it runs without a DOM in tests. */
export type Lockable = { style: { overflow: string } };

const holders = new WeakMap<Lockable, { count: number; before: string; y: number }>();
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};

/** Calls `listener` whenever a page locks or the last lock goes; returns the unsubscribe. */
export function onPageLock(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Stops the page behind a record page from scrolling: a wheel or drag over the page's bar, or
 * over a page too short to scroll, otherwise moved the hidden list under it. The first lock
 * hides the root's overflow and remembers `y`, the window scroll it was taken at; the last
 * release puts back what was there, so two pages open in one switch never unlock each other.
 * `overflow: hidden` keeps the scroll position, so the tab returns where it was left. Returns a
 * release that is safe to call twice.
 */
export function lockPage(root: Lockable, y: number): () => void {
  const held = holders.get(root);
  if (held) held.count += 1;
  else {
    holders.set(root, { count: 1, before: root.style.overflow, y });
    root.style.overflow = "hidden";
    changed();
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const now = holders.get(root);
    if (!now) return;
    now.count -= 1;
    if (now.count > 0) return;
    holders.delete(root);
    root.style.overflow = now.before;
    changed();
  };
}

/** The window scroll the page was locked at, or null while it is not locked. */
export const lockedAt = (root: Lockable): number | null => holders.get(root)?.y ?? null;

/** What the window shows now, and how far it can scroll. */
export type View = { x: number; y: number; max: number; offsetTop: number };

/** Where to scroll the window, and whether to move it a pixel away first. */
export type Reset = { y: number; nudge: boolean };

/**
 * Where to put the window back once the keyboard is gone, or null when it is already right.
 * iOS scrolls the whole web view to keep a field above the keyboard and does not always scroll
 * it back: the visible area stayed below the page's layout box, so the fixed dock floated
 * mid-screen over blank space and the page slid under the status bar. Under a locked page the
 * window goes back to where it was locked, else to where it stood before the keyboard opened
 * (`before`), else it stays; always within its scroll range. WebKit ignores a scroll to where
 * the window already is, which leaves a shifted view shifted, so then it is `nudge`d first.
 */
export function keyboardReset(
  view: View,
  locked: number | null,
  before: number | null,
): Reset | null {
  const max = Math.max(0, view.max);
  const y = Math.max(0, Math.min(locked ?? before ?? view.y, max));
  const shifted = view.offsetTop !== 0 || view.x !== 0;
  if (view.y !== y) return { y, nudge: false };
  return shifted ? { y, nudge: true } : null;
}
