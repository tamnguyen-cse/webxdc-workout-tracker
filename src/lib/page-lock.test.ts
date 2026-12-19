import { describe, expect, it } from "vitest";

import { lockPage, type Lockable } from "@/lib/page-lock";

const root = (overflow = ""): Lockable => ({ style: { overflow } });

describe("lockPage", () => {
  it("hides the overflow while held and restores it on release", () => {
    const html = root();
    const release = lockPage(html);
    expect(html.style.overflow).toBe("hidden");
    release();
    expect(html.style.overflow).toBe("");
  });

  it("puts back an overflow that was set before the lock", () => {
    const html = root("auto");
    lockPage(html)();
    expect(html.style.overflow).toBe("auto");
  });

  it("stays locked until the last of two holders releases", () => {
    const html = root();
    const first = lockPage(html);
    const second = lockPage(html);
    first();
    expect(html.style.overflow).toBe("hidden");
    second();
    expect(html.style.overflow).toBe("");
  });

  it("ignores a second call to the same release", () => {
    const html = root();
    const first = lockPage(html);
    const second = lockPage(html);
    first();
    first();
    expect(html.style.overflow).toBe("hidden");
    second();
    expect(html.style.overflow).toBe("");
  });
});
