/** The part of `<html>` this lock writes, so it runs without a DOM in tests. */
export type Lockable = { style: { overflow: string } };

const holders = new WeakMap<Lockable, { count: number; before: string }>();

/**
 * Stops the page behind a record page from scrolling: a wheel or drag over the page's bar, or
 * over a page too short to scroll, otherwise moved the hidden list under it. The first lock
 * hides the root's overflow and the last release puts back what was there, so two pages open
 * in one switch never unlock each other. `overflow: hidden` keeps the scroll position, so the
 * tab returns where it was left. Returns a release that is safe to call twice.
 */
export function lockPage(root: Lockable): () => void {
  const held = holders.get(root);
  if (held) held.count += 1;
  else {
    holders.set(root, { count: 1, before: root.style.overflow });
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
