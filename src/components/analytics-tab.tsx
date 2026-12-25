import { HistoryCalendar } from "@/components/history-calendar";
import { LineChart } from "@/components/line-chart";
import { useNav } from "@/components/nav";
import { PAGE } from "@/components/pages";
import { Panel } from "@/components/pills";
import {
  STAT_RANGES,
  cycleTimePoints,
  emptyRangeText,
  exerciseOptions,
  fmtCompact,
  rangeDays,
  rangeFigureStats,
  rangeFigures,
  rangeLabel,
  rangeSessions,
  rangeStart,
  strengthCharts,
  timeByDayPoints,
  type RangeKey,
} from "@/lib/analytics";
import { sessionDays } from "@/lib/calendar";
import { exById } from "@/lib/model";
import { pdNum } from "@/lib/personal";
import type { AppState } from "@/lib/types";
import { fmtSecs, plural } from "@/lib/units";
import { pageSummary } from "@/lib/summary";
import { BlockTitle, GlassSelect, GlassTabs, TabHero } from "@/ui";

const RANGE_TABS = STAT_RANGES.map((r) => ({
  value: r.key,
  label: r.short,
  "aria-label": r.label,
}));

/** The Analytics tab's filters, kept by the shell so another tab can pick an exercise (its id). */
export type StatFilter = { range: RangeKey; ex: string };

/** Charts over a date range, one exercise's strength, and the session calendar. */
export function AnalyticsTab({
  data,
  filter,
  onFilter,
}: {
  data: AppState;
  filter: StatFilter;
  onFilter: (f: StatFilter) => void;
}) {
  const nav = useNav();
  const options = exerciseOptions(data);
  const ex = (options.find((o) => o.value === filter.ex) ?? options[0])?.value ?? "";
  const x = exById(data, ex) ?? undefined;
  const flat = rangeSessions(data, filter.range);
  const figures = rangeFigures(data, flat, rangeDays(filter.range));
  const sc = strengthCharts(data, flat, x, pdNum(data.personal, "weight"));
  const label = x?.name || "—";
  // a new exercise or range starts each chart's readout on its latest point again
  const shown = `${ex}|${filter.range}`;
  // An empty range says when the latest session was, so it never reads as no data at all.
  const noSessions = emptyRangeText(data, filter.range);
  const empty = noSessions ?? `No logs for ${x?.name || "this workout"} in the selected range.`;

  return (
    <div className="flex flex-col gap-3">
      <TabHero
        tone="violet"
        icon={PAGE.stats.icon}
        title={PAGE.stats.title}
        summary={pageSummary(data, "stats")}
        kicker={`${rangeLabel(filter.range)} · ${plural(flat.length, "session")}`}
        stats={rangeFigureStats(figures)}
      >
        <div className="flex justify-center">
          <GlassTabs
            aria-label="Statistics range"
            size="md"
            value={filter.range}
            onValueChange={(v) => onFilter({ ...filter, range: v })}
            options={RANGE_TABS}
            className="bg-white/85 shadow-xs backdrop-blur-md dark:bg-neutral-950/70"
          />
        </div>
      </TabHero>
      {options.length > 0 && (
        <GlassSelect
          search="Search exercises…"
          label={<span className="sr-only">Exercise</span>}
          className="w-full"
          value={ex}
          onValueChange={(v) => onFilter({ ...filter, ex: v ?? "" })}
          options={options}
        />
      )}

      <LineChart
        key={`${shown}|0`}
        title={`${sc.byTime ? "Average time per set" : "Average reps per set"} — ${label}`}
        desc={
          sc.byTime
            ? "Average time per set = total time ÷ sets logged in each session."
            : "Average reps per set = total reps ÷ sets logged in each session."
        }
        points={sc.reps}
        fmt={sc.byTime ? fmtSecs : String}
        byTime={sc.byTime}
        empty={empty}
      />
      <LineChart
        key={`${shown}|1`}
        title={`${sc.isBw ? "Average added weight" : "Average weight"} — ${label} (kg)`}
        desc={
          sc.isBw
            ? "Set-weighted average added weight (kg) on top of bodyweight per session."
            : "Set-weighted average weight (kg) per session."
        }
        points={sc.weight}
        series="orange"
        empty={empty}
      />
      <LineChart
        key={`${shown}|2`}
        title={`Strength — ${label} (${sc.byTime ? "kg·s" : "kg"})`}
        desc={sc.desc}
        points={sc.strength}
        fmt={fmtCompact}
        series="purple"
        empty={empty}
      />
      <LineChart
        key={`${shown}|3`}
        title="Time by day"
        desc="Total timed workout duration summed across sessions logged on each calendar day."
        points={timeByDayPoints(flat)}
        fmt={fmtSecs}
        byTime
        empty={noSessions ?? "No timed workouts in the selected range."}
      />
      <LineChart
        key={`${shown}|4`}
        title="Average time by cycle"
        desc="Average timed session duration per cycle = total cycle time ÷ timed sessions in that cycle."
        points={cycleTimePoints(data, rangeStart(filter.range))}
        fmt={fmtSecs}
        byTime
        empty={noSessions ?? "No timed cycles in the selected range."}
        maxLabels={8}
      />

      <BlockTitle>Session history</BlockTitle>
      <Panel>
        <HistoryCalendar days={sessionDays(data)} onOpen={(id) => nav.openCycle(id)} />
      </Panel>
    </div>
  );
}
