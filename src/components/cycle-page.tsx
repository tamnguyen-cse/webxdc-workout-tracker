import { DayHeading } from "@/components/plan-page";
import { DurTag, LoadIcon, Pill } from "@/components/pills";
import { Panel, Prop } from "@/components/record-page";
import { orderedEntries, orderedSessions } from "@/lib/cycles";
import { entryText } from "@/lib/history";
import { entryEx, isTime } from "@/lib/migrations";
import { durOf, exById, exName, itemLoad, tplById, volText } from "@/lib/model";
import type { AppState, Cycle } from "@/lib/types";
import { plural } from "@/lib/units";

export const StatusPill = ({ c }: { c: Cycle }) =>
  c.done ? <Pill color="gray">Done {c.done}</Pill> : <Pill color="blue">In progress</Pill>;

/** The read-only page of a cycle: its details, then every logged session by day. */
export function CycleBody({ data, c }: { data: AppState; c: Cycle }) {
  const t = tplById(data, c.templateId ?? "");
  const ss = orderedSessions(c);
  const last = c.sessions
    .map((s) => s.date)
    .sort()
    .at(-1);
  return (
    <>
      {c.done && !c.archived && (
        <p className="mb-3 rounded-2xl bg-white p-3 text-sm text-neutral-500 dark:bg-neutral-900">
          Done {c.done}. Read-only: reopen it to log sessions or edit it.
        </p>
      )}
      <Panel>
        <Prop label="Plan">{`${t ? t.name : "deleted plan"} v${c.templateV ?? "?"}`}</Prop>
        <Prop label="Created">{c.created}</Prop>
        <Prop label="Status">
          <StatusPill c={c} />
        </Prop>
        <Prop label="Days">{c.days.map((d) => d.name).join(", ")}</Prop>
        <Prop label="Sessions">
          {ss.length > 0 && (
            <>
              {`${plural(ss.length, "session")} · ${volText(data, ss)} total`}
              <DurTag text={durOf(ss)} />
            </>
          )}
        </Prop>
        <Prop label="Last session">{last}</Prop>
      </Panel>
      {!ss.length && <p className="mt-4 text-sm text-neutral-500">No sessions logged yet.</p>}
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
                        <span className="font-medium">{exName(data, exId, en.name)}</span>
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
