import { useState } from "react";

import { PauseIcon, PlayIcon, ResetIcon } from "@/components/icons";
import {
  DurTag,
  LevelPill,
  LoadIcon,
  Panel,
  Pill,
  SWATCH,
  TimerMark,
  VideoLink,
} from "@/components/pills";
import { GripIcon, ReorderList } from "@/components/reorder-list";
import { useWorkoutTimer } from "@/components/workout-timer";
import {
  addSet,
  daySession,
  lastDayLog,
  orderedSessions,
  planLine,
  removeSet,
  setNote,
  setSkip,
  setWeight,
  typeSet,
  type CycleDraft,
  type DayDraft,
} from "@/lib/cycles";
import { calcClean, clockText } from "@/lib/formula";
import { colourOf } from "@/lib/levels";
import { isTime, slotOf } from "@/lib/migrations";
import { dayName, durOf, exById, exName, tplById, volText } from "@/lib/model";
import {
  clockFace,
  commitsTypedTime,
  isTimerDay,
  parseDur,
  timerSecs,
  type Clock,
  type Timer,
} from "@/lib/timer";
import type { AppState, Cycle, Entry } from "@/lib/types";
import { plural } from "@/lib/units";
import {
  BlockTitle,
  Checkbox,
  CloseIcon,
  FIELD,
  FieldError,
  GlassButton,
  InfoDialog,
  Row,
  Rows,
  TINTED,
  choose,
} from "@/ui";

const ICON_BTN =
  "grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-neutral-500 hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10 [&_svg]:size-4";

/** The clock of a day: the running timer when it is this day's, else a typed time, else the saved one. */
export function dayClock(
  c: Cycle,
  dayId: string,
  day: DayDraft | undefined,
  timer: ReturnType<typeof useWorkoutTimer>["timer"],
): Clock {
  if (timer && isTimerDay(timer, c.id, dayId)) return timer;
  if (day?.dur !== undefined) return { secs: day.dur, since: null };
  return { secs: Number(daySession(c, dayId)?.dur) || 0, since: null };
}

/** Local stopwatch controls for an unsaved cycle draft (not persisted until Save). */
export type LocalTimer = {
  timer: Timer | null;
  now: number;
  start: (cycleId: string, dayId: string, secs: number) => void;
  toggle: () => void;
  setPaused: (cycleId: string, dayId: string, secs: number) => void;
  clear: () => void;
};

/* The day's stopwatch: a time field (typed as m:ss, h:mm:ss or minutes while paused), Start /
   Pause and reset. Only one timer runs in the app; starting another day asks first. */
function TimerRow({
  c,
  dayId,
  day,
  localTimer,
  onDay,
}: {
  c: Cycle;
  dayId: string;
  day: DayDraft;
  localTimer?: LocalTimer;
  /** Changes the day's draft from its latest value. */
  onDay: (change: (d: DayDraft) => DayDraft) => void;
}) {
  const appTimer = useWorkoutTimer();
  const ctrl = localTimer ?? appTimer;
  const mine = isTimerDay(ctrl.timer, c.id, dayId);
  const clock = dayClock(c, dayId, day, ctrl.timer);
  const run = !!clock.since;
  const secs = timerSecs(clock, ctrl.now);
  const face = clockFace(secs);
  const [typing, setTyping] = useState<string | null>(null);
  const text = typing ?? face;

  const typed = () => {
    if (run) return;
    setTyping(null);
    const n = parseDur(text);
    if (Number.isNaN(n)) return;
    if (mine) {
      ctrl.setPaused(c.id, dayId, n);
      if (n <= 0) onDay((d) => ({ ...d, dur: 0, dirty: true }));
    } else onDay((d) => ({ ...d, dur: n, dirty: true }));
  };

  const go = async () => {
    if (mine) return ctrl.toggle();
    let from = clock.secs;
    if (appTimer.act) {
      const where = `${appTimer.act.c.name} · ${appTimer.act.day.name} (${clockFace(timerSecs(appTimer.act.timer, Date.now()))})`;
      const pick = await choose({
        title: "Move the running time here?",
        message: `The timer is on ${where}. Only one workout timer runs at a time.`,
        answers: [
          { value: "fresh", label: `Start at ${clockFace(from)}` },
          { value: "move", label: "Move time here", main: true },
        ],
      });
      if (!pick) return;
      if (pick === "move") from = timerSecs(appTimer.act.timer, Date.now());
      if (localTimer) appTimer.clear();
    }
    onDay(({ dur: _typed, ...rest }) => rest);
    ctrl.start(c.id, dayId, from);
  };

  const other =
    appTimer.act && !mine
      ? `${appTimer.act.c.id === c.id ? "" : `${appTimer.act.c.name} · `}${appTimer.act.day.name}`
      : "";
  return (
    <span className="flex flex-wrap items-center justify-end gap-2">
      <input
        aria-label="Workout time"
        inputMode="tel"
        autoComplete="off"
        spellCheck={false}
        readOnly={run}
        title={run ? undefined : "Type m:ss, h:mm:ss or minutes"}
        value={text}
        onChange={(e) => setTyping(e.target.value)}
        onBlur={() => typing !== null && typed()}
        onKeyDown={(e) => commitsTypedTime(e.key, run, typing) && typed()}
        className={`w-24 text-right tabular-nums ${FIELD}`}
      />
      <GlassButton
        material="tinted"
        className={
          run
            ? "bg-white text-neutral-900 dark:bg-neutral-700 dark:text-white"
            : "bg-[#0088ff] text-white"
        }
        icon={run ? <PauseIcon /> : <PlayIcon />}
        iconPosition="start"
        onClick={() => void go()}
      >
        {run ? "Pause" : secs ? "Resume" : "Start"}
      </GlassButton>
      <button
        type="button"
        aria-label="Reset the timer to 0:00"
        title="Reset the timer to 0:00"
        disabled={!secs && !run}
        className={ICON_BTN}
        onClick={() => {
          if (mine) ctrl.clear();
          onDay((d) => ({ ...d, dur: 0, dirty: true }));
        }}
      >
        <ResetIcon />
      </button>
      {other && <span className="text-sm text-neutral-500">Active on {other}</span>}
    </span>
  );
}

/* Every set is a formula field: reps (16+2, 3x5) or seconds (45, 60+30, 1:30 from a keyboard).
   The phone pad ("tel") has digits, + and *, and no letters. */
function SetField({
  en,
  i,
  clock,
  bad,
  onType,
}: {
  en: Entry;
  i: number;
  clock: boolean;
  bad: string | undefined;
  onType: (text: string) => void;
}) {
  const v = en.sets[i];
  const shown =
    en.expr?.[`sets.${i}`] ||
    (v === "" ? "" : clock && typeof v === "number" ? clockText(v) : String(v));
  return (
    <input
      type="text"
      inputMode="tel"
      autoComplete="off"
      spellCheck={false}
      enterKeyHint="done"
      aria-label={`Set ${i + 1} ${clock ? "seconds" : "reps"}`}
      aria-invalid={bad !== undefined}
      placeholder={`set ${i + 1}${clock ? " (s)" : ""}`}
      defaultValue={bad ?? shown}
      onInput={(e) => {
        const el = e.currentTarget;
        const clean = calcClean(el.value, clock);
        if (clean !== el.value) {
          const pos = (el.selectionStart ?? 0) - (el.value.length - clean.length);
          el.value = clean;
          el.setSelectionRange(Math.max(0, pos), Math.max(0, pos));
        }
        onType(el.value);
      }}
      className={`w-[4.5rem] text-center tabular-nums ${FIELD}`}
    />
  );
}

/* The session date: a native date field, kept for its picker and its accessibility, drawn
   under a face that shows the date as YYYY-MM-DD like every other date in the app (the native
   field shows the device's locale format). */
function DateField({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  return (
    <span
      className={`relative inline-flex w-40 items-center tabular-nums focus-within:outline-2 focus-within:outline-solid focus-within:outline-[#3291FF] ${FIELD}`}
    >
      {value || <span className="text-neutral-400">Pick a date</span>}
      <input
        type="date"
        aria-label="Session date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            // A browser that refuses (no picker, or a sandboxed frame) keeps the field's own tap.
          }
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </span>
  );
}

type ChipsProps = {
  c: Cycle;
  dayId: string | null;
  timer: ReturnType<typeof useWorkoutTimer>["timer"];
  onPickDay: (dayId: string) => void;
  onReorderDays: () => void;
};

/* The cycle's days as chips. The row scrolls sideways under a fade at its end, so a chip cut
   there reads as more to come; the Reorder button stays outside it when there are 2+ days. */
function DayChips({ c, dayId, timer, onPickDay, onReorderDays }: ChipsProps) {
  return (
    <div className="flex items-center gap-1">
      <div className="relative -ml-4 min-w-0 flex-1">
        <div className="flex scroll-px-4 items-center gap-2 overflow-x-auto pr-8 pb-1 pl-4">
          {c.days.map((d) => {
            const on = d.id === dayId;
            return (
              <button
                key={d.id}
                type="button"
                aria-pressed={on}
                onClick={() => onPickDay(d.id)}
                className={`flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap ${
                  on
                    ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                    : "bg-white dark:bg-neutral-900"
                }`}
              >
                <span
                  aria-hidden
                  className={`size-2.5 rounded-full ${SWATCH[colourOf(d.color)]}`}
                />
                {d.name}
                {daySession(c, d.id) && <span aria-label="logged">✓</span>}
                {isTimerDay(timer, c.id, d.id) && <TimerMark />}
              </button>
            );
          })}
        </div>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-neutral-100 dark:from-neutral-950"
        />
      </div>
      {c.days.length >= 2 && (
        <button
          type="button"
          aria-label="Reorder days"
          title="Reorder days"
          className={ICON_BTN}
          onClick={onReorderDays}
        >
          <GripIcon />
        </button>
      )}
    </div>
  );
}

type EntryProps = {
  data: AppState;
  item: Cycle["days"][number]["items"][number];
  en: Entry;
  slot: string;
  ds: DayDraft;
  editDay: (change: (d: DayDraft) => DayDraft) => void;
};

/* One exercise of the day: its name (wrapping to two lines, never cut early by the level pill,
   which sits on the plan line under it), its load, sets and note. */
function EntryCard({ data, item, en, slot, ds, editDay }: EntryProps) {
  const x = exById(data, item.ex);
  const clock = isTime(x);
  const line = planLine(item, x);
  return (
    <Panel className={`flex flex-col gap-2 ${en.skip ? "opacity-60" : ""}`}>
      <div className="flex items-center gap-1.5">
        <LoadIcon bw={x?.bw} />
        <span className="line-clamp-2 min-w-0 flex-1 font-semibold break-words">
          {exName(data, item.ex)}
        </span>
        <VideoLink url={x?.video} label="▶" />
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-500">
        <LevelPill levels={data.settings.levels} level={x?.level} />
        {line && <span>{line}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2 text-neutral-500">
          <span title={x?.bw ? "Bodyweight + added weight" : undefined}>
            {x?.bw ? "BW +" : "weight"}
          </span>
          <input
            type="text"
            inputMode="decimal"
            aria-label={`${x?.bw ? "Added weight" : "Weight"} (kg)`}
            placeholder="0"
            defaultValue={en.wt ? String(en.wt) : ""}
            key={`wt-${ds.version}`}
            onChange={(e) => editDay((d) => setWeight(d, slot, e.target.value))}
            className={`w-20 text-right tabular-nums ${FIELD}`}
          />
          kg
        </label>
        <div className="ml-auto">
          <Checkbox
            size="sm"
            label="Skip"
            checked={!!en.skip}
            onChange={(on) => editDay((d) => setSkip(d, slot, on))}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {en.sets.map((_v, i) => (
          <SetField
            // oxlint-disable-next-line react/no-array-index-key -- a set is its place: set 1, set 2, …
            key={`${ds.version}-${i}`}
            en={en}
            i={i}
            clock={clock}
            bad={ds.bad[`${slot}.${i}`]}
            onType={(text) => editDay((d) => typeSet(d, slot, i, text, clock))}
          />
        ))}
        <button
          type="button"
          aria-label="Add set"
          title="Add set"
          className={ICON_BTN}
          onClick={() => editDay((d) => addSet(d, slot))}
        >
          ＋
        </button>
        <button
          type="button"
          aria-label="Remove set"
          title="Remove set"
          className={ICON_BTN}
          disabled={en.sets.length <= 1}
          onClick={() => editDay((d) => removeSet(d, slot))}
        >
          －
        </button>
      </div>
      <input
        aria-label="Note"
        placeholder="note…"
        defaultValue={en.note ?? ""}
        key={`note-${ds.version}`}
        onChange={(e) => editDay((d) => setNote(d, slot, e.target.value))}
        className={`w-full ${FIELD}`}
      />
    </Panel>
  );
}

/* Every session logged in the cycle, each with its own delete. */
function SessionLog({
  data,
  c,
  onDeleteSession,
}: {
  data: AppState;
  c: Cycle;
  onDeleteSession: (date: string, dayId: string) => void;
}) {
  return (
    <>
      <BlockTitle>Sessions in this cycle</BlockTitle>
      <Panel className="!py-1">
        {orderedSessions(c).map((s) => (
          <div
            key={`${s.dayId}-${s.date}`}
            className="flex items-center gap-2 border-b border-black/5 py-1.5 text-sm last:border-0 dark:border-white/10"
          >
            <span className="min-w-0 flex-1">
              {s.date} · {dayName(c, s.dayId)}: {volText(data, s)}
              <DurTag text={durOf(s)} />
              {daySession(c, s.dayId) !== s && (
                <span className="text-neutral-500">
                  {" "}
                  · earlier log of this day, kept from before
                </span>
              )}
            </span>
            <button
              type="button"
              aria-label={`Delete the ${dayName(c, s.dayId)} session of ${s.date}`}
              className={ICON_BTN}
              onClick={() => onDeleteSession(s.date, s.dayId)}
            >
              <CloseIcon />
            </button>
          </div>
        ))}
      </Panel>
    </>
  );
}

type BodyProps = {
  data: AppState;
  c: Cycle;
  draft: CycleDraft;
  localTimer?: LocalTimer;
  error?: string;
  /** Changes the draft from its latest value, so quick edits never overwrite each other. */
  update: (change: (d: CycleDraft) => CycleDraft) => void;
  onPickDay: (dayId: string) => void;
  onClear: () => void;
  onMoveDay: (from: number, to: number) => void;
  onMoveItem: (from: number, to: number) => void;
  onDeleteSession: (date: string, dayId: string) => void;
};

/** The session editor's body: date, time, the day's exercises with their sets, the cycle's log. */
export function SessionEditorBody({
  data,
  c,
  draft,
  localTimer,
  error,
  update,
  onPickDay,
  onClear,
  onMoveDay,
  onMoveItem,
  onDeleteSession,
}: BodyProps) {
  const [reordering, setReordering] = useState(false);
  const [reorderingDays, setReorderingDays] = useState(false);
  const { timer } = useWorkoutTimer();
  const shownTimer = localTimer ? localTimer.timer : timer;
  const t = tplById(data, c.templateId ?? "");
  const day = c.days.find((d) => d.id === draft.dayId) ?? null;
  const ds = draft.dayId ? draft.days[draft.dayId] : undefined;
  const existing = day ? daySession(c, day.id) : undefined;
  const prev = day && !existing ? lastDayLog(data, c, day.id) : null;
  const dayId = draft.dayId;
  const isReordering = reordering && (day?.items.length ?? 0) >= 2;
  const setDay = (change: (d: DayDraft) => DayDraft) =>
    update((d) =>
      dayId && d.days[dayId] ? { ...d, days: { ...d.days, [dayId]: change(d.days[dayId]) } } : d,
    );
  const editDay = (change: (d: DayDraft) => DayDraft) =>
    setDay((d) => ({ ...change(d), dirty: true }));

  return (
    <div className="flex flex-col gap-3">
      {error && <FieldError>{error}</FieldError>}
      <Rows>
        <Row label="Date">
          <DateField
            value={ds?.date ?? ""}
            onChange={(date) => editDay((d) => ({ ...d, date: date || d.date }))}
          />
        </Row>
        <Row label="Time">
          {day && ds && (
            <TimerRow c={c} dayId={day.id} day={ds} localTimer={localTimer} onDay={setDay} />
          )}
        </Row>
        <Row label="Plan">{`${t ? t.name : "deleted plan"} v${c.templateV ?? "?"}`}</Row>
        <Row label="Created">{c.created}</Row>
      </Rows>

      <DayChips
        c={c}
        dayId={dayId}
        timer={shownTimer}
        onPickDay={(id) => {
          setReordering(false);
          onPickDay(id);
        }}
        onReorderDays={() => setReorderingDays(true)}
      />

      {day && ds && (
        <Panel className="flex flex-col gap-2 !py-3">
          <div className="flex items-center justify-between gap-2">
            <Pill color={existing ? "blue" : "green"}>
              {existing ? `Logged ${existing.date}` : "New session"}
            </Pill>
            <GlassButton onClick={onClear}>Clear</GlassButton>
          </div>
          <p className="text-sm text-neutral-500">
            {existing
              ? "This day is logged once per cycle: Save overwrites it."
              : prev
                ? `Weights from ${prev.c.name} · ${prev.s.date}.`
                : "Nothing logged for this day before."}
          </p>
        </Panel>
      )}

      {day && ds && day.items.length >= 2 && (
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

      {day && ds && isReordering ? (
        <ReorderList
          label="Reorder exercises"
          items={day.items}
          keyOf={(it) => `${day.id}-${slotOf(it)}`}
          labelOf={(it) => exName(data, it.ex)}
          onMove={onMoveItem}
        >
          {(it) => {
            const x = exById(data, it.ex);
            const line = planLine(it, x);
            return (
              <>
                <p className="truncate font-semibold">{exName(data, it.ex)}</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <LevelPill levels={data.settings.levels} level={x?.level} />
                  {line && <span className="text-xs text-neutral-500">{line}</span>}
                </div>
              </>
            );
          }}
        </ReorderList>
      ) : (
        day &&
        ds &&
        day.items.map((it) => {
          const slot = slotOf(it);
          const en = ds.entries[slot];
          if (!en) return null;
          return (
            <EntryCard
              key={`${day.id}-${slot}`}
              data={data}
              item={it}
              en={en}
              slot={slot}
              ds={ds}
              editDay={editDay}
            />
          );
        })
      )}

      {c.sessions.length > 0 && <SessionLog data={data} c={c} onDeleteSession={onDeleteSession} />}

      <InfoDialog
        open={reorderingDays && c.days.length >= 2}
        title="Reorder days"
        onClose={() => setReorderingDays(false)}
      >
        <p className="text-sm opacity-70">Drag a day to change its order.</p>
        <ReorderList
          label="Reorder days"
          items={c.days}
          keyOf={(d) => d.id}
          labelOf={(d) => d.name}
          onMove={onMoveDay}
        >
          {(d) => (
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className={`size-2.5 shrink-0 rounded-full ${SWATCH[colourOf(d.color)]}`}
              />
              <span className="truncate font-semibold">{d.name}</span>
              <span className="ml-auto shrink-0 text-xs text-neutral-500">
                {plural(d.items.length, "exercise")}
              </span>
            </div>
          )}
        </ReorderList>
      </InfoDialog>
    </div>
  );
}
