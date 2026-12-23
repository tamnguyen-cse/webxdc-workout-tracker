import { useCallback, useState } from "react";

import { ask } from "@/components/ask-dialog";
import { confirmDelete } from "@/components/confirm-delete";
import { ExerciseEditorBody, TitleField } from "@/components/exercise-editor";
import { ExerciseBody } from "@/components/exercise-page";
import { CardGrid, Pager, RowCard, focusRow, useView } from "@/components/list-tools";
import { useNav } from "@/components/nav";
import { BwPill, LevelPill, VideoLink } from "@/components/pills";
import { RecordPage } from "@/components/record-page";
import { ListTools, TabHero } from "@/components/tab-hero";
import {
  archiveExercise,
  blankDraft,
  deleteExercise,
  draftOf,
  duplicateExercise,
  exerciseDirty,
  libraryList,
  planDayRefs,
  plansUsing,
  saveExercise,
  type ExerciseDraft,
} from "@/lib/library";
import { isTime } from "@/lib/migrations";
import {
  cyclesUsing,
  hasLoggedSets,
  library,
  libraryEx,
  live,
  restoreRecord,
  usedIn,
} from "@/lib/model";
import { workoutHero } from "@/lib/heroes";
import { PAGE_ROWS, paginate } from "@/lib/paging";
import type { AppState, Exercise } from "@/lib/types";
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

/** What sits over the list: an exercise's page, or the editor (from its page, or for a new one). */
type Screen =
  | { mode: "view"; id: string }
  | { mode: "edit"; id: string | null; draft: ExerciseDraft; fromView: boolean };

function ExerciseCard({ data, x }: { data: AppState; x: Exercise }) {
  const days = usedIn(data, x.id);
  const cycles = cyclesUsing(data, x.id);
  return (
    <>
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="truncate font-semibold">{x.name}</span>
        <VideoLink url={x.video} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <LevelPill levels={data.settings.levels} level={x.level} />
        <BwPill bw={x.bw} />
      </div>
      <p className="text-sm text-neutral-500">
        {isTime(x) ? "Counted by time (s)" : "Counted by reps"}
        {days.length ? ` · used in ${days.join(", ")}` : " · not in any day yet"}
        {cycles ? ` · ${plural(cycles, "cycle")}` : ""}
        {x.archived ? ` · archived ${x.archived}` : ""}
      </p>
      {x.notes && <p className="line-clamp-3 text-sm whitespace-pre-line">{x.notes}</p>}
    </>
  );
}

/** The Workout tab: the exercise library, its pages and its editor. */
export function WorkoutTab({ data, change }: { data: AppState; change: Change }) {
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [first, setFirst] = useState(0);
  const [reveal, setReveal] = useState("");
  const [screen, setScreen] = useState<Screen | null>(null);
  const [view, setView] = useView();
  const nav = useNav();

  const all = library(data);
  const shelf = all.filter((x) => !!x.archived === archived);
  const list = libraryList(shelf, query);
  const activeCount = live(all).length;

  const closeTo = useCallback((id: string | null) => {
    setScreen(null);
    if (id) focusRow(id);
  }, []);

  const openEditor = (id: string | null, fromView: boolean) => {
    const x = id ? libraryEx(data, id) : null;
    setScreen({ mode: "edit", id, draft: x ? draftOf(x) : blankDraft(data), fromView });
  };

  const remove = async (id: string) => {
    const x = libraryEx(data, id);
    if (!x) return;
    const refs = planDayRefs(data, id);
    const cyc = cyclesUsing(data, id);
    const uses = [refs && plural(refs, "plan day"), cyc && plural(cyc, "cycle")]
      .filter(Boolean)
      .join(" and ");
    const plans = plansUsing(data, id)
      .map((name) => `“${name}”`)
      .join(", ");
    const archiving =
      plans && !x.archived ? `It also leaves ${plans}, and restoring does not put it back. ` : "";
    const detail =
      archiving +
      (uses ? `Deleting removes it from ${uses}. ` : "Deleting is for good. ") +
      "Sets already logged stay; its page and charts do not.";
    const picked = await confirmDelete(x.name, !!x.archived, "", detail);
    if (!picked) return;
    change((s) => (picked === "archive" ? archiveExercise(s, id) : deleteExercise(s, id)));
    setScreen(null);
  };

  const duplicate = (id: string) => {
    const copyId = uid();
    const copy = duplicateExercise(data, id, copyId);
    change((s) => duplicateExercise(s, id, copyId).state);
    // the copy's editor replaces the source's page; closing it lists exercises
    const x = libraryEx(copy.state, copyId);
    if (x) setScreen({ mode: "edit", id: copyId, draft: draftOf(x), fromView: false });
  };

  const save = () => {
    if (screen?.mode !== "edit") return;
    const savedId = screen.id ?? uid();
    const { draft } = screen;
    try {
      saveExercise(data, screen.id, draft, savedId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
      // A set logged while the editor was open locks the unit: the draft goes back to it.
      const x = screen.id ? libraryEx(data, screen.id) : null;
      if (x && hasLoggedSets(data, x.id))
        setScreen({ ...screen, draft: { ...draft, by: draftOf(x).by } });
      return;
    }
    change((s) => saveExercise(s, screen.id, draft, savedId).state);
    setReveal(savedId);
    if (screen.fromView && screen.id) setScreen({ mode: "view", id: screen.id });
    else closeTo(savedId);
  };

  const cancelEdit = async () => {
    if (screen?.mode !== "edit") return;
    const x = screen.id ? libraryEx(data, screen.id) : null;
    if (
      exerciseDirty(screen.draft, x) &&
      !(await ask({ title: "Discard unsaved changes?", confirm: "Discard" }))
    )
      return;
    if (screen.fromView && screen.id) setScreen({ mode: "view", id: screen.id });
    else closeTo(screen.id);
  };

  const viewed = screen?.mode === "view" ? libraryEx(data, screen.id) : null;

  return (
    <div className="flex flex-col gap-3">
      <TabHero
        page="workout"
        summary={pageSummary(data, "workout")}
        {...(archived
          ? {
              kicker: "Archive",
              stats: [
                { value: String(all.length - activeCount), label: "archived" },
                {
                  value: String(data.settings.levels.length),
                  label: data.settings.levels.length === 1 ? "level" : "levels",
                },
              ],
            }
          : workoutHero(data))}
      >
        <ListTools
          search={{
            label: "Search exercises",
            query,
            onQuery: (q) => {
              setQuery(q);
              setFirst(0);
            },
          }}
          archived={archived}
          onArchived={(a) => {
            setArchived(a);
            setFirst(0);
          }}
          counts={{ active: activeCount, archived: all.length - activeCount }}
          view={view}
          onView={setView}
          newLabel="New exercise"
          onNew={archived ? null : () => openEditor(null, false)}
        />
      </TabHero>
      <p className="text-sm text-neutral-500">
        The exercise library, by level then name. Plan days and logs only reference these, so a
        name, level or note edited here changes everywhere at once; sets, targets and weight are set
        in each plan.
      </p>

      {!list.length && (
        <p className="rounded-2xl bg-white p-4 text-sm text-neutral-500 dark:bg-neutral-900">
          {query
            ? `No exercises match “${query}”.`
            : archived
              ? "No archived exercises."
              : "No exercises yet: add the first one."}
        </p>
      )}
      <CardGrid view={view}>
        {(cols) => {
          const pg = paginate(list, cols, first, reveal);
          return (
            <>
              {pg.rows.map((x) => (
                <RowCard
                  key={x.id}
                  id={x.id}
                  onOpen={() => setScreen({ mode: "view", id: x.id })}
                  onDelete={() => void remove(x.id)}
                  deleteLabel={x.archived ? "Delete forever" : "Delete from the library"}
                >
                  <ExerciseCard data={data} x={x} />
                </RowCard>
              ))}
              <div className="col-span-full">
                <Pager
                  label="Exercise pages"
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
          crumb={viewed.archived ? "Workout / Archive" : "Workout"}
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
                    change((s) => restoreRecord(s, "ex", viewed.id));
                    setReveal(viewed.id);
                    closeTo(viewed.id);
                  },
                  delete: () => void remove(viewed.id),
                }
              : {
                  edit: () => openEditor(viewed.id, true),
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
                    change((s) => restoreRecord(s, "ex", viewed.id));
                    setReveal(viewed.id);
                    closeTo(viewed.id);
                  }}
                >
                  Restore
                </GlassButton>
              </>
            ) : (
              <>
                <GlassButton
                  material="tinted"
                  className={TINTED}
                  onClick={() => openEditor(viewed.id, true)}
                >
                  Edit
                </GlassButton>
                <BackDropdownMenu over="edge">
                  <GlassDropdownMenuTrigger
                    aria-label="More actions"
                    data-glass-fill=""
                    className={`w-10 !px-0 ${TINTED_FILL}`}
                  >
                    <DotsIcon />
                  </GlassDropdownMenuTrigger>
                  <GlassDropdownMenuContent align="end">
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
          <ExerciseBody
            data={data}
            x={viewed}
            onOpenCycle={(id) => {
              setScreen(null);
              nav.openCycle(id);
            }}
            onAnalytics={
              viewed.archived
                ? null
                : () => {
                    setScreen(null);
                    nav.openAnalytics(viewed.id);
                  }
            }
          />
        </RecordPage>
      )}

      {screen?.mode === "edit" && (
        <RecordPage
          key={`edit-${screen.id ?? "new"}`}
          crumb={`Workout / ${screen.id ? "Edit" : "New"}`}
          title={
            <TitleField
              label="Exercise name"
              placeholder="New exercise"
              value={screen.draft.name}
              onChange={(name) => setScreen({ ...screen, draft: { ...screen.draft, name } })}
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
          <ExerciseEditorBody
            data={data}
            id={screen.id}
            draft={screen.draft}
            onDraft={(alter) =>
              setScreen((cur) => (cur?.mode === "edit" ? { ...cur, draft: alter(cur.draft) } : cur))
            }
          />
        </RecordPage>
      )}
    </div>
  );
}
