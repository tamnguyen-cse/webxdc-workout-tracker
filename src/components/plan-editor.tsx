import { useState } from "react";

import { BwPill, LevelPill, Panel, SWATCH } from "@/components/pills";
import { GripIcon, ReorderList } from "@/components/reorder-list";
import { colourOf } from "@/lib/levels";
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
import type { AppState, DayItem } from "@/lib/types";
import { doseText, plural } from "@/lib/units";
import {
  CloseIcon,
  ColourPicker,
  FIELD,
  FieldError,
  FormDialog,
  GlassButton,
  GlassSelect,
  GlassTabs,
  InfoDialog,
  Pill,
  PlusIcon,
  TINTED,
} from "@/ui";

const ICON_BTN =
  "grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-neutral-500 hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10 [&_svg]:size-4";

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
  /** Validation error from Save. */
  error?: string;
};

function ItemCard({
  data,
  it,
  onPick,
  onField,
  onRemove,
}: {
  data: AppState;
  it: DayItem;
  onPick: (ex: string) => void;
  onField: (field: ItemField, raw: string) => void;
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
  }[] = [
    { field: "sets", label: "Sets", value: it.sets ? String(it.sets) : "" },
    { field: "reps", label: time ? "Time (s)" : "Reps", value: it.reps ? String(it.reps) : "" },
    {
      field: "wt",
      label: bw ? "+ Weight (kg)" : "Weight (kg)",
      value: it.wt === undefined ? "" : String(it.wt),
    },
  ];
  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <GlassSelect
            search="Search exercises…"
            label={<span className="sr-only">Exercise</span>}
            placeholder={choices.length ? "Pick an exercise" : "Add exercises in the Workout tab"}
            className="w-full"
            value={active ? it.ex : null}
            onValueChange={(v) => v && onPick(v)}
            options={choices.map((c) => ({ value: c.id, label: c.name }))}
          />
        </div>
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
        <FieldError>
          {x ? `“${x.name}” is archived.` : "This exercise is not in the library."} Pick another
          one, or remove this row.
        </FieldError>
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
              type="text"
              inputMode="decimal"
              value={f.value}
              onChange={(e) => onField(f.field, e.target.value)}
              className={`w-full text-right tabular-nums ${FIELD}`}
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
          className={`w-full ${FIELD}`}
        />
      </label>
    </Panel>
  );
}

function QuickExerciseDialog({
  quick,
  onQuick,
  onCreate,
}: {
  quick: QuickDraft | null;
  onQuick: (q: QuickDraft | null) => void;
  onCreate: () => void;
}) {
  const [nameError, setNameError] = useState("");
  const dirty = !!(quick && (quick.name.trim() || quick.notes.trim() || quick.bw));

  const save = () => {
    if (!quick) return;
    if (!quick.name.trim()) {
      setNameError("Give the exercise a name first.");
      return;
    }
    setNameError("");
    onCreate();
  };

  return (
    <FormDialog
      open={quick !== null}
      title="New exercise"
      dirty={dirty}
      saveLabel="Create & add"
      onClose={() => {
        setNameError("");
        onQuick(null);
      }}
      onSave={save}
    >
      <label className="flex flex-col gap-1 text-xs text-neutral-500">
        Name
        <input
          aria-invalid={nameError ? true : undefined}
          value={quick?.name ?? ""}
          placeholder="e.g. Ring Face Pulls"
          onChange={(e) => {
            if (nameError) setNameError("");
            if (quick) onQuick({ ...quick, name: e.target.value });
          }}
          className={`w-full ${FIELD}`}
        />
      </label>
      {nameError && <FieldError>{nameError}</FieldError>}
      <GlassTabs
        aria-label="Type"
        value={quick?.bw ? "bw" : "wt"}
        onValueChange={(v) => quick && onQuick({ ...quick, bw: v === "bw" })}
        options={[
          { value: "bw", label: "Bodyweight" },
          { value: "wt", label: "Weights" },
        ]}
      />
      <label className="flex flex-col gap-1 text-xs text-neutral-500">
        Notes
        <textarea
          rows={3}
          value={quick?.notes ?? ""}
          placeholder="Add notes…"
          onChange={(e) => quick && onQuick({ ...quick, notes: e.target.value })}
          className="w-full rounded-xl bg-current/8 p-3 text-[16px] outline-none placeholder:text-current/50 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[#3291FF]"
        />
      </label>
    </FormDialog>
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
  error,
}: Props) {
  const [colourOpen, setColourOpen] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [reorderingDays, setReorderingDays] = useState(false);
  const at = Math.max(
    0,
    draft.days.findIndex((d) => d.id === dayId),
  );
  const day = draft.days[at] ?? null;
  const firstEx = pickable(data)[0]?.id ?? "";
  const isReordering = reordering && (day?.items.length ?? 0) >= 2;

  const moveDay = (from: number, to: number) => {
    if (to < 0 || to >= draft.days.length || from === to) return;
    const days = [...draft.days];
    const [moved] = days.splice(from, 1);
    days.splice(to, 0, moved);
    onDraft({ ...draft, days });
  };

  return (
    <div className="flex flex-col gap-3">
      {error && <FieldError>{error}</FieldError>}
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
                setReordering(false);
                onQuick(null);
                onDay(d.id);
              }}
              className={`flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap ${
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
            setReordering(false);
            onQuick(null);
            onDraft(next, next.days[next.days.length - 1].id);
          }}
          className="flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap text-blue-600 dark:text-blue-400 [&_svg]:size-4"
        >
          <PlusIcon /> Add day
        </button>
        {draft.days.length >= 2 && (
          <button
            type="button"
            aria-label="Reorder days"
            onClick={() => setReorderingDays(true)}
            className="flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10 [&_svg]:size-4"
          >
            <GripIcon /> Reorder
          </button>
        )}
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
              className={`min-w-0 flex-1 bg-white font-semibold dark:bg-neutral-900 ${FIELD}`}
            />
            <button
              type="button"
              aria-label={`Day colour: ${colourOf(day.color)}. Change`}
              onClick={() => setColourOpen(true)}
              className="flex min-h-11 shrink-0 cursor-pointer items-center rounded-xl px-1 outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[#3291FF]"
            >
              <Pill colour={colourOf(day.color)}>Color</Pill>
            </button>
            <button
              type="button"
              aria-label="Delete day"
              title="Delete day"
              className={ICON_BTN}
              onClick={() => {
                const next = removeDay(draft, day.id);
                setReordering(false);
                onQuick(null);
                onDraft(next, next.days[Math.min(at, next.days.length - 1)]?.id ?? null);
              }}
            >
              <CloseIcon />
            </button>
          </div>

          {day.items.length >= 2 && (
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                {isReordering ? "Drag to reorder" : plural(day.items.length, "exercise")}
              </span>
              <GlassButton
                size="sm"
                material="tinted"
                className={isReordering ? "bg-[#0088ff] text-white" : TINTED}
                onClick={() => setReordering((v) => !v)}
              >
                {isReordering ? "Done" : "Reorder"}
              </GlassButton>
            </div>
          )}

          {!day.items.length && (
            <p className="rounded-2xl bg-white p-4 text-sm text-neutral-500 dark:bg-neutral-900">
              No exercises in this day yet.
            </p>
          )}
          {isReordering
            ? (() => {
                const keys = itemKeys(day.items);
                return (
                  <ReorderList
                    label="Reorder exercises"
                    items={day.items}
                    keyOf={(_it, i) => keys[i]}
                    labelOf={(it) => libraryEx(data, it.ex)?.name || "Unpicked exercise"}
                    onMove={(from, to) => edit((d) => moveItem(d, day.id, from, to))}
                  >
                    {(it) => {
                      const x = libraryEx(data, it.ex);
                      const dose = doseText(it.sets, it.reps, x?.by);
                      return (
                        <>
                          <p className="truncate font-semibold">{x?.name || "Pick an exercise"}</p>
                          {x && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <LevelPill levels={data.settings.levels} level={x.level} />
                              {dose && <span className="text-xs text-neutral-500">{dose}</span>}
                            </div>
                          )}
                        </>
                      );
                    }}
                  </ReorderList>
                );
              })()
            : (() => {
                const keys = itemKeys(day.items);
                return day.items.map((it, i) => (
                  <ItemCard
                    key={keys[i]}
                    data={data}
                    it={it}
                    onPick={(ex) => edit((d) => pickItem(d, day.id, i, ex))}
                    onField={(field, raw) => edit((d) => setItemField(d, day.id, i, field, raw))}
                    onRemove={() => edit((d) => removeItem(d, day.id, i))}
                  />
                ));
              })()}

          {!isReordering && (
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

          <InfoDialog open={colourOpen} title="Day colour" onClose={() => setColourOpen(false)}>
            <ColourPicker
              value={colourOf(day.color)}
              onChange={(c) => edit((d) => colourDay(d, day.id, c))}
            />
          </InfoDialog>
        </>
      )}

      <InfoDialog
        open={reorderingDays && draft.days.length >= 2}
        title="Reorder days"
        onClose={() => setReorderingDays(false)}
      >
        <p className="text-sm opacity-70">Drag a day to change its order.</p>
        <ReorderList
          label="Reorder days"
          items={draft.days}
          keyOf={(d) => d.id}
          labelOf={(d) => dayLabel(d)}
          onMove={moveDay}
        >
          {(d) => (
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className={`size-2.5 shrink-0 rounded-full ${SWATCH[colourOf(d.color)]}`}
              />
              <span className="truncate font-semibold">{dayLabel(d)}</span>
              <span className="ml-auto shrink-0 text-xs text-neutral-500">
                {plural(d.items.length, "exercise")}
              </span>
            </div>
          )}
        </ReorderList>
      </InfoDialog>

      <QuickExerciseDialog quick={quick} onQuick={onQuick} onCreate={onQuickCreate} />
    </div>
  );
}
