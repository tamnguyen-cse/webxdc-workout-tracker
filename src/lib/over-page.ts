/** Something over a record page that takes its own keys: an alert, a popover, a menu, a list. */
export const OVER_PAGE =
  "[role=alertdialog], [role=dialog]:not([data-record-page]), [role=menu], [role=listbox]";

/**
 * Where a surface that is still mounted is closed: hidden, mid exit motion, or inert. A select
 * keeps its list mounted while it closes, and a stalled exit can keep it there for seconds.
 */
const CLOSED = "[hidden], [data-closed], [inert]";

/** The part of an element this check reads, so it runs without a DOM in tests. */
export type Surface = {
  closest(selector: string): unknown;
  checkVisibility?: () => boolean;
};

/** Whether a surface is open: not inside a closed one and, where the browser can tell, drawn. */
export function isOpen(surface: Surface): boolean {
  if (surface.closest(CLOSED)) return false;
  return surface.checkVisibility ? surface.checkVisibility() : true;
}

/** Whether any of the surfaces found is open, so the page under it leaves the key alone. */
export const anyOpen = (surfaces: Iterable<Surface>): boolean => {
  for (const surface of surfaces) if (isOpen(surface)) return true;
  return false;
};
