import { DayHeading } from "@/components/plan-page";
import { DurTag, LoadIcon, Panel, Pill } from "@/components/pills";
import { daySession, orderedEntries, orderedSessions } from "@/lib/cycles";
import { entryText } from "@/lib/history";
import { entryEx, isTime } from "@/lib/migrations";
import { durOf, exById, exName, itemLoad, tplById, volText } from "@/lib/model";
import type { AppState, Cycle } from "@/lib/types";
import { plural } from "@/lib/units";
import { GlassButton, Row, Rows } from "@/ui";

export const StatusPill = ({ c }: { c: Cycle }) =>
  c.done ? <Pill color="gray">Done {c.done}</Pill> : <Pill color="blue">In progress</Pill>;

/** The read-only page of a cycle: its details, then every logged session by day. */
export function CycleBody({
  data,
  c,
  onMarkDone,
}: {
  data: AppState;
  c: Cycle;
  onMarkDone?: () => void;
}) {
  const t = tplById(data, c.templateId ?? "");
  const ss = orderedSessions(c);
  const last = c.sessions
    .map((s) => s.date)
    .sort()
    .at(-1);
  const allLogged =
    !c.done && !c.archived && c.days.length > 0 && c.days.every((d) => !!daySession(c, d.id));
  return (
    <>
      {c.done && !c.archived && (
        <p className="rounded-2xl bg-white p-3 text-sm text-neutral-500 dark:bg-neutral-900">
          Done {c.done}. Read-only: reopen it to log sessions or edit it.
        </p>
      )}
      <Rows>
        <Row label="Plan">{`${t ? t.name : "deleted plan"} v${c.templateV ?? "?"}`}</Row>
        <Row label="Created">{c.created}</Row>
        <Row label="Status">
          <StatusPill c={c} />
        </Row>
        <Row label="Days">{c.days.map((d) => d.name).join(", ")}</Row>
        <Row label="Sessions">
          {ss.length > 0 && (
            <>
              {`${plural(ss.length, "session")} · ${volText(data, ss)} total`}
              <DurTag text={durOf(ss)} />
            </>
          )}
        </Row>
        <Row label="Last session">{last}</Row>
      </Rows>
      {allLogged && onMarkDone && (
        <div className="flex flex-col gap-3 rounded-2xl bg-blue-500/10 p-4 dark:bg-blue-400/10">
          <p className="text-sm text-neutral-700 dark:text-neutral-200">
            All {plural(c.days.length, "day")} logged. Ready to mark this cycle done?
          </p>
          <GlassButton
            material="tinted"
            className="w-full bg-[#0088ff] text-white"
            onClick={onMarkDone}
          >
            Mark done
          </GlassButton>
        </div>
      )}
      {!ss.length && <p className="text-sm text-neutral-500">No sessions logged yet.</p>}
      {ss.map((s) => {
        const day = c.days.find((d) => d.id === s.dayId);
        return (
          <section key={`${s.dayId}-${s.date}`}>
            <DayHeading
              day={day ?? { name: "?", color: "gray" }}
              note={[s.date, volText(data, s), durOf(s)].filter(Boolean).join(" · ")}
            />
            <Panel className="!py-1">
              {orderedEntries(day, s.entries).map(([slot, en]) => {
                const exId = entryEx(slot, en);
                const x = exById(data, exId);
                const text = entryText(en, isTime(x), x);
                if (!text) return null;
                return (
                  <div
                    key={slot}
                    className={`border-b border-black/5 py-2 last:border-0 dark:border-white/10 ${en.skip ? "opacity-60" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <LoadIcon bw={itemLoad(en, x).bw} />
                        <span className="font-medium">{exName(data, exId)}</span>
                      </span>
                      <span className="shrink-0 text-right text-sm tabular-nums">{text}</span>
                    </div>
                    {en.note && <p className="mt-0.5 text-sm text-neutral-500">{en.note}</p>}
                  </div>
                );
              })}
            </Panel>
          </section>
        );
      })}
    </>
  );
}
