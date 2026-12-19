import { describe, expect, it } from "vitest";

import { keyboardReset, lockPage, lockedAt, type Lockable } from "@/lib/page-lock";

const root = (overflow = ""): Lockable => ({ style: { overflow } });

describe("lockPage", () => {
  it("hides the overflow while held and restores it on release", () => {
    const html = root();
    const release = lockPage(html, 0);
    expect(html.style.overflow).toBe("hidden");
    release();
    expect(html.style.overflow).toBe("");
  });

  it("puts back an overflow that was set before the lock", () => {
    const html = root("auto");
    lockPage(html, 0)();
    expect(html.style.overflow).toBe("auto");
  });

  it("stays locked until the last of two holders releases", () => {
    const html = root();
    const first = lockPage(html, 0);
    const second = lockPage(html, 0);
    first();
    expect(html.style.overflow).toBe("hidden");
    second();
    expect(html.style.overflow).toBe("");
  });

  it("ignores a second call to the same release", () => {
    const html = root();
    const first = lockPage(html, 0);
    const second = lockPage(html, 0);
    first();
    first();
    expect(html.style.overflow).toBe("hidden");
    second();
    expect(html.style.overflow).toBe("");
  });
});

describe("lockedAt", () => {
  it("gives the scroll of the first lock until the last release, then null", () => {
    const html = root();
    const first = lockPage(html, 420);
    const second = lockPage(html, 900);
    expect(lockedAt(html)).toBe(420);
    first();
    expect(lockedAt(html)).toBe(420);
    second();
    expect(lockedAt(html)).toBeNull();
  });
});

describe("keyboardReset", () => {
  const view = { x: 0, y: 300, max: 1000, offsetTop: 0 };

  it("leaves a window that is where it should be", () => {
    expect(keyboardReset(view, null)).toBeNull();
    expect(keyboardReset(view, 300)).toBeNull();
  });

  it("puts a locked page's window back where it was locked", () => {
    expect(keyboardReset({ ...view, y: 640 }, 300)).toBe(300);
  });

  it("clamps a window scrolled past its end", () => {
    expect(keyboardReset({ ...view, y: 1300 }, null)).toBe(1000);
  });

  it("re-places a view the keyboard left shifted or scrolled sideways", () => {
    expect(keyboardReset({ ...view, offsetTop: 120 }, null)).toBe(300);
    expect(keyboardReset({ ...view, x: 19 }, null)).toBe(300);
  });

  it("never scrolls above the top", () => {
    expect(keyboardReset({ ...view, y: -40, max: -10 }, null)).toBe(0);
  });
});
