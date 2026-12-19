import { useState } from "react";

import {
  WEEKDAYS,
  dayLevel,
  lastDayIn,
  monthGrid,
  shiftMonth,
  startMonth,
  type CalRow,
} from "@/lib/calendar";
import { plural, today } from "@/lib/units";
import { GlassButton } from "@/ui";
import { DurTag } from "@/components/pills";

/* Workout days tinted by how busy they were, 1–3 against the month's busiest. */
const LEVEL = [
  "",
  "bg-orange-100 dark:bg-orange-950/60",
  "bg-orange-200 dark:bg-orange-900/70",
  "bg-orange-300 dark:bg-orange-800/80",
];

const longDate = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00`).toLocaleDateString("en-GB", opts);

/* The picked day's sessions; each row opens its cycle. */
function DayList({
  day,
  rows,
  onOpen,
}: {
  day: string;
  rows: readonly CalRow[];
  onOpen: (cycleId: string) => void;
}) {
  if (!day) return <p className="text-sm text-neutral-500">Pick a day to see its sessions.</p>;
  const when = longDate(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (!rows.length) return <p className="text-sm text-neutral-500">No sessions on {when}.</p>;
  return (
    <>
      <h4 className="mb-1 text-sm font-semibold">
        {when} · {plural(rows.length, "session")}
      </h4>
      {rows.map((r) => (
        <button
          key={r.id}
          type="button"
          title="Open this cycle"
          onClick={() => onOpen(r.cycleId)}
          className="flex w-full items-baseline justify-between gap-3 border-t border-black/5 py-2 text-left text-sm hover:bg-black/[0.02] dark:border-white/10 dark:hover:bg-white/[0.03]"
        >
          <span className="min-w-0 font-medium">{r.label}</span>
          <span className="shrink-0 text-neutral-500 tabular-nums">
            {r.right}
            <DurTag text={r.dur} />
          </span>
        </button>
      ))}
    </>
  );
}

/**
 * Sessions as a month grid, 🔥 on each workout day. It opens on the newest session's month
 * with that day picked; ‹ › change month and pick the new month's newest day.
 */
export function HistoryCalendar({
  days,
  onOpen,
}: {
  days: Record<string, CalRow[]>;
  onOpen: (cycleId: string) => void;
}) {
  const now = today();
  // null: the newest day of the month, worked out from the latest data
  const [view, setView] = useState<{ month: string | null; day: string | null }>({
    month: null,
    day: null,
  });
  const month = view.month ?? startMonth(days, now);
  const day = view.day ?? lastDayIn(days, month);
  const grid = monthGrid(days, month);
  const [y, m] = month.split("-").map(Number);
  const title = new Date(y, m - 1, 1).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });
  const go = (to: string) => setView({ month: to, day: null });

  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <div className="flex items-center gap-2">
          <GlassButton
            aria-label="Previous month"
            title="Previous month (←)"
            data-key="prev"
            className="w-10 !px-0"
            onClick={() => go(shiftMonth(month, -1))}
          >
            ‹
          </GlassButton>
          <span className="min-w-0 flex-1 text-center font-semibold">{title}</span>
          <GlassButton
            aria-label="Next month"
            title="Next month (→)"
            data-key="next"
            className="w-10 !px-0"
            onClick={() => go(shiftMonth(month, 1))}
          >
            ›
          </GlassButton>
          <GlassButton onClick={() => go(now.slice(0, 7))}>Today</GlassButton>
        </div>
        <p className="mt-2 text-sm text-neutral-500">
          {grid.sessions
            ? `🔥 ${plural(grid.workoutDays, "workout day")} · ${plural(grid.sessions, "session")}`
            : "No sessions this month"}
        </p>
        <div className="mt-2 grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w) => (
            <span key={w} className="text-xs text-neutral-500">
              {w}
            </span>
          ))}
          {Array.from({ length: grid.lead }, (_, i) => (
            <span key={`pad-${i}`} />
          ))}
          {grid.dates.map((iso) => {
            const count = days[iso]?.length ?? 0;
            const on = iso === day;
            const label = `${longDate(iso, { day: "numeric", month: "long" })}, ${count ? "done, " : ""}${plural(count, "session")}`;
            return (
              <button
                key={iso}
                type="button"
                aria-pressed={on}
                aria-label={label}
                onClick={() => setView({ month, day: on ? "" : iso })}
                className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm tabular-nums ${LEVEL[dayLevel(count, grid.max)]} ${on ? "ring-2 ring-blue-500" : ""} ${iso === now ? "font-bold" : ""}`}
              >
                <span>{Number(iso.slice(8))}</span>
                {count > 0 && (
                  <span className="text-[10px] leading-none">
                    <span aria-hidden>🔥</span>
                    {count > 1 && count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <DayList day={day} rows={days[day] ?? []} onOpen={onOpen} />
      </div>
    </div>
  );
}
