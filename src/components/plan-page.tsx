import { LevelPill, LoadIcon, Panel, SWATCH, VideoLink } from "@/components/pills";
import { colourOf } from "@/lib/levels";
import { curV, dayItems, defaultTpl, exById, exCount, itemLoad, loadText } from "@/lib/model";
import { cyclesFrom, itemKeys } from "@/lib/plans";
import type { AppState, Day, Template } from "@/lib/types";
import { doseText, plural } from "@/lib/units";
import { GlassSelect, Row, Rows } from "@/ui";

/** A day's heading: its colour, its name, and a note on the right. */
export function DayHeading({ day, note }: { day: Pick<Day, "name" | "color">; note: string }) {
  return (
    <h3 className="mt-2 mb-2 flex items-center justify-between gap-2 px-1 text-xs font-semibold tracking-wide text-neutral-500">
      <span className="flex items-center gap-2 text-sm font-semibold text-neutral-900 dark:text-white">
        <span aria-hidden className={`size-3 rounded-full ${SWATCH[colourOf(day.color)]}`} />
        {day.name}
      </span>
      <span className="font-normal">{note}</span>
    </h3>
  );
}

/** The read-only page of a plan, showing version `ver`. */
export function PlanBody({
  data,
  t,
  ver,
  onVersion,
}: {
  data: AppState;
  t: Template;
  ver: number;
  onVersion: (v: number) => void;
}) {
  const v = t.versions.find((x) => x.v === ver) ?? curV(t);
  const current = curV(t).v;
  const days = v.days.map((day) => ({ ...day, items: dayItems(data, day) }));
  const cycles = cyclesFrom(data, t.id);
  return (
    <>
      <Rows>
        <Row label="Default">{defaultTpl(data)?.id === t.id ? "★ Default plan" : "No"}</Row>
        <Row label="Version">
          {t.versions.length > 1 ? (
            <GlassSelect
              label={<span className="sr-only">Version</span>}
              value={String(v.v)}
              onValueChange={(x) => x && onVersion(Number(x))}
              options={t.versions.map((x) => ({
                value: String(x.v),
                label: `v${x.v} · ${x.updated}${x.v === current ? " · current" : ""}`,
              }))}
            />
          ) : (
            `v${v.v}`
          )}
        </Row>
        <Row label="Updated">{v.updated}</Row>
        <Row label="Content">
          {`${plural(days.length, "day")} · ${plural(exCount(data, days), "exercise")}`}
        </Row>
        <Row label="Cycles">{cycles ? plural(cycles, "cycle") : ""}</Row>
      </Rows>
      {days.map((day) => (
        <section key={day.id}>
          <DayHeading day={day} note={plural(day.items.length, "exercise")} />
          {!day.items.length ? (
            <p className="text-sm text-neutral-500">No exercises.</p>
          ) : (
            <Panel className="!py-1">
              {day.items.map((it, i) => {
                const keys = itemKeys(day.items);
                const x = exById(data, it.ex);
                const notes = it.notes || x?.notes || "";
                const load = loadText(itemLoad(it, x));
                return (
                  <div
                    key={keys[i]}
                    className="flex gap-3 border-b border-black/5 py-2.5 last:border-0 dark:border-white/10"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <LevelPill levels={data.settings.levels} level={x?.level} />
                        <span title={x?.bw ? "Bodyweight exercise" : "External weight only"}>
                          <LoadIcon bw={x?.bw} />
                        </span>
                        <span className="font-medium">{x ? x.name : "(removed from library)"}</span>
                        <VideoLink url={x?.video} label="▶" />
                      </div>
                      {notes && <p className="mt-0.5 text-sm text-neutral-500">{notes}</p>}
                    </div>
                    <div className="shrink-0 text-right text-sm">
                      {doseText(it.sets, it.reps, x?.by)}
                      {load && <div className="text-neutral-500">{load}</div>}
                    </div>
                  </div>
                );
              })}
            </Panel>
          )}
        </section>
      ))}
    </>
  );
}
