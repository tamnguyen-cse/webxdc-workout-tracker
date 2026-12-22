import { useEffect, useRef } from "react";

import { isTyping, pageAction, type PageAction } from "@/lib/shortcuts";

type Handlers = {
  tabs: number;
  onTab: (index: number) => void;
  onSettings: () => void;
  onHelp: () => void;
  /** Jumps to the session whose timer is playing; false when none is. */
  onContinue: () => boolean;
};

/* The tab on screen; record pages and dialogs sit outside it and take their own keys. */
const visibleTab = () => document.querySelector<HTMLElement>("main > section:not([hidden])");

const OVERLAY = "[role=dialog], [role=alertdialog], [role=menu], [role=listbox]";

/* Presses the visible tab's button marked `data-key`, as a mouse would. */
function press(key: string): boolean {
  const el = visibleTab()?.querySelector<HTMLElement>(`[data-key="${key}"]`);
  if (!el || (el as HTMLButtonElement).disabled) return false;
  el.click();
  return true;
}

const rows = () => [...(visibleTab()?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];

/* After a page turn React draws the new rows; focus one of them then. */
const focusAfterTurn = (which: "first" | "last") =>
  setTimeout(() => {
    const list = rows();
    (which === "first" ? list[0] : list[list.length - 1])?.focus();
  }, 0);

/* Past a page's last row, ↓ turns to the next page's first row (↑ to the previous page's last). */
function moveRow(step: 1 | -1) {
  const list = rows();
  if (!list.length) return;
  const i = list.indexOf(document.activeElement as HTMLElement);
  const to = i < 0 ? 0 : i + step;
  if (i >= 0 && (to < 0 || to >= list.length)) {
    if (press(step > 0 ? "next" : "prev")) focusAfterTurn(step > 0 ? "first" : "last");
    return;
  }
  list[Math.min(list.length - 1, Math.max(0, to))]?.focus();
}

function run(a: PageAction, row: HTMLElement | null, h: Handlers): boolean {
  switch (a.kind) {
    case "tab":
      h.onTab(a.index);
      return true;
    case "settings":
      h.onSettings();
      return true;
    case "help":
      h.onHelp();
      return true;
    case "continue":
      return h.onContinue();
    case "new":
      return press("new");
    case "edit":
      return press("edit");
    case "search": {
      const field = visibleTab()?.querySelector<HTMLElement>('[data-key="search"]');
      field?.focus();
      return !!field;
    }
    case "row":
      moveRow(a.step);
      return true;
    case "page": {
      const turned = press(a.step < 0 ? "prev" : "next");
      if (turned && row) focusAfterTurn("first");
      return turned;
    }
    case "open-row":
      row?.click();
      return true;
    case "delete-row":
      row?.querySelector<HTMLElement>('[data-key="delete-row"]')?.click();
      return true;
  }
}

/** The page's keyboard shortcuts, while no record page or dialog is open. */
export function useShortcuts(handlers: Handlers): void {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (document.querySelector(OVERLAY)) return;
      const target = e.target instanceof Element ? e.target : null;
      if (isTyping(target)) return;
      const row = target instanceof HTMLElement && target.dataset.row ? target : null;
      const action = pageAction(e, !!row, latest.current.tabs);
      if (action && run(action, row, latest.current)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
