import { useRef, useState, type Key, type PointerEvent, type ReactNode } from "react";

import { Line } from "@/ui";

export const GripIcon = () => (
  <Line>
    <line x1="5" y1="8" x2="19" y2="8" />
    <line x1="5" y1="12" x2="19" y2="12" />
    <line x1="5" y1="16" x2="19" y2="16" />
  </Line>
);

type DragState = {
  from: number;
  to: number;
  startY: number;
  shift: number;
  centers: number[];
};

const GAP_PX = 8;

/**
 * Smooth pointer-drag (and ArrowUp / ArrowDown keyboard) reorder list.
 * Snapshots row geometry on pointerdown, updates the dragged row's transform directly in a ref
 * (no React re-render per pixel), glides neighbours out of the way via CSS transitions, and
 * commits `onMove(from, to)` once on drop.
 */
export function ReorderList<T>({
  label,
  items,
  keyOf,
  labelOf,
  onMove,
  children,
}: {
  label: string;
  items: readonly T[];
  keyOf: (item: T, index: number) => Key;
  labelOf: (item: T) => string;
  onMove: (from: number, to: number) => void;
  children: (item: T, index: number) => ReactNode;
}) {
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const dragRef = useRef<DragState | null>(null);
  const [shown, setShown] = useState<{ from: number; to: number; shift: number } | null>(null);

  const onDown = (event: PointerEvent<HTMLDivElement>, index: number) => {
    if (event.button !== 0) return;
    const rects = items.map((_, i) => rowRefs.current[i]?.getBoundingClientRect());
    const cur = rects[index];
    if (!cur) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const shift = cur.height + GAP_PX;
    const centers = rects.map((r) => (r ? r.top + r.height / 2 : 0));
    dragRef.current = { from: index, to: index, startY: event.clientY, shift, centers };
    setShown({ from: index, to: index, shift });
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dy = event.clientY - d.startY;
    const el = rowRefs.current[d.from];
    if (el) el.style.transform = `translateY(${dy}px) scale(1.02)`;

    const center = d.centers[d.from] + dy;
    let to = d.from;
    if (dy > 0) {
      while (to < d.centers.length - 1 && center > d.centers[to + 1]) to += 1;
    } else if (dy < 0) {
      while (to > 0 && center < d.centers[to - 1]) to -= 1;
    }
    if (to !== d.to) {
      d.to = to;
      setShown({ from: d.from, to, shift: d.shift });
    }
  };

  const finish = (commit: boolean) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    const el = rowRefs.current[d.from];
    if (el) el.style.transform = "";
    setShown(null);
    if (commit && d.from !== d.to) onMove(d.from, d.to);
  };

  const offsetOf = (i: number): number => {
    if (!shown || i === shown.from) return 0;
    if (shown.from < shown.to && i > shown.from && i <= shown.to) return -shown.shift;
    if (shown.from > shown.to && i >= shown.to && i < shown.from) return shown.shift;
    return 0;
  };

  return (
    <div role="list" aria-label={label} className="flex flex-col gap-2">
      {items.map((item, i) => {
        const active = shown?.from === i;
        const offset = offsetOf(i);
        return (
          <div
            key={keyOf(item, i)}
            ref={(el) => {
              rowRefs.current[i] = el;
            }}
            role="listitem"
            tabIndex={0}
            aria-label={`${labelOf(item)}, position ${i + 1} of ${items.length}. Drag or press up and down arrows to move.`}
            onPointerDown={(e) => onDown(e, i)}
            onPointerMove={onPointerMove}
            onPointerUp={() => finish(true)}
            onPointerCancel={() => finish(false)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" && i > 0) {
                e.preventDefault();
                onMove(i, i - 1);
              } else if (e.key === "ArrowDown" && i < items.length - 1) {
                e.preventDefault();
                onMove(i, i + 1);
              }
            }}
            style={!active && offset ? { transform: `translateY(${offset}px)` } : undefined}
            className={`flex min-h-13 cursor-grab touch-none items-center gap-3 rounded-2xl bg-current/5 px-4 py-2.5 select-none outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] not-in-data-glass-skip:bg-white dark:not-in-data-glass-skip:bg-neutral-900 ${
              active
                ? "relative z-10 cursor-grabbing shadow-lg ring-2 ring-[#0088ff] will-change-transform"
                : shown
                  ? "shadow-xs transition-transform duration-150 ease-out"
                  : "shadow-xs"
            }`}
          >
            <span aria-hidden className="shrink-0 text-neutral-400 [&_svg]:size-5">
              <GripIcon />
            </span>
            <div className="min-w-0 flex-1">{children(item, i)}</div>
            <span className="shrink-0 text-xs text-neutral-400 tabular-nums">{i + 1}</span>
          </div>
        );
      })}
    </div>
  );
}
