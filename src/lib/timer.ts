/**
 * One global workout stopwatch, tied to one cycle day at a time. The clock lives in its own
 * localStorage key, not in the data, so it keeps running through closed pages, tab switches,
 * reloads and a locked phone, and never lands in a backup. Save copies its time into the
 * session's `dur`; a paused clock is then cleared, a running one keeps ticking. Ported from the
 * Prism app's js/workout-timer.js.
 */
import { calc, clockCalc } from "@/lib/formula";
import { TIMERS_KEY } from "@/lib/store";
import type { AppState, Cycle, Day } from "@/lib/types";
import { fmtSecs } from "@/lib/units";

/** `since`: when it last started running (ms epoch), null while paused. */
export type Timer = { cycleId: string; dayId: string; secs: number; since: number | null };

/** A clock that is not the running timer: only a number of seconds. */
export type Clock = { secs: number; since: number | null };

/* Before 2026-11-17 each day had its own clock, stored as { "<cycleId>:<dayId>": { secs, since } }.
   The running one (else the first with time) becomes the one timer. */
function parseLegacy(raw: Record<string, unknown>): Timer | null {
  const entries = Object.entries(raw).filter(([, v]) => {
    const t = v as { since?: number; secs?: number } | null;
    return !!t && (!!t.since || Number(t.secs) > 0);
  });
  const pick = entries.find(([, v]) => (v as { since?: number }).since) ?? entries[0];
  if (!pick) return null;
  const [k, v] = pick as [string, { secs?: number; since?: number }];
  const sep = k.indexOf(":");
  if (sep < 1) return null;
  return {
    cycleId: k.slice(0, sep),
    dayId: k.slice(sep + 1),
    secs: Number(v.secs) || 0,
    since: v.since || null,
  };
}

/** The saved timer, or null when none (or unreadable: the sessions' saved times still stand). */
export function loadTimer(storage: Pick<Storage, "getItem">): Timer | null {
  try {
    const raw: unknown = JSON.parse(storage.getItem(TIMERS_KEY) ?? "null");
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    if (typeof r["cycleId"] === "string" && typeof r["dayId"] === "string")
      return {
        cycleId: r["cycleId"],
        dayId: r["dayId"],
        secs: Number(r["secs"]) || 0,
        since: typeof r["since"] === "number" && r["since"] ? r["since"] : null,
      };
    return parseLegacy(r);
  } catch (error) {
    console.warn("Workout timer not read; sessions keep their saved times.", error);
    return null;
  }
}

/** Stores the timer, or removes it when it holds no time. */
export function saveTimer(storage: Pick<Storage, "setItem" | "removeItem">, t: Timer | null): void {
  if (t && (t.since || t.secs > 0)) storage.setItem(TIMERS_KEY, JSON.stringify(t));
  else storage.removeItem(TIMERS_KEY);
}

export function timerSecs(t: Clock, now = Date.now()): number {
  return t.secs + (t.since ? Math.max(0, Math.floor((now - t.since) / 1000)) : 0);
}

export type ActiveTimer = { c: Cycle; day: Day; timer: Timer };

/**
 * The timer with its cycle and day, or null when idle, or when its cycle is gone, done or
 * archived (the caller then clears it).
 */
export function activeTimer(s: AppState, t: Timer | null): ActiveTimer | null {
  if (!t || (!t.since && !(t.secs > 0))) return null;
  const c = s.cycles.find((x) => x.id === t.cycleId);
  const day = c && !c.done && !c.archived ? c.days.find((d) => d.id === t.dayId) : undefined;
  return c && day ? { c, day, timer: t } : null;
}

/** Whether the timer has time but no live cycle day: it should be cleared. */
export const orphaned = (s: AppState, t: Timer | null): boolean =>
  !!t && (!!t.since || t.secs > 0) && !activeTimer(s, t);

/** The timer the app should keep: none once its cycle day is gone, done or archived. */
export const settledTimer = (s: AppState, t: Timer | null): Timer | null =>
  orphaned(s, t) ? null : t;

export const isTimerDay = (t: Timer | null, cycleId: string, dayId: string): boolean =>
  !!t && t.cycleId === cycleId && t.dayId === dayId && (!!t.since || t.secs > 0);

/** 45 → "0:45", 3120 → "52:00", 4500 → "1:15:00": the stopwatch face. */
export const clockFace = (n: number): string =>
  n < 60 ? `0:${String(n).padStart(2, "0")}` : fmtSecs(n);

/** A typed time: m:ss or h:mm:ss, or a number (formula allowed) read as minutes; NaN when unreadable. */
export function parseDur(text: string): number {
  const t = String(text).trim();
  if (!t) return 0;
  const n = t.includes(":") ? clockCalc(t) : calc(t) * 60;
  return Number.isNaN(n) || n < 0 ? Number.NaN : Math.round(n);
}

/**
 * Whether a key in the time field commits a typed time: Enter, only while the clock is stopped
 * and something was typed. A running clock's field is read-only, and Enter there must not pause it.
 */
export const commitsTypedTime = (key: string, running: boolean, typing: string | null): boolean =>
  key === "Enter" && !running && typing !== null;

/** Pauses a running timer, or resumes a paused one. */
export const toggled = (t: Timer, now = Date.now()): Timer =>
  t.since ? { ...t, secs: timerSecs(t, now), since: null } : { ...t, since: now };

/* ---- the messenger's live timer (Snaptic's lock screen and Dynamic Island) ---- */

type LiveTimerApi = {
  startTimer: (o: { label: string; startedAt: number }) => Promise<unknown>;
  updateTimer: (o: { label: string; startedAt?: number; pausedAt?: number }) => Promise<unknown>;
  endTimer: () => Promise<unknown>;
  getTimer?: () => Promise<{ state: "none" | "running" | "paused" } | null>;
};

export function liveTimerApi(): LiveTimerApi | null {
  const x = (typeof window === "undefined" ? undefined : window.webxdc) as unknown as
    | Partial<LiveTimerApi>
    | undefined;
  if (
    !x ||
    typeof x.startTimer !== "function" ||
    typeof x.updateTimer !== "function" ||
    typeof x.endTimer !== "function"
  )
    return null;
  return x as LiveTimerApi;
}

export const liveLabel = (act: ActiveTimer): string => `${act.c.name} · ${act.day.name}`;

/** When the live timer started, so the messenger's clock shows the same time. */
export const liveStartedAt = (t: Timer, now: number): number =>
  Math.min(now, (t.since ?? now) - t.secs * 1000);

let queue: Promise<unknown> = Promise.resolve();

/** Runs live-timer calls one after another; a failure is logged, never thrown into the app. */
export function queueLive(fn: (api: LiveTimerApi) => Promise<unknown>): void {
  const api = liveTimerApi();
  if (!api) return;
  queue = queue
    .then(() => fn(api))
    .catch((error: unknown) => console.warn("Live timer call failed:", error));
}

export type LiveMode = "start" | "pause" | "resume" | "edit";

/** Tells the messenger what the timer just did. */
export function syncLive(
  mode: LiveMode,
  act: ActiveTimer | null,
  now: number,
  latest: () => Timer | null,
): void {
  if (!act) {
    if (mode === "pause") queueLive((api) => api.endTimer());
    return;
  }
  const label = liveLabel(act);
  const t = act.timer;
  queueLive(async (api) => {
    if (mode === "start") await api.startTimer({ label, startedAt: liveStartedAt(t, now) });
    else if (mode === "pause") await api.updateTimer({ label, pausedAt: now });
    else if (mode === "resume") {
      const startedAt = liveStartedAt(t, now);
      try {
        await api.updateTimer({ label, startedAt });
      } catch (error) {
        if (error instanceof Error && error.name === "InvalidStateError")
          await api.startTimer({ label, startedAt });
        else throw error;
      }
    } else if (mode === "edit" && api.getTimer) {
      const cur = await api.getTimer();
      if (cur && (cur.state === "running" || cur.state === "paused")) {
        const now2 = latest();
        if (!now2 || now2.since || now2.secs !== t.secs) return;
        await api.startTimer({ label, startedAt: liveStartedAt(t, now) });
        await api.updateTimer({ label, pausedAt: now });
      }
    }
  });
}

/** On load: end a live timer the app no longer has, or start one the messenger lost. */
export function initLive(act: ActiveTimer | null): void {
  queueLive(async (api) => {
    if (!api.getTimer) return;
    const cur = await api.getTimer();
    if (!act) {
      if (cur && (cur.state === "running" || cur.state === "paused")) await api.endTimer();
      return;
    }
    if (act.timer.since && cur && cur.state === "none")
      await api.startTimer({
        label: liveLabel(act),
        startedAt: liveStartedAt(act.timer, Date.now()),
      });
  });
}

export const endLive = (): void => queueLive((api) => api.endTimer());
