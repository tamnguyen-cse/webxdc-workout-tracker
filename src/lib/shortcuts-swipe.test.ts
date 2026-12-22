import { describe, expect, it } from "vitest";

import { pageAction, pageRoute, viewAction, type Key } from "@/lib/shortcuts";
import {
  closesSheet,
  lockDirection,
  pushSample,
  sampleVelocity,
  swipeOffset,
  swipeTarget,
  type Sample,
} from "@/lib/swipe";

const key = (k: string, mods: Partial<Key> = {}): Key => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  ...mods,
});

const ev = (k: string, mods: Partial<Key> = {}, more = {}) => ({
  ...key(k, mods),
  defaultPrevented: false,
  isComposing: false,
  ...more,
});

describe("record page keys", () => {
  it("saves on ⌘Enter or Ctrl+Enter only in an editor with nothing over it", () => {
    expect(pageRoute(ev("Enter", { metaKey: true }), false, true)).toBe("save");
    expect(pageRoute(ev("Enter", { ctrlKey: true }), false, true)).toBe("save");
    expect(pageRoute(ev("Enter", { metaKey: true }), false, false)).toBe("view");
  });

  it("leaves ⌘Enter alone under an alert, after another handler, or mid-composition", () => {
    expect(pageRoute(ev("Enter", { metaKey: true }), true, true)).toBe("ignore");
    expect(pageRoute(ev("Enter", { metaKey: true }, { defaultPrevented: true }), false, true)).toBe(
      "ignore",
    );
    expect(pageRoute(ev("Enter", { metaKey: true }, { isComposing: true }), false, true)).toBe(
      "ignore",
    );
    expect(pageRoute(ev("Escape"), true, true)).toBe("ignore");
    expect(pageRoute(ev("Escape"), false, true)).toBe("close");
  });
});

describe("page shortcuts", () => {
  it("switches tabs by number, only within the tab count", () => {
    expect(pageAction(key("1"), false, 5)).toEqual({ kind: "tab", index: 0 });
    expect(pageAction(key("5"), false, 5)).toEqual({ kind: "tab", index: 4 });
    expect(pageAction(key("6"), false, 5)).toBeNull();
  });

  it("acts on the focused row only when a row has focus", () => {
    expect(pageAction(key("Enter"), true, 5)).toEqual({ kind: "open-row" });
    expect(pageAction(key("Enter"), false, 5)).toBeNull();
    expect(pageAction(key("Backspace"), true, 5)).toEqual({ kind: "delete-row" });
    expect(pageAction(key("e"), true, 5)).toEqual({ kind: "open-row" });
    expect(pageAction(key("e"), false, 5)).toEqual({ kind: "edit" });
  });

  it("moves rows and pages", () => {
    expect(pageAction(key("j"), false, 5)).toEqual({ kind: "row", step: 1 });
    expect(pageAction(key("ArrowUp"), false, 5)).toEqual({ kind: "row", step: -1 });
    expect(pageAction(key("ArrowLeft"), false, 5)).toEqual({ kind: "page", step: -1 });
  });

  it("ignores modified keys, so the browser's own shortcuts still work", () => {
    expect(pageAction(key("1", { metaKey: true }), false, 5)).toBeNull();
    expect(pageAction(key("n", { ctrlKey: true }), false, 5)).toBeNull();
    expect(pageAction(key("?", { altKey: true }), false, 5)).toBeNull();
  });
});

describe("record page shortcuts", () => {
  it("maps letters to the page's actions", () => {
    expect(["e", "D", "a", "M", "c"].map((k) => viewAction(key(k), false, false))).toEqual([
      "edit",
      "duplicate",
      "restore",
      "done",
      "continue",
    ]);
  });

  it("lets Enter press a focused button instead of editing", () => {
    expect(viewAction(key("Enter"), false, false)).toBe("edit");
    expect(viewAction(key("Enter"), false, true)).toBeNull();
  });

  it("deletes on ⌘⌫ but never while typing", () => {
    expect(viewAction(key("Backspace", { metaKey: true }), false, false)).toBe("delete");
    expect(viewAction(key("Delete", { ctrlKey: true }), true, false)).toBeNull();
    expect(viewAction(key("e"), true, false)).toBeNull();
  });
});

describe("tab swipe", () => {
  it("locks a direction only past 10 px", () => {
    expect(lockDirection(5, 5)).toBe("");
    expect(lockDirection(30, 10)).toBe("sideways");
    expect(lockDirection(5, 30)).toBe("down");
    expect(lockDirection(5, -30)).toBe("other");
  });

  it("switches past a third of the width or on a flick that way", () => {
    expect(swipeTarget(2, 5, -140, 0, 400)).toBe(3);
    expect(swipeTarget(2, 5, 140, 0, 400)).toBe(1);
    expect(swipeTarget(2, 5, -60, 0, 400)).toBe(2);
    expect(swipeTarget(2, 5, -60, -0.8, 400)).toBe(3);
    expect(swipeTarget(2, 5, -60, 0.8, 400)).toBe(2);
  });

  it("stays put and drags stiffly past the first and last tab", () => {
    expect(swipeTarget(0, 5, 300, 1, 400)).toBe(0);
    expect(swipeTarget(4, 5, -300, -1, 400)).toBe(4);
    expect(swipeOffset(0, 5, 100)).toBe(25);
    expect(swipeOffset(1, 5, 100)).toBe(100);
  });
});

describe("page swipe down", () => {
  it("closes past a third of the height", () => {
    expect(closesSheet(300, 300, 0, 800)).toBe(true);
    expect(closesSheet(200, 200, 0, 800)).toBe(false);
  });

  it("closes on a quick flick, not one pulled back up", () => {
    expect(closesSheet(50, 50, 0.8, 800)).toBe(true);
    expect(closesSheet(50, 120, 0.8, 800)).toBe(false);
    expect(closesSheet(20, 20, 2, 800)).toBe(false);
  });

  it("measures speed over the last 100 ms and reads 0 once the finger stops", () => {
    const samples: Sample[] = [];
    for (const [y, at] of [
      [0, 0],
      [10, 50],
      [40, 150],
      [80, 200],
    ])
      pushSample(samples, y, at);
    expect(samples.map((s) => s.at)).toEqual([150, 200]);
    expect(sampleVelocity(samples, 200)).toBeCloseTo(0.8, 5);
    expect(sampleVelocity(samples, 400)).toBe(0);
  });
});
