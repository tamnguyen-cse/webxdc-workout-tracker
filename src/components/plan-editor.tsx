import { ChoicePopover } from "@/components/choice-popover";
import { PILL, SWATCH } from "@/components/colours";
import { DownIcon, UpIcon } from "@/components/icons";
import { BwPill, LevelPill } from "@/components/pills";
import { Panel } from "@/components/record-page";
import { COLOURS, colourOf } from "@/lib/levels";
import { pickable } from "@/lib/library";
import { isTime } from "@/lib/migrations";
import { libraryEx } from "@/lib/model";
import {
  addDay,
  addItem,
  colourDay,
  dayLabel,
  itemKeys,
  moveItem,
  pickItem,
  removeDay,
  removeItem,
  renameDay,
  setItemField,
  type ItemField,
  type PlanDraft,
  type QuickDraft,
} from "@/lib/plans";
import type { AppState, Colour, DayItem } from "@/lib/types";
import { CloseIcon, PlusIcon, GlassButton, GlassTabs } from "@/ui";

const FIELD =
  "h-10 w-full min-w-0 rounded-xl bg-neutral-100 px-3 text-[16px] outline-none focus:ring-2 focus:ring-blue-500 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red-500 dark:bg-neutral-800";

const ICON_BTN =
  "grid size-10 shrink-0 place-items-center rounded-full text-neutral-500 hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10 [&_svg]:size-4";

type Props = {
  data: AppState;
  draft: PlanDraft;
  dayId: string | null;
  quick: QuickDraft | null;
  onDraft: (d: PlanDraft, dayId?: string | null) => void;
  /** Changes the draft from its latest value, so quick edits never overwrite each other. */
  edit: (change: (d: PlanDraft) => PlanDraft) => void;
  onDay: (dayId: string) => void;
  onQuick: (q: QuickDraft | null) => void;
  /** Creates the quick exercise in the library and adds it to the day. */
  onQuickCreate: () => void;
  /** Save adds a new version, or overwrites this one. */
  saveNote: string;
};

function ItemCard({
  data,
  it,
  at,
  count,
  onPick,
  onField,
  onMove,
  onRemove,
}: {
  data: AppState;
  it: DayItem;
  at: number;
  count: number;
  onPick: (ex: string) => void;
  onField: (field: ItemField, raw: string) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const x = libraryEx(data, it.ex);
  const active = !!x && !x.archived;
  const gone = !!it.ex && !active;
  const time = isTime(x);
  const bw = !!x?.bw;
  const choices = pickable(data);
  const fields: {
    field: ItemField;
    label: string;
    value: string;
    step: string;
    mode: "numeric" | "decimal";
  }[] = [
    {
      field: "sets",
      label: "Sets",
      value: it.sets ? String(it.sets) : "",
      step: "1",
      mode: "numeric",
    },
    {
      field: "reps",
      label: time ? "Time (s)" : "Reps",
      value: it.reps ? String(it.reps) : "",
      step: "1",
      mode: "numeric",
    },
    {
      field: "wt",
      label: bw ? "+ Weight (kg)" : "Weight (kg)",
      value: it.wt === undefined ? "" : String(it.wt),
      step: "0.5",
      mode: "decimal",
    },
  ];
  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <select
          aria-label="Exercise"
          aria-invalid={gone}
          value={active ? it.ex : ""}
          onChange={(e) => onPick(e.target.value)}
          className={`${FIELD} flex-1 font-medium`}
        >
          {!active && (
            <option value="">
              {choices.length ? "— pick an exercise —" : "— add exercises in the Workout tab —"}
            </option>
          )}
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Move up"
          className={ICON_BTN}
          disabled={at === 0}
          onClick={() => onMove(at - 1)}
        >
          <UpIcon />
        </button>
        <button
          type="button"
          aria-label="Move down"
          className={ICON_BTN}
          disabled={at === count - 1}
          onClick={() => onMove(at + 1)}
        >
          <DownIcon />
        </button>
        <button
          type="button"
          aria-label="Remove from this day"
          title="Remove from this day (the exercise itself stays in Workout)"
          className={ICON_BTN}
          onClick={onRemove}
        >
          <CloseIcon />
        </button>
      </div>
      {gone && (
        <p className="text-sm text-red-600 dark:text-red-400">
          {x ? `“${x.name}” is archived.` : "This exercise is not in the library."} Pick another
          one, or remove this row.
        </p>
      )}
      {x && (
        <div className="flex flex-wrap gap-1.5">
          <LevelPill levels={data.settings.levels} level={x.level} />
          <BwPill bw={x.bw} />
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        {fields.map((f) => (
          <label key={f.field} className="flex min-w-0 flex-col gap-1 text-xs text-neutral-500">
            {f.label}
            <input
              type="number"
              min={f.field === "wt" ? 0 : 1}
              step={f.step}
              inputMode={f.mode}
              value={f.value}
              onChange={(e) => onField(f.field, e.target.value)}
              className={FIELD}
            />
          </label>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-xs text-neutral-500">
        Notes
        <input
          type="text"
          value={it.notes ?? ""}
          placeholder={x?.notes || "Notes…"}
          onChange={(e) => onField("notes", e.target.value)}
          className={FIELD}
        />
      </label>
    </Panel>
  );
}

function QuickExercise({
  quick,
  onQuick,
  onCreate,
}: {
  quick: QuickDraft;
  onQuick: (q: QuickDraft | null) => void;
  onCreate: () => void;
}) {
  return (
    <Panel className="flex flex-col gap-3">
      <span className="font-semibold">New exercise</span>
      <label className="flex flex-col gap-1 text-xs text-neutral-500">
        Name
        <input
          autoFocus
          value={quick.name}
          placeholder="e.g. Ring Face Pulls"
          onChange={(e) => onQuick({ ...quick, name: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && onCreate()}
          className={FIELD}
        />
      </label>
      <GlassTabs
        aria-label="Type"
        value={quick.bw ? "bw" : "wt"}
        onValueChange={(v) => onQuick({ ...quick, bw: v === "bw" })}
        options={[
          { value: "bw", label: "Bodyweight" },
          { value: "wt", label: "Weights" },
        ]}
      />
      <label className="flex flex-col gap-1 text-xs text-neutral-500">
        Note
        <textarea
          rows={2}
          value={quick.notes}
          placeholder="Ring height, cues…"
          onChange={(e) => onQuick({ ...quick, notes: e.target.value })}
          className="w-full rounded-xl bg-neutral-100 p-3 text-[16px] outline-none focus:ring-2 focus:ring-blue-500 dark:bg-neutral-800"
        />
      </label>
      <div className="flex justify-end gap-2">
        <GlassButton onClick={() => onQuick(null)}>Cancel</GlassButton>
        <GlassButton material="tinted" className="bg-blue-600 text-white" onClick={onCreate}>
          Create & Add
        </GlassButton>
      </div>
    </Panel>
  );
}

/** The plan editor's body: the days as chips, then the chosen day's exercises. */
export function PlanEditorBody({
  data,
  draft,
  dayId,
  quick,
  onDraft,
  edit,
  onDay,
  onQuick,
  onQuickCreate,
  saveNote,
}: Props) {
  const at = Math.max(
    0,
    draft.days.findIndex((d) => d.id === dayId),
  );
  const day = draft.days[at] ?? null;
  const firstEx = pickable(data)[0]?.id ?? "";

  const moveDay = (to: number) => {
    if (to < 0 || to >= draft.days.length) return;
    const days = [...draft.days];
    const [moved] = days.splice(at, 1);
    days.splice(to, 0, moved);
    onDraft({ ...draft, days });
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-neutral-500">
        {saveNote} Back discards them. Days list exercises from the Workout library; set each one’s
        sets, target and weight (kg) here, and leave notes blank to use the Workout note.
      </p>

      <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1">
        {draft.days.map((d) => {
          const on = d.id === day?.id;
          return (
            <button
              key={d.id}
              type="button"
              aria-pressed={on}
              onClick={() => {
                onQuick(null);
                onDay(d.id);
              }}
              className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap ${
                on
                  ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                  : "bg-white dark:bg-neutral-900"
              }`}
            >
              <span aria-hidden className={`size-2.5 rounded-full ${SWATCH[colourOf(d.color)]}`} />
              {dayLabel(d)}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            const next = addDay(draft);
            onQuick(null);
            onDraft(next, next.days[next.days.length - 1].id);
          }}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap text-blue-600 dark:text-blue-400 [&_svg]:size-4"
        >
          <PlusIcon /> Add day
        </button>
      </div>

      {!day ? (
        <p className="rounded-2xl bg-white p-4 text-sm text-neutral-500 dark:bg-neutral-900">
          No days yet: add one with Add day.
        </p>
      ) : (
        <>
          <div className="flex items-center gap-1">
            <input
              aria-label="Day name"
              placeholder="Day name"
              value={day.name}
              onChange={(e) => edit((d) => renameDay(d, day.id, e.target.value))}
              className={`${FIELD} flex-1 bg-white font-semibold dark:bg-neutral-900`}
            />
            <ChoicePopover
              title="Day colour"
              value={colourOf(day.color)}
              options={COLOURS.map((c) => ({
                value: c,
                // The colour marks the day, so each choice shows the day's own pill in it.
                label: (
                  <span
                    aria-label={c}
                    className={`truncate rounded-full px-2.5 py-0.5 text-xs font-semibold ${PILL[c]}`}
                  >
                    {dayLabel(day)}
                  </span>
                ),
              }))}
              onChange={(c) => edit((d) => colourDay(d, day.id, c as Colour))}
            />
            <button
              type="button"
              aria-label="Move this day left"
              className={ICON_BTN}
              disabled={at === 0}
              onClick={() => moveDay(at - 1)}
            >
              <span className="-rotate-90">
                <UpIcon />
              </span>
            </button>
            <button
              type="button"
              aria-label="Move this day right"
              className={ICON_BTN}
              disabled={at === draft.days.length - 1}
              onClick={() => moveDay(at + 1)}
            >
              <span className="-rotate-90">
                <DownIcon />
              </span>
            </button>
            <button
              type="button"
              aria-label="Delete day"
              title="Delete day"
              className={ICON_BTN}
              onClick={() => {
                const next = removeDay(draft, day.id);
                onQuick(null);
                onDraft(next, next.days[Math.min(at, next.days.length - 1)]?.id ?? null);
              }}
            >
              <CloseIcon />
            </button>
          </div>

          {!day.items.length && (
            <p className="rounded-2xl bg-white p-4 text-sm text-neutral-500 dark:bg-neutral-900">
              No exercises in this day yet.
            </p>
          )}
          {(() => {
            const keys = itemKeys(day.items);
            return day.items.map((it, i) => (
              <ItemCard
                key={keys[i]}
                data={data}
                it={it}
                at={i}
                count={day.items.length}
                onPick={(ex) => edit((d) => pickItem(d, day.id, i, ex))}
                onField={(field, raw) => edit((d) => setItemField(d, day.id, i, field, raw))}
                onMove={(to) => edit((d) => moveItem(d, day.id, i, to))}
                onRemove={() => edit((d) => removeItem(d, day.id, i))}
              />
            ));
          })()}

          {quick ? (
            <QuickExercise quick={quick} onQuick={onQuick} onCreate={onQuickCreate} />
          ) : (
            <div className="flex flex-wrap gap-2">
              <GlassButton
                icon={<PlusIcon />}
                iconPosition="start"
                onClick={() => edit((d) => addItem(d, day.id, firstEx))}
              >
                Add exercise
              </GlassButton>
              <GlassButton
                icon={<PlusIcon />}
                iconPosition="start"
                onClick={() => onQuick({ name: "", bw: false, notes: "" })}
              >
                New exercise
              </GlassButton>
            </div>
          )}
        </>
      )}
    </div>
  );
}
