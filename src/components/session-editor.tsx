import { useState } from "react";

import { choose } from "@/components/ask-dialog";
import { SWATCH } from "@/components/colours";
import { CheckIcon, DownIcon, PlayIcon, PauseIcon, ResetIcon, UpIcon } from "@/components/icons";
import { DurTag, LevelPill, LoadIcon, Pill, TimerMark, VideoLink } from "@/components/pills";
import { BlockHeading, Panel, Prop } from "@/components/record-page";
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
import { CloseIcon, GlassButton } from "@/ui";

const FIELD =
  "h-10 min-w-0 rounded-xl bg-neutral-100 px-3 text-[16px] outline-none focus:ring-2 focus:ring-blue-500 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red-500 dark:bg-neutral-800";

const ICON_BTN =
  "grid size-10 shrink-0 place-items-center rounded-full text-neutral-500 hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10 [&_svg]:size-4";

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
  // What is being typed, else the clock's face.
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
        description: `The timer is on ${where}. Only one workout timer runs at a time.`,
        answers: [
          { value: "fresh", label: `Start at ${clockFace(from)}` },
          { value: "move", label: "Move Time Here", main: true },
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
    <span className="flex flex-wrap items-center gap-2">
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
        className={`${FIELD} w-28 tabular-nums`}
      />
      <GlassButton
        material="tinted"
        className={
          run
            ? "bg-white text-neutral-900 dark:bg-neutral-700 dark:text-white"
            : "bg-blue-600 text-white"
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
      className={`${FIELD} w-[4.5rem] text-center tabular-nums`}
    />
  );
}

/* The session date: a native date field, kept for its picker and its accessibility, drawn
   under a face that shows the date as YYYY-MM-DD like every other date in the app (the native
   field shows the device's locale format). */
function DateField({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  return (
    <span
      className={`${FIELD} relative inline-flex w-40 items-center tabular-nums focus-within:ring-2 focus-within:ring-blue-500`}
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

/* The skip box: a native checkbox drawn like the app's fields, a tick on blue when set. */
function SkipBox({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="ml-auto flex h-10 cursor-pointer items-center gap-2 text-neutral-500">
      <span className="relative grid size-6 place-items-center">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer size-6 cursor-pointer appearance-none rounded-lg bg-neutral-100 outline-none checked:bg-blue-600 focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-neutral-800"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 hidden place-items-center text-white peer-checked:grid [&_svg]:size-4"
        >
          <CheckIcon />
        </span>
      </span>
      skip
    </label>
  );
}

type ChipsProps = {
  c: Cycle;
  dayId: string | null;
  timer: ReturnType<typeof useWorkoutTimer>["timer"];
  onPickDay: (dayId: string) => void;
  onMoveDay: (to: number) => void;
};

/* The cycle's days as chips. The row scrolls sideways under a fade at its end, so a chip cut
   there reads as more to come; the move buttons stay outside it, always in reach. */
function DayChips({ c, dayId, timer, onPickDay, onMoveDay }: ChipsProps) {
  const at = c.days.findIndex((d) => d.id === dayId);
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
                className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap ${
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
      <button
        type="button"
        aria-label="Move this day left"
        className={ICON_BTN}
        disabled={at <= 0}
        onClick={() => onMoveDay(at - 1)}
      >
        <span className="-rotate-90">
          <UpIcon />
        </span>
      </button>
      <button
        type="button"
        aria-label="Move this day right"
        className={ICON_BTN}
        disabled={at < 0 || at >= c.days.length - 1}
        onClick={() => onMoveDay(at + 1)}
      >
        <span className="-rotate-90">
          <DownIcon />
        </span>
      </button>
    </div>
  );
}

type EntryProps = {
  data: AppState;
  item: Cycle["days"][number]["items"][number];
  en: Entry;
  slot: string;
  ds: DayDraft;
  first: boolean;
  last: boolean;
  onMove: (step: -1 | 1) => void;
  editDay: (change: (d: DayDraft) => DayDraft) => void;
};

/* One exercise of the day: its name (wrapping to two lines, never cut early by the level pill,
   which sits on the plan line under it), its load, sets and note. */
function EntryCard({ data, item, en, slot, ds, first, last, onMove, editDay }: EntryProps) {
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
        <button
          type="button"
          aria-label="Move up"
          className={ICON_BTN}
          disabled={first}
          onClick={() => onMove(-1)}
        >
          <UpIcon />
        </button>
        <button
          type="button"
          aria-label="Move down"
          className={ICON_BTN}
          disabled={last}
          onClick={() => onMove(1)}
        >
          <DownIcon />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-500">
        <LevelPill levels={data.settings.levels} level={x?.level} />
        {line && <span>{line}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2 text-neutral-500">
          {x?.bw ? "bodyweight +" : "weight"}
          <input
            type="number"
            min={0}
            step={0.5}
            inputMode="decimal"
            aria-label={`${x?.bw ? "Added weight" : "Weight"} (kg)`}
            placeholder="0"
            defaultValue={en.wt ? String(en.wt) : ""}
            key={`wt-${ds.version}`}
            onChange={(e) => editDay((d) => setWeight(d, slot, e.target.value))}
            className={`${FIELD} w-20`}
          />
          kg
        </label>
        <SkipBox checked={!!en.skip} onChange={(on) => editDay((d) => setSkip(d, slot, on))} />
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
        className={`${FIELD} w-full`}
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
      <BlockHeading>Sessions in this cycle</BlockHeading>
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
  /** Changes the draft from its latest value, so quick edits never overwrite each other. */
  update: (change: (d: CycleDraft) => CycleDraft) => void;
  onPickDay: (dayId: string) => void;
  onClear: () => void;
  onMoveDay: (to: number) => void;
  onMoveItem: (from: number, to: number) => void;
  onDeleteSession: (date: string, dayId: string) => void;
};

/** The session editor's body: date, time, the day's exercises with their sets, the cycle's log. */
export function SessionEditorBody({
  data,
  c,
  draft,
  localTimer,
  update,
  onPickDay,
  onClear,
  onMoveDay,
  onMoveItem,
  onDeleteSession,
}: BodyProps) {
  const { timer } = useWorkoutTimer();
  const shownTimer = localTimer ? localTimer.timer : timer;
  const t = tplById(data, c.templateId ?? "");
  const day = c.days.find((d) => d.id === draft.dayId) ?? null;
  const ds = draft.dayId ? draft.days[draft.dayId] : undefined;
  const existing = day ? daySession(c, day.id) : undefined;
  const prev = day && !existing ? lastDayLog(data, c, day.id) : null;
  const dayId = draft.dayId;
  const setDay = (change: (d: DayDraft) => DayDraft) =>
    update((d) =>
      dayId && d.days[dayId] ? { ...d, days: { ...d.days, [dayId]: change(d.days[dayId]) } } : d,
    );
  const editDay = (change: (d: DayDraft) => DayDraft) =>
    setDay((d) => ({ ...change(d), dirty: true }));

  return (
    <div className="flex flex-col gap-3">
      <Panel>
        <Prop label="Date">
          <DateField
            value={ds?.date ?? ""}
            onChange={(date) => editDay((d) => ({ ...d, date: date || d.date }))}
          />
        </Prop>
        <Prop label="Time">
          {day && ds && (
            <TimerRow c={c} dayId={day.id} day={ds} localTimer={localTimer} onDay={setDay} />
          )}
        </Prop>
        <Prop label="Plan">{`${t ? t.name : "deleted plan"} v${c.templateV ?? "?"}`}</Prop>
        <Prop label="Created">{c.created}</Prop>
      </Panel>

      <DayChips
        c={c}
        dayId={dayId}
        timer={shownTimer}
        onPickDay={onPickDay}
        onMoveDay={onMoveDay}
      />

      {day && ds && (
        // The note takes the panel's full width under the badge and Clear, not a narrow column.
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

      {day &&
        ds &&
        day.items.map((it, idx) => {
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
              first={idx === 0}
              last={idx === day.items.length - 1}
              onMove={(step) => onMoveItem(idx, idx + step)}
              editDay={editDay}
            />
          );
        })}

      {c.sessions.length > 0 && <SessionLog data={data} c={c} onDeleteSession={onDeleteSession} />}
    </div>
  );
}
