/* ============ WORKOUT TIMER — one global stopwatch recorded per cycle day ============
   Only one workout timer can be active at a time across the app, tied to the cycle and day
   where it was started. While active (running, or paused with elapsed time > 0), a compact
   pill in the page top bar and dialog bars shows the clock and Pause/Resume, and clicking
   the time jumps straight to that cycle day's session editor.
   The clock lives in its own localStorage key, not in state — so it keeps running through
   closing dialogs, switching tabs, reloads or a locked phone, and never lands in a backup.
   Save copies the elapsed time into the session's `dur`; a paused clock is then cleared,
   while a running one keeps ticking so mid-workout saves update `dur` without stopping. */
const TIMERS_KEY = "workout-tracker-timers";
let timer = loadTimer(); // { cycleId, dayId, secs, since } or null — since = ms epoch or null
let timerTick = null;
let liveTimerQueue = Promise.resolve();

function liveTimerApi() {
  const x = typeof window !== "undefined" ? window.webxdc : null;
  if (!x || typeof x.startTimer !== "function") return null;
  if (typeof x.updateTimer !== "function" || typeof x.endTimer !== "function") return null;
  return x;
}
function liveTimerLabel(act) {
  return act.c.name + " · " + act.day.name;
}
function liveTimerStartedAt(t, now) {
  return Math.min(now, (t.since ?? now) - t.secs * 1000);
}
function queueLiveTimer(fn) {
  const api = liveTimerApi();
  if (!api) return;
  liveTimerQueue = liveTimerQueue.then(() => fn(api)).catch(() => {});
}
function liveTimerSync(mode, now) {
  const act = activeTimer();
  if (!act) {
    if (mode === "pause") liveTimerEnd();
    return;
  }
  const label = liveTimerLabel(act);
  const t = act.timer;
  queueLiveTimer(async (api) => {
    if (mode === "start") {
      await api.startTimer({ label, startedAt: liveTimerStartedAt(t, now) });
      return;
    }
    if (mode === "pause") {
      await api.updateTimer({ label, pausedAt: now });
      return;
    }
    if (mode === "resume") {
      const startedAt = liveTimerStartedAt(t, now);
      try {
        await api.updateTimer({ label, startedAt });
      } catch (err) {
        if (err && err.name === "InvalidStateError") {
          await api.startTimer({ label, startedAt });
        } else {
          throw err;
        }
      }
      return;
    }
    if (mode === "edit" && typeof api.getTimer === "function") {
      const cur = await api.getTimer();
      if (cur && (cur.state === "running" || cur.state === "paused")) {
        const latest = activeTimer();
        if (!latest || latest.timer.since || latest.timer.secs !== t.secs) return;
        await api.startTimer({ label, startedAt: liveTimerStartedAt(t, now) });
        await api.updateTimer({ label, pausedAt: now });
      }
    }
  });
}
function liveTimerEnd() {
  queueLiveTimer((api) => api.endTimer());
}
function liveTimerInit() {
  queueLiveTimer(async (api) => {
    if (typeof api.getTimer !== "function") return;
    const cur = await api.getTimer();
    const act = activeTimer();
    if (!act) {
      if (cur && (cur.state === "running" || cur.state === "paused")) await api.endTimer();
      return;
    }
    if (act.timer.since && cur && cur.state === "none") {
      await api.startTimer({
        label: liveTimerLabel(act),
        startedAt: liveTimerStartedAt(act.timer, Date.now()),
      });
    }
  });
}
function parseLegacyTimer(raw) {
  const entries = Object.entries(raw).filter(([, v]) => v && (v.since || +v.secs > 0));
  const pick = entries.find(([, v]) => v.since) || entries[0];
  if (!pick) return null;
  const [k, v] = pick;
  const sep = k.indexOf(":");
  if (sep < 1) return null;
  return {
    cycleId: k.slice(0, sep),
    dayId: k.slice(sep + 1),
    secs: +v.secs || 0,
    since: v.since || null,
  };
}
function loadTimer() {
  try {
    const raw = JSON.parse(localStorage.getItem(TIMERS_KEY));
    if (!raw || typeof raw !== "object") return null;
    if (typeof raw.cycleId === "string" && typeof raw.dayId === "string") {
      return {
        cycleId: raw.cycleId,
        dayId: raw.dayId,
        secs: +raw.secs || 0,
        since: raw.since || null,
      };
    }
    return parseLegacyTimer(raw);
  } catch (e) {
    return null; // unreadable timer starts from the saved sessions' times
  }
}
function saveTimer() {
  if (timer && (timer.since || timer.secs > 0)) {
    localStorage.setItem(TIMERS_KEY, JSON.stringify(timer));
  } else {
    localStorage.removeItem(TIMERS_KEY);
  }
}
function clearTimer() {
  timer = null;
  saveTimer();
  liveTimerEnd();
}
/* The active global timer and its cycle + day, or null when idle or orphaned. */
function activeTimer() {
  if (!timer || (!timer.since && !(timer.secs > 0))) return null;
  if (!state) return null;
  const c = cycById(timer.cycleId);
  const day = c && !c.done && !c.archived && c.days.find((d) => d.id === timer.dayId);
  if (!day) {
    clearTimer();
    return null;
  }
  return { c, day, timer };
}
function isTimerDay(c, dayId) {
  const act = activeTimer();
  return !!act && act.c.id === c.id && act.day.id === dayId;
}
/* The day's stopwatch: the active global timer when it belongs to this day, else a paused
   clock at the editor's typed/reset value or the saved session's time. */
function timerOf(c, dayId) {
  if (isTimerDay(c, dayId)) return timer;
  if (cycUI && cycUI.id === c.id) {
    const ds = cycUI.days[dayId];
    if (ds && ds.dur !== undefined) return { secs: ds.dur, since: null };
  }
  const s = daySession(c, dayId);
  return { secs: (s && +s.dur) || 0, since: null };
}
function timerSecs(t) {
  return t.secs + (t.since ? Math.max(0, Math.floor((Date.now() - t.since) / 1000)) : 0);
}
/* 45 → "0:45", 3120 → "52:00", 4500 → "1:15:00" — the stopwatch face. */
function clockFace(n) {
  return n < 60 ? "0:" + String(n).padStart(2, "0") : fmtSecs(n);
}
/* A typed time: m:ss or h:mm:ss, or a plain number (formula allowed) read as minutes. NaN
   when it can't be worked out. */
function parseDur(text) {
  const t = String(text).trim();
  if (!t) return 0;
  const n = t.includes(":") ? clockCalc(t) : calc(t) * 60;
  return isNaN(n) || n < 0 ? NaN : Math.round(n);
}
const GTIMER_ICONS = {
  clock:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9.5 2h5M12 2v3"/></svg>',
  pause:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1.2"/><rect x="14" y="4" width="4" height="16" rx="1.2"/></svg>',
  play:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 4.8a1 1 0 0 1 1.5-.86l11 6.7a1 1 0 0 1 0 1.72l-11 6.7A1 1 0 0 1 7 18.2V4.8Z"/></svg>',
};
function globalTimerHtml() {
  const act = activeTimer();
  if (!act) return "";
  const run = !!act.timer.since;
  const where = act.c.name + " · " + act.day.name;
  const actLabel = run ? "Pause timer" : "Resume timer";
  return (
    '<span class="gtimer' + (run ? " running" : "") + '">' +
    '<button type="button" class="gtimer-jump" title="Open ' + esc(where) + (run ? " (C)" : "") + '">' +
    '<span class="gtimer-ico" aria-hidden="true">' + GTIMER_ICONS.clock + "</span>" +
    '<span class="gtimer-day">' + esc(act.day.name) + "</span>" +
    '<span class="gtimer-clock">' + clockFace(timerSecs(act.timer)) + "</span></button>" +
    '<button type="button" class="gtimer-toggle" title="' + actLabel + '" aria-label="' +
    actLabel + '">' + (run ? GTIMER_ICONS.pause : GTIMER_ICONS.play) + "</button></span>"
  );
}
function paintTimer() {
  const html = globalTimerHtml();
  const hdr = $("#hdr-timer");
  if (hdr) hdr.innerHTML = html;
  $(".hdr")?.classList.toggle("has-timer", !!html);
  const mod = $("#modal-timer");
  if (mod) {
    mod.innerHTML = html;
    syncModalTopPad(modalRoot());
  }
  syncTimerTick();
}
function toggleGlobalTimer() {
  const act = activeTimer();
  if (!act) return;
  const t = act.timer;
  const now = Date.now();
  timer = t.since
    ? { cycleId: t.cycleId, dayId: t.dayId, secs: timerSecs(t), since: null }
    : { cycleId: t.cycleId, dayId: t.dayId, secs: t.secs, since: now };
  saveTimer();
  liveTimerSync(t.since ? "pause" : "resume", now);
  paintTimer();
  if (cycUI && cycUI.id === t.cycleId && cycUI.dayId === t.dayId) renderModal();
}
async function jumpToTimer() {
  const act = activeTimer();
  if (!act) return;
  if (cycUI && cycUI.id === act.c.id) {
    if (cycUI.dayId !== act.day.id) {
      pickDay(act.c, act.day.id);
      render();
    } else {
      modalRoot().querySelector(".modal-body")?.scrollTo({ top: 0, behavior: "smooth" });
      $("#cyc-timer-go")?.focus();
    }
    return;
  }
  if (editorDirty() && !(await ask("Discard unsaved changes?", "Discard", true))) return;
  tplUI = null;
  exUI = null;
  pdUI = null;
  helpUI = false;
  infoUI = "";
  viewUI = null;
  editFromView = null;
  openCycle(act.c.id, act.day.id);
}
function bindTimer() {
  $("#hdr-timer").addEventListener("click", (e) => {
    if (e.target.closest(".gtimer-toggle")) toggleGlobalTimer();
    else if (e.target.closest(".gtimer-jump")) jumpToTimer();
  });
  liveTimerInit();
}
function timerRowHtml(c, dayId) {
  const t = timerOf(c, dayId);
  const run = !!t.since;
  const act = activeTimer();
  const other = act && !isTimerDay(c, dayId)
    ? (act.c.id === c.id ? "" : act.c.name + " · ") + act.day.name
    : "";
  return (
    '<span class="timer' + (run ? " running" : "") + '">' +
    '<input id="cyc-timer" type="text" inputmode="tel" autocomplete="off" spellcheck="false"' +
    ' enterkeyhint="done" aria-label="Workout time" value="' + clockFace(timerSecs(t)) + '"' +
    (run ? " readonly" : ' title="Type m:ss, h:mm:ss or minutes"') + ">" +
    '<button class="btn' + (run ? "" : " primary") + '" id="cyc-timer-go">' +
    (run ? "⏸ Pause" : timerSecs(t) ? "▶ Resume" : "▶ Start") + "</button>" +
    '<button class="iconbtn" id="cyc-timer-reset" title="Reset the timer to 0:00"' +
    (timerSecs(t) || run ? "" : " disabled") + ">↺</button>" +
    (other ? '<span class="hint timer-other">Active on ' + esc(other) + "</span>" : "") +
    "</span>"
  );
}
async function resolveOtherTimer(act, startSecs) {
  const where = act.c.name + " · " + act.day.name + " (" + clockFace(timerSecs(act.timer)) + ")";
  const msg =
    "Timer is active on " + where + ".\n\nOnly one workout timer can be active at a time. " +
    "Move that time to this day, or start this day from " + clockFace(startSecs) + "?";
  const pick = await choose(msg, [
    ["", "Cancel", ""],
    ["fresh", "Start at " + clockFace(startSecs), ""],
    ["move", "Move time here", "primary"],
  ]);
  if (!pick) return null;
  return pick === "move" ? timerSecs(act.timer) : startSecs;
}
async function timerClick(c, el) {
  const dayId = cycUI.dayId;
  const t = timerOf(c, dayId);
  if (el.closest("#cyc-timer-reset")) {
    if (isTimerDay(c, dayId)) clearTimer();
    const ds = cycDayState(c, dayId);
    if (ds) {
      ds.dur = 0;
      ds.dirty = true;
    }
    render();
    return;
  }
  if (!el.closest("#cyc-timer-go")) return;
  if (isTimerDay(c, dayId)) {
    const now = Date.now();
    timer = t.since
      ? { cycleId: c.id, dayId, secs: timerSecs(t), since: null }
      : { cycleId: c.id, dayId, secs: t.secs, since: now };
    saveTimer();
    liveTimerSync(t.since ? "pause" : "resume", now);
    render();
    return;
  }
  const act = activeTimer();
  const secs = act ? await resolveOtherTimer(act, t.secs) : t.secs;
  if (secs === null) return;
  const ds = cycUI && cycUI.days[dayId];
  if (ds) delete ds.dur;
  const now = Date.now();
  timer = { cycleId: c.id, dayId, secs, since: now };
  saveTimer();
  liveTimerSync("start", now);
  render();
}
function applyTypedDur(c, dayId, n) {
  if (isTimerDay(c, dayId)) {
    if (n > 0) {
      const ds = cycUI && cycUI.days[dayId];
      if (ds) delete ds.dur;
      timer = { cycleId: c.id, dayId, secs: n, since: null };
      saveTimer();
      liveTimerSync("edit", Date.now());
    } else {
      clearTimer();
      const ds = cycDayState(c, dayId);
      if (ds) {
        ds.dur = 0;
        ds.dirty = true;
      }
    }
  } else {
    const ds = cycDayState(c, dayId);
    if (ds) {
      ds.dur = n;
      ds.dirty = true;
    }
  }
}
/* A typed time sets a paused clock; text that can't be read puts the old time back. */
function timerTyped(c, el) {
  const n = parseDur(el.value);
  if (!isNaN(n)) applyTypedDur(c, cycUI.dayId, n);
  render();
}
/* While the global timer is running, repaint every visible clock face once a second. */
function syncTimerTick() {
  const act = activeTimer();
  const run = !!act && !!act.timer.since;
  if (run && !timerTick) {
    timerTick = setInterval(() => {
      const a = activeTimer();
      if (!a || !a.timer.since) {
        syncTimerTick();
        return;
      }
      const face = clockFace(timerSecs(a.timer));
      document.querySelectorAll(".gtimer-clock").forEach((el) => {
        el.textContent = face;
      });
      const inp = $("#cyc-timer");
      if (inp && cycUI && cycUI.id === a.c.id && cycUI.dayId === a.day.id) inp.value = face;
    }, 1000);
  } else if (!run && timerTick) {
    clearInterval(timerTick);
    timerTick = null;
  }
}
