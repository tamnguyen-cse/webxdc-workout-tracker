/**
 * Keyboard shortcuts: the list the Help sheet shows, and which action a key press asks for.
 * Every action presses the same button a mouse would, so confirms stay in one place.
 * Single-letter keys are ignored while typing in a field.
 */

export const MOD =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";

export const SHORTCUTS: readonly (readonly [string, readonly (readonly [string, string])[]])[] = [
  [
    "Anywhere",
    [
      ["1 – 5", "Switch tab: Log · Plan · Workout · Personal · Analytics"],
      [",", "Settings"],
      ["C", "Continue the session with a playing timer"],
      ["E", "Personal tab: edit body data"],
      ["N", "New cycle / plan / exercise on the current tab"],
      ["/", "Focus search (Workout tab)"],
      ["↑ ↓  or  J K", "Move between rows in a list"],
      ["← →", "Previous / next page (or month)"],
      ["Enter  or  E", "Open the selected row"],
      ["Delete  or  ⌫", "Delete the selected row (asks first)"],
      ["?", "Show this list"],
    ],
  ],
  [
    "On a record's page",
    [
      ["E  or  Enter", "Edit"],
      ["D", "Duplicate"],
      ["A", "Restore an archived record"],
      ["M", "Mark a cycle done, or reopen a done one"],
      [`${MOD}Enter`, "Save (exercise, plan, session, body data)"],
      [`${MOD}⌫`, "Delete the record (asks first)"],
      ["Esc", "Back; an editor asks before dropping changes"],
    ],
  ],
];

export type Key = {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
};

export type PageAction =
  | { kind: "tab"; index: number }
  | { kind: "settings" | "continue" | "new" | "search" | "edit" | "help" }
  | { kind: "row"; step: 1 | -1 }
  | { kind: "page"; step: 1 | -1 }
  | { kind: "open-row" | "delete-row" };

/**
 * What a key asks for on a tab's page (no record page or dialog open), or null. `onRow` says
 * whether a list row itself has focus. Modified keys are never page shortcuts.
 */
export function pageAction(e: Key, onRow: boolean, tabs: number): PageAction | null {
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  const k = e.key;
  if (k >= "1" && k <= String(tabs) && k.length === 1) return { kind: "tab", index: Number(k) - 1 };
  if (k === ",") return { kind: "settings" };
  if (k === "c" || k === "C") return { kind: "continue" };
  if (k === "n" || k === "N") return { kind: "new" };
  if (k === "/") return { kind: "search" };
  if (k === "?") return { kind: "help" };
  if (k === "ArrowDown" || k === "j") return { kind: "row", step: 1 };
  if (k === "ArrowUp" || k === "k") return { kind: "row", step: -1 };
  if (k === "ArrowLeft" || k === "ArrowRight")
    return { kind: "page", step: k === "ArrowLeft" ? -1 : 1 };
  if (onRow && (k === "Enter" || k === "e")) return { kind: "open-row" };
  if (onRow && (k === "Delete" || k === "Backspace")) return { kind: "delete-row" };
  if (!onRow && (k === "e" || k === "E")) return { kind: "edit" };
  return null;
}

/** How a record's page routes a key before its view keys. */
export type PageRoute = "ignore" | "save" | "close" | "view";

/**
 * Where a key on a record's page goes. An alert or popover over the page, a key another
 * handler already took, or an IME composition handles its own keys first, ⌘Enter included,
 * so "Discard unsaved changes?" never saves what it offers to discard.
 */
export function pageRoute(
  e: Key & { defaultPrevented: boolean; isComposing: boolean },
  overPage: boolean,
  canSave: boolean,
): PageRoute {
  if (e.defaultPrevented || e.isComposing || overPage) return "ignore";
  if (canSave && e.key === "Enter" && (e.metaKey || e.ctrlKey)) return "save";
  if (e.key === "Escape") return "close";
  return "view";
}

export type ViewAction = "edit" | "duplicate" | "restore" | "done" | "delete" | "continue";

/**
 * What a key asks for on a record's read-only page, or null. Enter edits unless a button or
 * link has focus (it presses that instead).
 */
export function viewAction(e: Key, typing: boolean, onControl: boolean): ViewAction | null {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && (e.key === "Backspace" || e.key === "Delete") && !typing) return "delete";
  if (mod || e.altKey || typing) return null;
  switch (e.key) {
    case "e":
    case "E":
      return "edit";
    case "Enter":
      return onControl ? null : "edit";
    case "d":
    case "D":
      return "duplicate";
    case "a":
    case "A":
      return "restore";
    case "m":
    case "M":
      return "done";
    case "c":
    case "C":
      return "continue";
    default:
      return null;
  }
}

/** Whether keys typed now go into a field. */
export function isTyping(el: Element | null): boolean {
  if (!el) return false;
  return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || (el as HTMLElement).isContentEditable;
}
