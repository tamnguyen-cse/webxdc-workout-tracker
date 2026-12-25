import { useContext, useEffect, useRef, useState } from "react";

import { CycleBody, StatusPill } from "@/components/cycle-page";
import { ClockIcon } from "@/components/icons";
import { VisibleContext, type CycleRequest } from "@/components/nav";
import { PAGE } from "@/components/pages";
import { DurTag, Pill } from "@/components/pills";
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
import { logHero } from "@/lib/heroes";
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
import { pageSummary } from "@/lib/summary";
import { isTimerDay, timerSecs, toggled, type Timer } from "@/lib/timer";
import type { AppState, Cycle } from "@/lib/types";
import { plural, uid } from "@/lib/units";
import {
  AFTER_DIALOG_MS,
  EditorPage,
  EmptyPanel,
  GlassMenuGroup,
  GlassMenuItem,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GrowingList,
  ListTools,
  RecordPage,
  RowCard,
  TabHero,
  TitleField,
  ask,
  confirmDelete,
  confirmDiscard,
  toast,
} from "@/ui";

type Change = (next: (current: AppState) => AppState) => void;

const notify = (msg: string) => void setTimeout(() => toast.success(msg), AFTER_DIALOG_MS);

type Screen = { mode: "view"; id: string } | { mode: "edit"; draft: CycleDraft };

function CycleCard({ data, c, timerDay }: { data: AppState; c: Cycle; timerDay: string }) {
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
  const visible = useContext(VisibleContext);
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [saveError, setSaveError] = useState("");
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

  const q = query.trim().toLowerCase();
  const list = logList(data.cycles.filter((c) => !!c.archived === archived)).filter((c) => {
    if (!q) return true;
    const planName = tplById(data, c.templateId ?? "")?.name.toLowerCase() ?? "";
    return c.name.toLowerCase().includes(q) || planName.includes(q);
  });
  const activeCount = live(data.cycles).length;
  const plan = defaultTpl(data);

  const openEditor = (id: string, dayId?: string, state: AppState = data) => {
    const draft = openCycleDraft(
      state,
      id,
      dayId,
      timer.act?.c.id === id ? timer.act.day.id : null,
    );
    setSaveError("");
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
        if (hasUnsaved(screen.draft) && !(await confirmDiscard())) return;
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
    setSaveError("");
    setScreen({ mode: "edit", draft });
  };

  const duplicate = (id: string) => {
    const copyId = uid();
    const made = duplicateCycle(data, id, copyId);
    change((s) => duplicateCycle(s, id, copyId).state);
    openEditor(copyId, undefined, made.state);
    notify("Cycle duplicated");
  };

  const remove = async (id: string) => {
    const c = cycById(data, id);
    if (!c) return;
    const n = c.sessions.length;
    const picked = await confirmDelete({
      name: c.name,
      canArchive: !c.archived,
      uses: n ? plural(n, "logged session") : undefined,
      detail: n ? `Its ${plural(n, "logged session")} go with it.` : undefined,
    });
    if (!picked) return;
    change((s) => (picked === "archive" ? archiveRecord(s, "cyc", id) : deleteCycle(s, id)));
    setScreen(null);
    notify(picked === "archive" ? "Cycle archived" : "Cycle deleted");
  };

  const save = () => {
    if (screen?.mode !== "edit") return;
    const { draft } = screen;
    const bad = badDayId(draft);
    if (bad) {
      setScreen({ mode: "edit", draft: pickDay(data, draft, bad) });
      setSaveError(
        "A set can’t be worked out: fix the field with the red ring (e.g. 16+2 or 3x5).",
      );
      return;
    }
    const c = draft.pending ?? cycById(data, draft.id);
    if (!c) return;
    setSaveError("");
    const activeClock = draft.pending ? draftTimer : timer.timer;
    const durs: Record<string, number> = {};
    let pausedTimerSaved = false;
    for (const dayId of daysToSave(draft)) {
      durs[dayId] = timerSecs(dayClock(c, dayId, draft.days[dayId], activeClock));
      if (!draft.pending && isTimerDay(timer.timer, c.id, dayId) && !timer.timer?.since)
        pausedTimerSaved = true;
    }
    const isNew = !!draft.pending;
    change((s) => saveCycle(s, draft, durs));
    if (draft.pending) {
      if (draftTimer?.since) handoffRef.current = draftTimer;
      setDraftTimer(null);
    } else if (pausedTimerSaved) {
      // A paused timer's time is now on its session; a running one keeps ticking.
      timer.clear();
    }
    setScreen({ mode: "view", id: draft.id });
    notify(isNew ? "Cycle added" : "Cycle saved");
  };

  const closeEditor = () => {
    if (screen?.mode !== "edit") return;
    setSaveError("");
    setDraftTimer(null);
    if (screen.draft.pending) setScreen(null);
    else setScreen({ mode: "view", id: screen.draft.id });
  };

  const viewed = visible && screen?.mode === "view" ? cycById(data, screen.id) : null;
  const editing = visible && screen?.mode === "edit" ? screen : null;
  const edited = editing ? (editing.draft.pending ?? cycById(data, editing.draft.id)) : null;

  return (
    <div className="flex flex-col gap-3">
      <TabHero
        tone="blue"
        icon={PAGE.log.icon}
        title={PAGE.log.title}
        summary={pageSummary(data, "log")}
        {...(archived
          ? {
              kicker: "Archive",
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
          query={query}
          onQuery={setQuery}
          searchLabel="Search cycles"
          menuChanged={archived}
          menu={
            <>
              <GlassMenuGroup>
                <GlassMenuLabel>Show</GlassMenuLabel>
                <GlassMenuRadioGroup
                  value={archived ? "archive" : "active"}
                  onValueChange={(v) => setArchived(v === "archive")}
                >
                  <GlassMenuRadioItem value="active">Active ({activeCount})</GlassMenuRadioItem>
                  <GlassMenuRadioItem value="archive">
                    Archive ({data.cycles.length - activeCount})
                  </GlassMenuRadioItem>
                </GlassMenuRadioGroup>
              </GlassMenuGroup>
              {archived && (
                <>
                  <GlassMenuSeparator />
                  <GlassMenuItem onSelect={() => setArchived(false)}>Reset filters</GlassMenuItem>
                </>
              )}
            </>
          }
          newLabel="New cycle"
          onNew={archived || !plan ? null : create}
        />
      </TabHero>

      {!list.length ? (
        <EmptyPanel>
          {query
            ? `No cycles match “${query}”.`
            : archived
              ? "Nothing archived."
              : plan
                ? "No cycles yet. Add one with +."
                : "Create a plan in the Plan tab first."}
        </EmptyPanel>
      ) : (
        <GrowingList items={list} step={10} resetKey={`${archived}|${query}`} keyOf={(c) => c.id}>
          {(c) => (
            <div className={c.done || c.archived ? "" : "rounded-2xl ring-2 ring-blue-500/40"}>
              <RowCard
                name={c.name}
                onOpen={() => setScreen({ mode: "view", id: c.id })}
                onDelete={() => void remove(c.id)}
              >
                <CycleCard
                  data={data}
                  c={c}
                  timerDay={timer.act?.c.id === c.id ? timer.act.day.name : ""}
                />
              </RowCard>
            </div>
          )}
        </GrowingList>
      )}

      {viewed && (
        <RecordPage
          key={viewed.id}
          crumb={viewed.archived ? "Log / Archive" : "Log"}
          title={viewed.name}
          onClose={() => setScreen(null)}
          {...(viewed.archived
            ? {
                onRestore: () => {
                  change((s) => restoreRecord(s, "cyc", viewed.id));
                  setScreen(null);
                  notify("Cycle restored");
                },
                onDelete: () => void remove(viewed.id),
              }
            : viewed.done
              ? {
                  onEdit: () => {
                    change((s) => setCycleDone(s, viewed.id, false));
                    notify("Cycle reopened");
                  },
                  editLabel: "Reopen",
                  onDuplicate: () => duplicate(viewed.id),
                  onDelete: () => void remove(viewed.id),
                }
              : {
                  onEdit: () => openEditor(viewed.id),
                  onDuplicate: () => duplicate(viewed.id),
                  onDelete: () => void remove(viewed.id),
                  actions: [
                    {
                      label: "Mark done",
                      run: () => {
                        change((s) => setCycleDone(s, viewed.id, true));
                        notify("Cycle marked done");
                      },
                    },
                  ],
                })}
        >
          {viewed.archived && (
            <p className="rounded-2xl bg-white p-3 text-sm text-neutral-500 dark:bg-neutral-900">
              Archived {viewed.archived}. Hidden from lists and new use. Restore it to edit or use
              it again.
            </p>
          )}
          <CycleBody
            data={data}
            c={viewed}
            onMarkDone={() => {
              change((s) => setCycleDone(s, viewed.id, true));
              notify("Cycle marked done");
            }}
          />
        </RecordPage>
      )}

      {editing && edited && (
        <EditorPage
          key={`edit-${edited.id}`}
          crumb={
            editing.draft.pending
              ? "Log / New"
              : `Log / ${tplById(data, edited.templateId ?? "")?.name ?? "deleted plan"}`
          }
          dirty={hasUnsaved(editing.draft)}
          onSave={save}
          onClose={closeEditor}
        >
          <TitleField
            placeholder="New cycle"
            value={editing.draft.name}
            onChange={(name) =>
              setScreen((cur) =>
                cur?.mode === "edit" ? { mode: "edit", draft: { ...cur.draft, name } } : cur,
              )
            }
          />
          <SessionEditorBody
            data={data}
            c={edited}
            draft={editing.draft}
            error={saveError || undefined}
            {...(editing.draft.pending ? { localTimer } : {})}
            update={(alter) => {
              if (saveError) setSaveError("");
              setScreen((cur) =>
                cur?.mode === "edit" ? { mode: "edit", draft: alter(cur.draft) } : cur,
              );
            }}
            onPickDay={(dayId) => {
              if (saveError) setSaveError("");
              setScreen({ mode: "edit", draft: pickDay(data, editing.draft, dayId) });
            }}
            onClear={() => {
              const { draft } = editing;
              const ds = draft.dayId ? draft.days[draft.dayId] : undefined;
              if (!ds || !draft.dayId) return;
              const cleared = { ...clearDay(data, edited, ds, draft.dayId), dirty: true };
              setScreen({
                mode: "edit",
                draft: { ...draft, days: { ...draft.days, [draft.dayId]: cleared } },
              });
            }}
            onMoveDay={(to) => {
              const at = edited.days.findIndex((d) => d.id === editing.draft.dayId);
              if (editing.draft.pending)
                setScreen((cur) =>
                  cur?.mode === "edit"
                    ? { mode: "edit", draft: movePendingDay(cur.draft, at, to) }
                    : cur,
                );
              else change((s) => moveCycleDay(s, edited.id, at, to));
            }}
            onMoveItem={(from, to) => {
              const dayId = editing.draft.dayId;
              if (!dayId) return;
              if (editing.draft.pending)
                setScreen((cur) =>
                  cur?.mode === "edit"
                    ? { mode: "edit", draft: movePendingItem(cur.draft, dayId, from, to) }
                    : cur,
                );
              else change((s) => moveCycleItem(s, edited.id, dayId, from, to));
            }}
            onDeleteSession={async (date, dayId) => {
              const agreed = await ask(
                `Delete the session of ${date}?`,
                "Its logged sets go with it. You can’t undo this.",
                "Delete",
              );
              if (!agreed) return;
              change((s) => deleteSession(s, edited.id, date, dayId));
              // The data and draft of now, not of before the alert.
              const after = deleteSession(dataRef.current, edited.id, date, dayId);
              setScreen((cur) =>
                cur?.mode === "edit" && cur.draft.id === edited.id
                  ? { ...cur, draft: draftAfterDelete(after, cur.draft, dayId) }
                  : cur,
              );
              notify("Session deleted");
            }}
          />
        </EditorPage>
      )}
    </div>
  );
}
