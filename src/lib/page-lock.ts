/** The part of `<html>` this lock writes, so it runs without a DOM in tests. */
export type Lockable = { style: { overflow: string } };

const holders = new WeakMap<Lockable, { count: number; before: string; y: number }>();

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
  };
}

/** The window scroll the page was locked at, or null while it is not locked. */
export const lockedAt = (root: Lockable): number | null => holders.get(root)?.y ?? null;

/** What the window shows now, and how far it can scroll. */
export type View = { x: number; y: number; max: number; offsetTop: number };

/**
 * Where to put the window back once the keyboard is gone, or null when it is already right.
 * iOS scrolls the whole web view to keep a field above the keyboard and does not always scroll
 * it back, which left the fixed dock floating mid-screen and the page under the status bar.
 * Under a locked page the window goes back to where it was locked; otherwise it is clamped to
 * its scroll range. A view still shifted by the keyboard (`offsetTop`) is always re-placed.
 */
export function keyboardReset(view: View, locked: number | null): number | null {
  const y = locked ?? Math.max(0, Math.min(view.y, view.max));
  return view.y !== y || view.x !== 0 || view.offsetTop > 0 ? y : null;
}
