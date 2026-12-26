import { useRef, useState, type PointerEvent } from "react";

import { DownIcon, UpIcon } from "@/components/icons";
import { BwPill, LevelPill, Panel, SWATCH } from "@/components/pills";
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
  Line,
  Pill,
  PlusIcon,
  TINTED,
} from "@/ui";

const GripIcon = () => (
  <Line>
    <line x1="5" y1="8" x2="19" y2="8" />
    <line x1="5" y1="12" x2="19" y2="12" />
    <line x1="5" y1="16" x2="19" y2="16" />
  </Line>
);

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

type DragState = {
  from: number;
  to: number;
  startY: number;
  shift: number;
  centers: number[];
};

const GAP_PX = 8;

/** Compact drag-to-reorder list for a day's exercises. Also supports ArrowUp / ArrowDown keys. */
function ReorderList({
  data,
  items,
  onMove,
}: {
  data: AppState;
  items: readonly DayItem[];
  onMove: (from: number, to: number) => void;
}) {
  const keys = itemKeys(items);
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
    <div role="list" aria-label="Reorder exercises" className="flex flex-col gap-2">
      {items.map((it, i) => {
        const key = keys[i];
        const x = libraryEx(data, it.ex);
        const active = shown?.from === i;
        const offset = offsetOf(i);
        const dose = doseText(it.sets, it.reps, x?.by);
        return (
          <div
            key={key}
            ref={(el) => {
              rowRefs.current[i] = el;
            }}
            role="listitem"
            tabIndex={0}
            aria-label={`${x?.name || "Unpicked exercise"}, position ${i + 1} of ${items.length}. Drag or press up and down arrows to move.`}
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
            className={`flex min-h-13 cursor-grab touch-none items-center gap-3 rounded-2xl bg-white px-4 py-2.5 select-none outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:bg-neutral-900 ${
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
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{x?.name || "Pick an exercise"}</p>
              {x && (
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <LevelPill levels={data.settings.levels} level={x.level} />
                  {dose && <span className="text-xs text-neutral-500">{dose}</span>}
                </div>
              )}
            </div>
            <span className="shrink-0 text-xs text-neutral-400 tabular-nums">{i + 1}</span>
          </div>
        );
      })}
    </div>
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
  const at = Math.max(
    0,
    draft.days.findIndex((d) => d.id === dayId),
  );
  const day = draft.days[at] ?? null;
  const firstEx = pickable(data)[0]?.id ?? "";
  const isReordering = reordering && (day?.items.length ?? 0) >= 2;

  const moveDay = (to: number) => {
    if (to < 0 || to >= draft.days.length) return;
    const days = [...draft.days];
    const [moved] = days.splice(at, 1);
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
          {isReordering ? (
            <ReorderList
              data={data}
              items={day.items}
              onMove={(from, to) => edit((d) => moveItem(d, day.id, from, to))}
            />
          ) : (
            (() => {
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
            })()
          )}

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

      <QuickExerciseDialog quick={quick} onQuick={onQuick} onCreate={onQuickCreate} />
    </div>
  );
}
