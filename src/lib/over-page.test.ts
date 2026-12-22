import { describe, expect, it } from "vitest";

import { anyOpen, isOpen, type Surface } from "@/lib/over-page";
import { pageRoute } from "@/lib/shortcuts";

/* A listbox whose own attributes, or its ancestors', are the given ones. */
const surface = (attrs: string[], visible?: boolean): Surface => ({
  closest: (selector) =>
    selector.split(",").some((part) => attrs.includes(part.trim().slice(1, -1))) ? {} : null,
  ...(visible === undefined ? {} : { checkVisibility: () => visible }),
});

const esc = {
  key: "Escape",
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
  isComposing: false,
};

describe("isOpen", () => {
  it("counts a plain mounted surface as open", () => {
    expect(isOpen(surface([]))).toBe(true);
    expect(isOpen(surface([], true))).toBe(true);
  });

  it("counts hidden, closing and inert surfaces as closed", () => {
    expect(isOpen(surface(["hidden"]))).toBe(false);
    expect(isOpen(surface(["data-closed"]))).toBe(false);
    expect(isOpen(surface(["inert"]))).toBe(false);
  });

  it("counts a surface the browser does not draw as closed", () => {
    expect(isOpen(surface([], false))).toBe(false);
  });
});

describe("Esc on a record page", () => {
  it("closes the page while a hidden listbox is still mounted", () => {
    const over = anyOpen([surface(["hidden", "data-closed"])]);
    expect(pageRoute(esc, over, false)).toBe("close");
  });

  it("is left to an open listbox", () => {
    const over = anyOpen([surface(["hidden"]), surface([], true)]);
    expect(pageRoute(esc, over, false)).toBe("ignore");
  });

  it("closes the page when nothing is over it", () => {
    expect(pageRoute(esc, anyOpen([]), false)).toBe("close");
  });
});
