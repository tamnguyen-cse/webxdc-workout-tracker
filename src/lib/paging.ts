/**
 * Long lists show one page at a time: 10 lines of cards a page, so List holds 10 records,
 * Cards 20, Gallery 30 and Auto columns × 10. A page is remembered by the index of its first
 * record, so a change of columns keeps those records in view.
 */

export const PAGE_ROWS = 10;

/** The layouts a list can take, stored per browser (never in the data). */
export const VIEWS = [
  { value: "", label: "Auto" },
  { value: "1", label: "List" },
  { value: "2", label: "Cards" },
  { value: "3", label: "Gallery" },
] as const;

export type View = (typeof VIEWS)[number]["value"];

export const COLS_KEY = "workout-tracker-cols";

export function loadView(storage: Pick<Storage, "getItem">): View {
  try {
    const v = storage.getItem(COLS_KEY) ?? "";
    return VIEWS.find((x) => x.value === v)?.value ?? "";
  } catch (error) {
    console.warn("Layout not read (storage unavailable):", error);
    return "";
  }
}

export function saveView(storage: Pick<Storage, "setItem" | "removeItem">, v: View): void {
  try {
    if (v) storage.setItem(COLS_KEY, v);
    else storage.removeItem(COLS_KEY);
  } catch (error) {
    console.warn("Layout not saved (storage unavailable):", error);
  }
}

export type ViewStore = {
  get: () => View;
  set: (v: View) => void;
  subscribe: (listener: () => void) => () => void;
};

/**
 * The one layout choice every mounted list reads: a set saves it and tells every subscriber,
 * so a change in one tab shows in the others at once.
 */
export function createViewStore(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">) {
  let current = loadView(storage);
  const listeners = new Set<() => void>();
  const store: ViewStore = {
    get: () => current,
    set: (v) => {
      saveView(storage, v);
      current = v;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return store;
}

export type Page<T> = { rows: T[]; page: number; pages: number; start: number };

/**
 * The page that holds record `first` (the index the list was left at), or the one that holds
 * `reveal` (a record just saved) when it is in the list.
 */
export function paginate<T extends { id: string }>(
  list: readonly T[],
  cols: number,
  first: number,
  reveal = "",
): Page<T> {
  const size = PAGE_ROWS * Math.max(1, cols);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const at = reveal ? list.findIndex((x) => x.id === reveal) : -1;
  const from = at >= 0 ? at : Math.max(0, first);
  const page = Math.min(Math.floor(from / size), pages - 1);
  const start = page * size;
  return { rows: list.slice(start, start + size), page, pages, start };
}

/** Page numbers to show: the first, the last and the current ±1, with null for a gap. */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  const keep: number[] = [];
  for (let i = 0; i < pages; i++)
    if (i === 0 || i === pages - 1 || Math.abs(i - page) <= 1) keep.push(i);
  const out: (number | null)[] = [];
  keep.forEach((i, n) => {
    const prev = keep[n - 1];
    if (n && i - prev === 2) out.push(prev + 1);
    else if (n && i - prev > 2) out.push(null);
    out.push(i);
  });
  return out;
}
