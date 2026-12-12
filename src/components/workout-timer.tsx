import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ClockIcon, PauseIcon, PlayIcon } from "@/components/icons";
import { GlassButtonGroup, GlassButtonGroupItem } from "@/components/liquid-glass";
import {
  activeTimer,
  clockFace,
  endLive,
  initLive,
  loadTimer,
  saveTimer,
  settledTimer,
  syncLive,
  timerSecs,
  toggled,
  type ActiveTimer,
  type Timer,
} from "@/lib/timer";
import type { AppState } from "@/lib/types";

type WorkoutTimer = {
  timer: Timer | null;
  act: ActiveTimer | null;
  /** Now, as of the last tick: a running clock repaints once a second. */
  now: number;
  /** Starts the one timer on a day at `secs`, replacing any other. */
  start: (cycleId: string, dayId: string, secs: number) => void;
  /** Pauses or resumes the active timer. */
  toggle: () => void;
  /** Sets the timer's day to a paused `secs` (a typed time); 0 clears it. */
  setPaused: (cycleId: string, dayId: string, secs: number) => void;
  clear: () => void;
};

const Context = createContext<WorkoutTimer | null>(null);

export function useWorkoutTimer(): WorkoutTimer {
  const t = useContext(Context);
  if (!t) throw new Error("useWorkoutTimer needs a WorkoutTimerProvider around it");
  return t;
}

/** Holds the one workout timer for the whole app, saved under its own storage key. */
export function WorkoutTimerProvider({ data, children }: { data: AppState; children: ReactNode }) {
  const [timer, setTimerState] = useState<Timer | null>(() => loadTimer(localStorage));
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef(timer);
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const put = useCallback((t: Timer | null) => {
    latest.current = t;
    saveTimer(localStorage, t);
    setTimerState(t);
    setNow(Date.now());
  }, []);

  // A timer whose cycle was deleted, archived or marked done goes: the app reads it as none at
  // once, then the state, storage and the messenger's live timer follow, so reopening the cycle
  // never brings it back.
  const gone = settledTimer(data, timer) !== timer;
  useEffect(() => {
    if (!gone) return;
    // oxlint-disable-next-line react/set-state-in-effect -- clears the timer's storage key too
    put(null);
    endLive();
  }, [gone, put]);

  useEffect(() => {
    initLive(activeTimer(dataRef.current, latest.current));
  }, []);

  const running = !gone && !!timer?.since;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const value = useMemo<WorkoutTimer>(() => {
    const live = gone ? null : timer;
    const act = activeTimer(data, live);
    return {
      timer: live,
      act,
      now,
      start: (cycleId, dayId, secs) => {
        const t0 = Date.now();
        const t: Timer = { cycleId, dayId, secs, since: t0 };
        put(t);
        syncLive("start", activeTimer(dataRef.current, t), t0, () => latest.current);
      },
      toggle: () => {
        if (!live) return;
        const t0 = Date.now();
        const t = toggled(live, t0);
        put(t);
        syncLive(
          live.since ? "pause" : "resume",
          activeTimer(dataRef.current, t),
          t0,
          () => latest.current,
        );
      },
      setPaused: (cycleId, dayId, secs) => {
        if (secs <= 0) {
          put(null);
          endLive();
          return;
        }
        const t: Timer = { cycleId, dayId, secs, since: null };
        put(t);
        syncLive("edit", activeTimer(dataRef.current, t), Date.now(), () => latest.current);
      },
      clear: () => {
        put(null);
        endLive();
      },
    };
  }, [data, timer, gone, now, put]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/**
 * The active timer, shown wherever the app's bars are: its day and clock (a press opens that
 * day's session) and Pause / Resume.
 */
export function TimerPill({ onJump }: { onJump: () => void }) {
  const { act, now, toggle } = useWorkoutTimer();
  if (!act) return null;
  const run = !!act.timer.since;
  return (
    <GlassButtonGroup
      aria-label="Workout timer"
      material="tinted"
      className={
        run
          ? "bg-blue-600 text-white"
          : "bg-white text-neutral-900 dark:bg-neutral-800 dark:text-white"
      }
    >
      <GlassButtonGroupItem title={`Open ${act.c.name} · ${act.day.name}`} onClick={onJump}>
        <ClockIcon />
        <span className="max-w-24 truncate">{act.day.name}</span>
        <span className="tabular-nums">{clockFace(timerSecs(act.timer, now))}</span>
      </GlassButtonGroupItem>
      <GlassButtonGroupItem aria-label={run ? "Pause timer" : "Resume timer"} onClick={toggle}>
        {run ? <PauseIcon /> : <PlayIcon />}
      </GlassButtonGroupItem>
    </GlassButtonGroup>
  );
}
