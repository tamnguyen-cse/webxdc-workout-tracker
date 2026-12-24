import { useCallback, useEffect, useRef, useState } from "react";

import { ask } from "@/components/ask-dialog";
import { confirmDelete } from "@/components/confirm-delete";
import { CycleBody, StatusPill } from "@/components/cycle-page";
import { TitleField } from "@/components/exercise-editor";
import { CardGrid, Pager, RowCard, focusRow, useView } from "@/components/list-tools";
import type { CycleRequest } from "@/components/nav";
import { ClockIcon } from "@/components/icons";
import { DurTag, Pill } from "@/components/pills";
import { RecordPage } from "@/components/record-page";
import { ListTools, TabHero } from "@/components/tab-hero";
import { SessionEditorBody, dayClock, type LocalTimer } from "@/components/session-editor";
import { useWorkoutTimer } from "@/components/workout-timer";
import {
  badDayId,
  clearDay,
  cycleDirty,
  daysToSave,
  deleteCycle,
  deleteSession,
  draftAfterDelete,
  duplicateCycle,
  logList,
  moveCycleDay,
  moveCycleItem,
  movePendingDay,
  movePendingItem,
  newCycleDraft,
  openCycleDraft,
  pickDay,
  saveCycle,
  type CycleDraft,
} from "@/lib/cycles";
import {
  archiveRecord,
  cycById,
  defaultTpl,
  durOf,
  live,
  restoreRecord,
  sessionCount,
  setCycleDone,
  tplById,
  volText,
} from "@/lib/model";
import { logHero } from "@/lib/heroes";
import { PAGE_ROWS, paginate } from "@/lib/paging";
import { isTimerDay, timerSecs, toggled, type Timer } from "@/lib/timer";
import type { AppState, Cycle } from "@/lib/types";
import { plural, uid } from "@/lib/units";
import { pageSummary } from "@/lib/summary";
import {
  BackDropdownMenu,
  DotsIcon,
  GlassButton,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
  TINTED,
  TINTED_FILL,
  toast,
} from "@/ui";

type Change = (next: (current: AppState) => AppState) => void;

type Screen = { mode: "view"; id: string } | { mode: "edit"; draft: CycleDraft };

function CycleCard({
  data,
  c,
  timerDay,
  onMark,
}: {
  data: AppState;
  c: Cycle;
  timerDay: string;
  onMark: () => void;
}) {
  const t = tplById(data, c.templateId ?? "");
  const last = c.sessions
    .map((s) => s.date)
    .sort()
    .at(-1);
  return (
    <>
      <span className="truncate font-semibold">{c.name}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusPill c={c} />
        {timerDay && (
          <Pill color="blue">
            <span className="inline-flex items-center gap-1 [&_svg]:size-3.5">
              <ClockIcon />
              {timerDay}
            </span>
          </Pill>
        )}
        {!c.archived && (
          <button
            type="button"
            onClick={onMark}
            className="h-8 rounded-full px-3 text-sm font-medium text-blue-600 hover:bg-black/5 dark:text-blue-400 dark:hover:bg-white/10"
          >
            {c.done ? "Reopen" : "Mark done"}
          </button>
        )}
      </div>
      <p className="text-sm text-neutral-500">
        From {t ? t.name : "a deleted plan"} v{c.templateV ?? "?"} · started {c.created}
      </p>
      <p className="text-sm text-neutral-500">
        {c.sessions.length ? (
          <>
            {`${plural(c.sessions.length, "session")} · ${volText(data, c.sessions)} total`}
            <DurTag text={durOf(c.sessions)} />
            {` · last ${last}`}
          </>
        ) : (
          "No sessions yet"
        )}
        {c.archived ? ` · archived ${c.archived}` : ""}
      </p>
    </>
  );
}

/** The Log tab: cycles, their pages, and the session editor with the workout timer. */
export function LogTab({
  data,
  change,
  request,
}: {
  data: AppState;
  change: Change;
  request: CycleRequest | null;
}) {
  const [archived, setArchived] = useState(false);
  const [first, setFirst] = useState(0);
  const [reveal, setReveal] = useState("");
  const [screen, setScreen] = useState<Screen | null>(null);
  const [view, setView] = useView();
  const timer = useWorkoutTimer();
  const [draftTimer, setDraftTimer] = useState<Timer | null>(null);
  const [draftNow, setDraftNow] = useState(() => Date.now());
  const handoffRef = useRef<Timer | null>(null);
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const draftRunning = !!draftTimer?.since;
  useEffect(() => {
    if (!draftRunning) return;
    const id = setInterval(() => setDraftNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [draftRunning]);
  useEffect(() => {
    const pending = handoffRef.current;
    if (!pending || !data.cycles.some((c) => c.id === pending.cycleId)) return;
    handoffRef.current = null;
    // Wait for WorkoutTimerProvider's dataRef effect so syncLive sees the new cycle.
    queueMicrotask(() => {
      timer.start(pending.cycleId, pending.dayId, timerSecs(pending, Date.now()));
    });
  }, [data.cycles, timer]);

  const localTimer: LocalTimer = {
    timer: draftTimer,
    now: draftNow,
    start: (cycleId, dayId, secs) => {
      const t0 = Date.now();
      setDraftTimer({ cycleId, dayId, secs, since: t0 });
      setDraftNow(t0);
    },
    toggle: () => {
      setDraftTimer((cur) => (cur ? toggled(cur, Date.now()) : cur));
      setDraftNow(Date.now());
    },
    setPaused: (cycleId, dayId, secs) => {
      setDraftTimer(secs <= 0 ? null : { cycleId, dayId, secs, since: null });
      setDraftNow(Date.now());
    },
    clear: () => {
      setDraftTimer(null);
      setDraftNow(Date.now());
    },
  };

  const hasUnsaved = (draft: CycleDraft) =>
    cycleDirty(data, draft) ||
    (!!draft.pending && !!draftTimer && (!!draftTimer.since || draftTimer.secs > 0));

  const list = logList(data.cycles.filter((c) => !!c.archived === archived));
  const activeCount = live(data.cycles).length;
  const plan = defaultTpl(data);

  const closeTo = useCallback((id: string | null) => {
    setScreen(null);
    if (id) focusRow(id);
  }, []);

  const openEditor = (id: string, dayId?: string, state: AppState = data) => {
    const draft = openCycleDraft(
      state,
      id,
      dayId,
      timer.act?.c.id === id ? timer.act.day.id : null,
    );
    if (draft) setScreen({ mode: "edit", draft });
  };

  /* Another tab (the timer pill, an exercise's history) asked for a cycle. */
  useEffect(() => {
    if (!request) return;
    void (async () => {
      if (screen?.mode === "edit") {
        if (screen.draft.id === request.id && request.edit) {
          if (request.dayId)
            setScreen({ mode: "edit", draft: pickDay(data, screen.draft, request.dayId) });
          return;
        }
        if (
          hasUnsaved(screen.draft) &&
          !(await ask({ title: "Discard unsaved changes?", confirm: "Discard" }))
        )
          return;
        setDraftTimer(null);
      }
      if (request.edit) openEditor(request.id, request.dayId);
      else setScreen({ mode: "view", id: request.id });
    })();
    // Only a new request opens a page; the screen and data it reads are the ones of that moment.
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies
  }, [request]);

  const create = () => {
    const draft = newCycleDraft(data, uid());
    if (!draft) return;
    setDraftTimer(null);
    setScreen({ mode: "edit", draft });
  };

  const duplicate = (id: string) => {
    const copyId = uid();
    const made = duplicateCycle(data, id, copyId);
    change((s) => duplicateCycle(s, id, copyId).state);
    setReveal(copyId);
    openEditor(copyId, undefined, made.state);
  };

  const remove = async (id: string) => {
    const c = cycById(data, id);
    if (!c) return;
    const n = c.sessions.length;
    const picked = await confirmDelete(
      c.name,
      !!c.archived,
      n ? plural(n, "logged session") : "",
      n ? `Its ${plural(n, "logged session")} go with it.` : "",
    );
    if (!picked) return;
    change((s) => (picked === "archive" ? archiveRecord(s, "cyc", id) : deleteCycle(s, id)));
    setScreen(null);
  };

  const save = () => {
    if (screen?.mode !== "edit") return;
    const { draft } = screen;
    const bad = badDayId(draft);
    if (bad) {
      setScreen({ mode: "edit", draft: pickDay(data, draft, bad) });
      toast.error("A set can't be worked out: fix the field with the red ring (e.g. 16+2 or 3x5).");
      return;
    }
    const c = draft.pending ?? cycById(data, draft.id);
    if (!c) return;
    const activeClock = draft.pending ? draftTimer : timer.timer;
    const durs: Record<string, number> = {};
    let pausedTimerSaved = false;
    for (const dayId of daysToSave(draft)) {
      durs[dayId] = timerSecs(dayClock(c, dayId, draft.days[dayId], activeClock));
      if (!draft.pending && isTimerDay(timer.timer, c.id, dayId) && !timer.timer?.since)
        pausedTimerSaved = true;
    }
    change((s) => saveCycle(s, draft, durs));
    if (draft.pending) {
      if (draftTimer?.since) handoffRef.current = draftTimer;
      setDraftTimer(null);
    } else if (pausedTimerSaved) {
      // A paused timer's time is now on its session; a running one keeps ticking.
      timer.clear();
    }
    setReveal(draft.id);
    setScreen({ mode: "view", id: draft.id });
  };

  const cancelEdit = async () => {
    if (screen?.mode !== "edit") return;
    if (
      hasUnsaved(screen.draft) &&
      !(await ask({ title: "Discard unsaved changes?", confirm: "Discard" }))
    )
      return;
    setDraftTimer(null);
    if (screen.draft.pending) closeTo(null);
    else setScreen({ mode: "view", id: screen.draft.id });
  };

  const viewed = screen?.mode === "view" ? cycById(data, screen.id) : null;
  const edited =
    screen?.mode === "edit" ? (screen.draft.pending ?? cycById(data, screen.draft.id)) : null;

  return (
    <div className="flex flex-col gap-3">
      <TabHero
        page="log"
        summary={pageSummary(data, "log")}
        {...(archived
          ? {
              kicker: "Cycles · Archive",
              stats: [
                { value: String(data.cycles.length - activeCount), label: "archived" },
                {
                  value: String(sessionCount({ cycles: live(data.cycles) })),
                  label: "sessions logged",
                },
              ],
            }
          : logHero(data))}
      >
        <ListTools
          archived={archived}
          onArchived={(a) => {
            setArchived(a);
            setFirst(0);
          }}
          counts={{ active: activeCount, archived: data.cycles.length - activeCount }}
          view={view}
          onView={setView}
          newLabel="New cycle"
          newTitle={plan ? `New cycle from “${plan.name}” (N)` : "Create a plan first"}
          onNew={archived ? null : plan ? create : undefined}
        />
      </TabHero>
      {!archived && (
        <p className="text-sm text-neutral-500">
          {plan
            ? `New cycles start from your default plan, “${plan.name}”.`
            : data.templates.length
              ? "No active plan: create one, or restore one from the Plan tab’s Archive."
              : "Create a plan in the Plan tab first."}
        </p>
      )}
      {!list.length && (archived || plan) && (
        <p className="rounded-2xl bg-white p-4 text-sm text-neutral-500 dark:bg-neutral-900">
          {archived ? "No archived cycles." : "No cycles yet: start one from your default plan."}
        </p>
      )}

      <CardGrid view={view}>
        {(cols) => {
          const pg = paginate(list, cols, first, reveal);
          return (
            <>
              {pg.rows.map((c) => (
                <div
                  key={c.id}
                  className={c.done || c.archived ? "" : "rounded-[18px] ring-2 ring-blue-500/40"}
                >
                  <RowCard
                    id={c.id}
                    onOpen={() => setScreen({ mode: "view", id: c.id })}
                    onDelete={() => void remove(c.id)}
                    deleteLabel={c.archived ? "Delete forever" : "Delete cycle"}
                  >
                    <CycleCard
                      data={data}
                      c={c}
                      timerDay={timer.act?.c.id === c.id ? timer.act.day.name : ""}
                      onMark={() => change((s) => setCycleDone(s, c.id, !c.done))}
                    />
                  </RowCard>
                </div>
              ))}
              <div className="col-span-full">
                <Pager
                  label="Cycle pages"
                  page={pg.page}
                  pages={pg.pages}
                  onPage={(p) => {
                    setReveal("");
                    setFirst(p * PAGE_ROWS * cols);
                  }}
                />
              </div>
            </>
          );
        }}
      </CardGrid>

      {viewed && (
        <RecordPage
          key={viewed.id}
          crumb={viewed.archived ? "Log / Archive" : "Log"}
          title={
            <h2 className="text-[28px] leading-tight font-extrabold tracking-tight">
              {viewed.name}
            </h2>
          }
          onClose={() => closeTo(viewed.id)}
          keys={
            viewed.archived
              ? {
                  restore: () => {
                    change((s) => restoreRecord(s, "cyc", viewed.id));
                    setReveal(viewed.id);
                    closeTo(viewed.id);
                  },
                  delete: () => void remove(viewed.id),
                }
              : {
                  ...(viewed.done ? {} : { edit: () => openEditor(viewed.id) }),
                  done: () => change((s) => setCycleDone(s, viewed.id, !viewed.done)),
                  duplicate: () => duplicate(viewed.id),
                  delete: () => void remove(viewed.id),
                }
          }
          actions={
            viewed.archived ? (
              <>
                <GlassButton
                  material="tinted"
                  className={TINTED}
                  onClick={() => void remove(viewed.id)}
                >
                  Delete Forever
                </GlassButton>
                <GlassButton
                  material="tinted"
                  className="bg-blue-600 text-white"
                  onClick={() => {
                    change((s) => restoreRecord(s, "cyc", viewed.id));
                    setReveal(viewed.id);
                    closeTo(viewed.id);
                  }}
                >
                  Restore
                </GlassButton>
              </>
            ) : (
              <>
                {!viewed.done && (
                  <GlassButton
                    material="tinted"
                    className={TINTED}
                    onClick={() => openEditor(viewed.id)}
                  >
                    Edit
                  </GlassButton>
                )}
                <BackDropdownMenu over="edge">
                  <GlassDropdownMenuTrigger
                    aria-label="More actions"
                    data-glass-fill=""
                    className={`w-10 !px-0 ${TINTED_FILL}`}
                  >
                    <DotsIcon />
                  </GlassDropdownMenuTrigger>
                  <GlassDropdownMenuContent align="end">
                    <GlassDropdownMenuItem
                      onSelect={() => change((s) => setCycleDone(s, viewed.id, !viewed.done))}
                    >
                      {viewed.done ? "Reopen" : "Mark Done"}
                    </GlassDropdownMenuItem>
                    <GlassDropdownMenuItem onSelect={() => duplicate(viewed.id)}>
                      Duplicate
                    </GlassDropdownMenuItem>
                    <GlassDropdownMenuSeparator />
                    <GlassDropdownMenuItem destructive onSelect={() => void remove(viewed.id)}>
                      Delete
                    </GlassDropdownMenuItem>
                  </GlassDropdownMenuContent>
                </BackDropdownMenu>
              </>
            )
          }
        >
          {viewed.archived && (
            <p className="mb-3 rounded-2xl bg-white p-3 text-sm text-neutral-500 dark:bg-neutral-900">
              Archived {viewed.archived}. Hidden from lists and new use. Restore it to edit or use
              it again.
            </p>
          )}
          <CycleBody data={data} c={viewed} />
        </RecordPage>
      )}

      {screen?.mode === "edit" && edited && (
        <RecordPage
          key={`edit-${edited.id}`}
          crumb={
            screen.draft.pending
              ? "Log / New"
              : `Log / ${tplById(data, edited.templateId ?? "")?.name ?? "deleted plan"}`
          }
          title={
            <TitleField
              label="Cycle name"
              placeholder="Cycle name"
              value={screen.draft.name}
              onChange={(name) => setScreen({ mode: "edit", draft: { ...screen.draft, name } })}
            />
          }
          onClose={() => void cancelEdit()}
          onSave={save}
          actions={
            <GlassButton
              material="tinted"
              className="bg-blue-600 text-white"
              title="Save (⌘Enter)"
              onClick={save}
            >
              Save
            </GlassButton>
          }
        >
          <SessionEditorBody
            data={data}
            c={edited}
            draft={screen.draft}
            {...(screen.draft.pending ? { localTimer } : {})}
            update={(alter) =>
              setScreen((cur) =>
                cur?.mode === "edit" ? { mode: "edit", draft: alter(cur.draft) } : cur,
              )
            }
            onPickDay={(dayId) =>
              setScreen({ mode: "edit", draft: pickDay(data, screen.draft, dayId) })
            }
            onClear={() => {
              const { draft } = screen;
              const ds = draft.dayId ? draft.days[draft.dayId] : undefined;
              if (!ds || !draft.dayId) return;
              const cleared = { ...clearDay(data, edited, ds, draft.dayId), dirty: true };
              setScreen({
                mode: "edit",
                draft: { ...draft, days: { ...draft.days, [draft.dayId]: cleared } },
              });
            }}
            onMoveDay={(to) => {
              const at = edited.days.findIndex((d) => d.id === screen.draft.dayId);
              if (screen.draft.pending)
                setScreen((cur) =>
                  cur?.mode === "edit"
                    ? { mode: "edit", draft: movePendingDay(cur.draft, at, to) }
                    : cur,
                );
              else change((s) => moveCycleDay(s, edited.id, at, to));
            }}
            onMoveItem={(from, to) => {
              const dayId = screen.draft.dayId;
              if (!dayId) return;
              if (screen.draft.pending)
                setScreen((cur) =>
                  cur?.mode === "edit"
                    ? { mode: "edit", draft: movePendingItem(cur.draft, dayId, from, to) }
                    : cur,
                );
              else change((s) => moveCycleItem(s, edited.id, dayId, from, to));
            }}
            onDeleteSession={async (date, dayId) => {
              const agreed = await ask({
                title: `Delete the session of ${date}?`,
                description: "Its logged sets go with it. You can’t undo this.",
                confirm: "Delete",
              });
              if (!agreed) return;
              change((s) => deleteSession(s, edited.id, date, dayId));
              // The data and draft of now, not of before the alert.
              const after = deleteSession(dataRef.current, edited.id, date, dayId);
              setScreen((cur) =>
                cur?.mode === "edit" && cur.draft.id === edited.id
                  ? { ...cur, draft: draftAfterDelete(after, cur.draft, dayId) }
                  : cur,
              );
            }}
          />
        </RecordPage>
      )}
    </div>
  );
}
