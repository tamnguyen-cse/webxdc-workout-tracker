import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import { CloseIcon } from "@/components/icons";
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupText,
  GlassTabs,
} from "@/components/liquid-glass";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { VIEWS, loadView, pageNumbers, saveView, type View } from "@/lib/paging";

/** Active or Archive: which records a tab lists. */
export function ShelfTabs({
  archived,
  onChange,
  active,
  shelved,
}: {
  archived: boolean;
  onChange: (archived: boolean) => void;
  active: number;
  shelved: number;
}) {
  return (
    <GlassTabs
      aria-label="Active or archived records"
      size="lg"
      value={archived ? "archive" : "active"}
      onValueChange={(v) => onChange(v === "archive")}
      options={[
        { value: "active", label: `Active (${active})` },
        { value: "archive", label: `Archive (${shelved})` },
      ]}
    />
  );
}

/** The gallery layout, per browser and shared by every list (Auto / List / Cards / Gallery). */
export function useView(): [View, (v: View) => void] {
  const [view, setView] = useState<View>(() => loadView(localStorage));
  return [
    view,
    (v: View) => {
      saveView(localStorage, v);
      setView(v);
    },
  ];
}

export function ViewSelect({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  return (
    <GlassSelect
      label={<span className="sr-only">Layout</span>}
      className="w-40"
      value={view || "auto"}
      onValueChange={(v) => onChange((v === "auto" ? "" : (v ?? "")) as View)}
      options={VIEWS.map((v) => ({ value: v.value || "auto", label: `View: ${v.label}` }))}
    />
  );
}

const GRID: Record<View, string> = {
  "": "grid-cols-[repeat(auto-fill,minmax(260px,1fr))]",
  "1": "grid-cols-1",
  "2": "grid-cols-2",
  "3": "grid-cols-2 sm:grid-cols-3",
};

/** The grid's real column count, which Auto and a phone's Gallery set by width. */
function useColumns(ref: RefObject<HTMLElement | null>): number {
  const [cols, setCols] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const n = getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length;
      setCols(Math.max(1, n));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return cols;
}

/** A grid of cards in the chosen layout; `children` gets the column count to size a page. */
export function CardGrid({
  view,
  children,
}: {
  view: View;
  children: (cols: number) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const cols = useColumns(ref);
  return (
    <div ref={ref} className={`grid gap-3 ${GRID[view]}`}>
      {children(cols)}
    </div>
  );
}

/** Prev, the page numbers and Next under a list longer than one page. */
export function Pager({
  page,
  pages,
  onPage,
  label,
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
  label: string;
}) {
  if (pages < 2) return null;
  return (
    <nav aria-label={label} className="mt-4 flex justify-center">
      <GlassButtonGroup aria-label={label}>
        <GlassButtonGroupItem
          data-key="prev"
          title="Previous page (←)"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          ‹ Prev
        </GlassButtonGroupItem>
        {pageNumbers(page, pages).map((n, i, all) =>
          n === null ? (
            <GlassButtonGroupText key={`gap-after-${all[i - 1]}`}>…</GlassButtonGroupText>
          ) : (
            <GlassButtonGroupItem
              key={n}
              aria-current={n === page ? "page" : undefined}
              className={`hidden sm:inline-flex ${n === page ? "font-bold underline" : ""}`}
              onClick={() => onPage(n)}
            >
              {n + 1}
            </GlassButtonGroupItem>
          ),
        )}
        <GlassButtonGroupText className="sm:hidden">
          {page + 1} of {pages}
        </GlassButtonGroupText>
        <GlassButtonGroupItem
          data-key="next"
          title="Next page (→)"
          disabled={page === pages - 1}
          onClick={() => onPage(page + 1)}
        >
          Next ›
        </GlassButtonGroupItem>
      </GlassButtonGroup>
    </nav>
  );
}

/**
 * One record in a list: a card that opens the record's page, with a ✕ to delete it at its top
 * right (shown on hover, always on touch screens).
 */
export function RowCard({
  id,
  onOpen,
  onDelete,
  deleteLabel,
  corner,
  children,
}: {
  id: string;
  onOpen: () => void;
  onDelete: () => void;
  deleteLabel: string;
  /** Another action beside the ✕ (a plan's default star). */
  corner?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      data-row={id}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a, button")) return;
        onOpen();
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      className="group relative flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-[18px] bg-white p-4 pr-12 shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900 dark:ring-white/10"
    >
      {children}
      <div className="absolute top-2 right-2 flex flex-col items-center">
        <button
          type="button"
          aria-label={deleteLabel}
          title={`${deleteLabel} (Delete)`}
          data-key="delete-row"
          onClick={onDelete}
          className="grid size-8 place-items-center rounded-full text-neutral-400 opacity-100 hover:bg-black/5 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
        >
          <CloseIcon />
        </button>
        {corner}
      </div>
    </div>
  );
}

/** Puts keyboard focus back on a list row after its page closes. */
export function focusRow(id: string): void {
  requestAnimationFrame(() => {
    const row = document.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
    row?.focus({ preventScroll: false });
  });
}
