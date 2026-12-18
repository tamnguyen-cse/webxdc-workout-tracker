import { describe, expect, it } from "vitest";

import { anyOpenOverlay, isOpenOverlay, type OverlayEl } from "@/lib/swipe";

/** A stand-in element: the attributes on it and its ancestors, and what the browser shows. */
function fakeEl(attrs: string[], visible?: boolean): OverlayEl {
  const el: OverlayEl = {
    closest: (selectors: string) =>
      selectors
        .split(",")
        .map((sel) => sel.trim().replace(/^\[(.+)\]$/, "$1"))
        .some((attr) => attrs.includes(attr))
        ? {}
        : null,
  };
  if (visible !== undefined) el.checkVisibility = () => visible;
  return el;
}

describe("overlays that turn the tab swipe off", () => {
  it("counts an open listbox or dialog", () => {
    expect(isOpenOverlay(fakeEl([], true))).toBe(true);
    expect(anyOpenOverlay([fakeEl(["hidden"]), fakeEl([], true)])).toBe(true);
  });

  it("ignores a closed listbox left mounted with hidden or data-closed", () => {
    expect(isOpenOverlay(fakeEl(["hidden"], true))).toBe(false);
    expect(isOpenOverlay(fakeEl(["data-closed"], true))).toBe(false);
    expect(anyOpenOverlay([fakeEl(["hidden"]), fakeEl(["data-closed"])])).toBe(false);
  });

  it("ignores a surface the browser does not draw", () => {
    expect(isOpenOverlay(fakeEl([], false))).toBe(false);
  });

  it("trusts the attributes where checkVisibility is missing", () => {
    expect(isOpenOverlay(fakeEl([]))).toBe(true);
  });

  it("lets the swipe through with no overlay at all", () => {
    expect(anyOpenOverlay([])).toBe(false);
  });
});
