import { useState } from "react";

import { DownIcon } from "@/components/icons";
import { BwPill, LevelPill, Panel, Pill, SWATCH, VideoLink } from "@/components/pills";
import {
  cycleGroups,
  compactLoadBadge,
  exHistory,
  historySummary,
  type HistoryRow,
} from "@/lib/history";
import { isTime } from "@/lib/migrations";
import { cyclesUsing, usedIn } from "@/lib/model";
import type { AppState, Exercise } from "@/lib/types";
import { fmtSecs, plural } from "@/lib/units";
import { BlockTitle, GlassButton, Row, Rows, TINTED } from "@/ui";

const CYCLES_PER_PAGE = 5;

function LogRow({ r, byTime, onOpen }: { r: HistoryRow; byTime: boolean; onOpen: () => void }) {
  const load = compactLoadBadge(r.load);
  return (
    <button
      type="button"
      title={`Open ${r.cycle}`}
      onClick={onOpen}
      className={`block w-full border-t border-black/5 py-2 text-left hover:bg-black/[0.02] dark:border-white/10 dark:hover:bg-white/[0.03] ${r.skip ? "opacity-60" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex items-center gap-1.5 text-sm">
          <span aria-hidden className={`size-2.5 rounded-full ${SWATCH[r.dayColor]}`} />
          <span className="font-medium">{r.day}</span>
          <span className="text-neutral-500 tabular-nums">{r.date}</span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {r.skip ? (
            <Pill color="gray">skipped</Pill>
          ) : (
            <>
              {r.chips.map((c) => (
                <span
                  key={c.at}
                  title={c.expr ? `= ${byTime ? fmtSecs(c.val) : c.val}` : undefined}
                  className="rounded-md bg-neutral-100 px-1.5 py-0.5 text-sm tabular-nums dark:bg-neutral-800"
                >
                  {c.text}
                </span>
              ))}
              {load && (
                <Pill color="gray" title={load.title}>
                  {load.text}
                </Pill>
              )}
              {r.delta.map((d) => (
                <Pill key={d.text} color={d.tone}>
                  {d.text}
                </Pill>
              ))}
            </>
          )}
        </span>
      </div>
      {r.en.note && <p className="mt-1 text-sm text-neutral-500">{r.en.note}</p>}
    </button>
  );
}

/* Logged: Best / Latest / Sessions, then the sessions by cycle, five cycles a page, the latest
   cycle open. */
function Logged({
  data,
  x,
  onOpenCycle,
  onAnalytics,
}: {
  data: AppState;
  x: Exercise;
  onOpenCycle: (id: string) => void;
  onAnalytics: (() => void) | null;
}) {
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const hist = exHistory(data, x.id);
  const byTime = isTime(x);
  if (!hist.length)
    return (
      <>
        <BlockTitle>Logged</BlockTitle>
        <p className="text-sm text-neutral-500">Not logged yet.</p>
      </>
    );
  const groups = cycleGroups(hist, byTime);
  const pages = Math.max(1, Math.ceil(groups.length / CYCLES_PER_PAGE));
  const at = Math.min(page, pages - 1);
  const start = at * CYCLES_PER_PAGE;
  const kpis = historySummary(hist, byTime);
  return (
    <>
      <div className="mt-2 flex items-center justify-between gap-2 px-1">
        <h2 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
          Logged <span className="font-normal normal-case">{plural(hist.length, "session")}</span>
        </h2>
        {/* Tinted: a clear button's rim mirrored the "Used in" text above it upside down. */}
        {onAnalytics && (
          <GlassButton
            size="sm"
            material="tinted"
            className={`normal-case ${TINTED}`}
            onClick={onAnalytics}
          >
            View in Analytics ↗
          </GlassButton>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {["Best", "Latest", "Sessions"].map((k, i) => (
          <Panel key={k} className="!p-3">
            <div className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
              {k}
            </div>
            <div className="mt-1 text-lg font-bold break-words">{kpis[i].val}</div>
            <div className="text-xs text-neutral-500">{kpis[i].sub}</div>
          </Panel>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-3">
        {groups.slice(start, start + CYCLES_PER_PAGE).map((g, idx) => {
          const isOpen = open[g.id] ?? idx === 0;
          return (
            <Panel key={g.id} className="!p-0">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen({ ...open, [g.id]: !isOpen })}
                className="flex w-full items-center gap-2 px-4 py-3 text-left"
              >
                <span
                  className={`transition-transform [&_svg]:size-4 ${isOpen ? "" : "-rotate-90"}`}
                >
                  <DownIcon />
                </span>
                <span className="font-semibold">
                  {g.name}
                  {g.archived && <span className="font-normal text-neutral-500"> (archived)</span>}
                </span>
                <span className="ml-auto text-right text-xs text-neutral-500">{g.summary}</span>
              </button>
              {isOpen && (
                <div className="px-4 pb-2">
                  {g.rows.map((r) => (
                    <LogRow
                      key={`${r.date}-${r.dayId}-${r.slotIdx}`}
                      r={r}
                      byTime={byTime}
                      onOpen={() => onOpenCycle(r.cycleId)}
                    />
                  ))}
                </div>
              )}
            </Panel>
          );
        })}
      </div>
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2">
          <GlassButton disabled={at === 0} onClick={() => setPage(at - 1)}>
            ‹ Prev
          </GlassButton>
          <span className="text-sm text-neutral-500">
            {start + 1}–{Math.min(groups.length, start + CYCLES_PER_PAGE)} of{" "}
            {plural(groups.length, "cycle")}
          </span>
          <GlassButton disabled={at === pages - 1} onClick={() => setPage(at + 1)}>
            Next ›
          </GlassButton>
        </div>
      )}
    </>
  );
}

/** The read-only page of an exercise. */
export function ExerciseBody({
  data,
  x,
  onOpenCycle,
  onAnalytics,
}: {
  data: AppState;
  x: Exercise;
  onOpenCycle: (id: string) => void;
  /** Shows this exercise's charts in the Analytics tab; null when it has none there. */
  onAnalytics: (() => void) | null;
}) {
  const days = usedIn(data, x.id);
  const cycles = cyclesUsing(data, x.id);
  return (
    <>
      <Rows>
        <Row label="Level">
          <LevelPill levels={data.settings.levels} level={x.level} />
        </Row>
        <Row label="Counted by">{isTime(x) ? "time (s)" : "reps"}</Row>
        <Row label="Type">
          <BwPill bw={x.bw} />
        </Row>
        <Row label="Video">{x.video && <VideoLink url={x.video} />}</Row>
        <Row label="Used in">{days.join(", ")}</Row>
        <Row label="Cycles">{cycles ? plural(cycles, "cycle") : ""}</Row>
      </Rows>
      {x.notes && (
        <>
          <BlockTitle>Notes</BlockTitle>
          <p className="text-[15px] whitespace-pre-line">{x.notes}</p>
        </>
      )}
      <Logged data={data} x={x} onOpenCycle={onOpenCycle} onAnalytics={onAnalytics} />
    </>
  );
}
