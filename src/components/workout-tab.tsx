import { useContext, useState } from "react";

import { ExerciseEditorBody } from "@/components/exercise-editor";
import { ExerciseBody } from "@/components/exercise-page";
import { VisibleContext, useNav } from "@/components/nav";
import { PAGE } from "@/components/pages";
import { BwPill, LevelPill } from "@/components/pills";
import { workoutHero } from "@/lib/heroes";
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
import { pageSummary } from "@/lib/summary";
import type { AppState, Exercise } from "@/lib/types";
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
  confirmDelete,
  toast,
} from "@/ui";

type Change = (next: (current: AppState) => AppState) => void;

const notify = (msg: string) => void setTimeout(() => toast.success(msg), AFTER_DIALOG_MS);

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
        {x.video && (
          <span className="shrink-0 text-xs text-blue-600 dark:text-blue-400">▶ video</span>
        )}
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
      {x.notes && <p className="line-clamp-2 text-sm whitespace-pre-line">{x.notes}</p>}
    </>
  );
}

/** The Workout tab: the exercise library, its pages and its editor. */
export function WorkoutTab({ data, change }: { data: AppState; change: Change }) {
  const visible = useContext(VisibleContext);
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [nameError, setNameError] = useState("");
  const nav = useNav();

  const all = library(data);
  const shelf = all.filter((x) => !!x.archived === archived);
  const list = libraryList(shelf, query);
  const activeCount = live(all).length;

  const openEditor = (id: string | null, fromView: boolean) => {
    const x = id ? libraryEx(data, id) : null;
    setNameError("");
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
      (uses ? `Deleting removes it from ${uses}. ` : "") +
      "Sets already logged stay; its page and charts do not.";
    const picked = await confirmDelete({
      name: x.name,
      canArchive: !x.archived,
      detail,
    });
    if (!picked) return;
    change((s) => (picked === "archive" ? archiveExercise(s, id) : deleteExercise(s, id)));
    setScreen(null);
    notify(picked === "archive" ? "Exercise archived" : "Exercise deleted");
  };

  const duplicate = (id: string) => {
    const copyId = uid();
    const copy = duplicateExercise(data, id, copyId);
    change((s) => duplicateExercise(s, id, copyId).state);
    const x = libraryEx(copy.state, copyId);
    setNameError("");
    if (x) setScreen({ mode: "edit", id: copyId, draft: draftOf(x), fromView: false });
    notify("Exercise duplicated");
  };

  const save = () => {
    if (screen?.mode !== "edit") return;
    const savedId = screen.id ?? uid();
    const { draft } = screen;
    try {
      saveExercise(data, screen.id, draft, savedId);
    } catch (error) {
      setNameError(error instanceof Error ? error.message : String(error));
      // A set logged while the editor was open locks the unit: the draft goes back to it.
      const x = screen.id ? libraryEx(data, screen.id) : null;
      if (x && hasLoggedSets(data, x.id))
        setScreen({ ...screen, draft: { ...draft, by: draftOf(x).by } });
      return;
    }
    setNameError("");
    change((s) => saveExercise(s, screen.id, draft, savedId).state);
    const isNew = screen.id === null;
    if (screen.fromView && screen.id) setScreen({ mode: "view", id: screen.id });
    else setScreen(null);
    notify(isNew ? "Exercise added" : "Exercise saved");
  };

  const closeEditor = () => {
    if (screen?.mode !== "edit") return;
    setNameError("");
    if (screen.fromView && screen.id) setScreen({ mode: "view", id: screen.id });
    else setScreen(null);
  };

  const viewed = visible && screen?.mode === "view" ? libraryEx(data, screen.id) : null;
  const editing = visible && screen?.mode === "edit" ? screen : null;
  const savedEdit = editing?.id ? libraryEx(data, editing.id) : null;

  return (
    <div className="flex flex-col gap-3">
      <TabHero
        tone="orange"
        icon={PAGE.workout.icon}
        title={PAGE.workout.title}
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
          query={query}
          onQuery={setQuery}
          searchLabel="Search exercises"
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
                    Archive ({all.length - activeCount})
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
          newLabel="New exercise"
          onNew={archived ? null : () => openEditor(null, false)}
        />
      </TabHero>

      {!list.length ? (
        <EmptyPanel>
          {query
            ? `No exercises match “${query}”.`
            : archived
              ? "Nothing archived."
              : "No exercises yet. Add one with +."}
        </EmptyPanel>
      ) : (
        <GrowingList items={list} step={10} resetKey={`${archived}|${query}`} keyOf={(x) => x.id}>
          {(x) => (
            <RowCard
              name={x.name}
              onOpen={() => setScreen({ mode: "view", id: x.id })}
              onDelete={() => void remove(x.id)}
            >
              <ExerciseCard data={data} x={x} />
            </RowCard>
          )}
        </GrowingList>
      )}

      {viewed && (
        <RecordPage
          key={viewed.id}
          crumb={viewed.archived ? "Workout / Archive" : "Workout"}
          title={viewed.name}
          onClose={() => setScreen(null)}
          {...(viewed.archived
            ? {
                onRestore: () => {
                  change((s) => restoreRecord(s, "ex", viewed.id));
                  setScreen(null);
                  notify("Exercise restored");
                },
                onDelete: () => void remove(viewed.id),
              }
            : {
                onEdit: () => openEditor(viewed.id, true),
                onDuplicate: () => duplicate(viewed.id),
                onDelete: () => void remove(viewed.id),
              })}
        >
          {viewed.archived && (
            <p className="rounded-2xl bg-white p-3 text-sm text-neutral-500 dark:bg-neutral-900">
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

      {editing && (
        <EditorPage
          key={`edit-${editing.id ?? "new"}`}
          crumb={`Workout / ${editing.id ? "Edit" : "New"}`}
          dirty={exerciseDirty(editing.draft, savedEdit)}
          onSave={save}
          onClose={closeEditor}
        >
          <TitleField
            placeholder="New exercise"
            value={editing.draft.name}
            error={nameError || undefined}
            onChange={(name) => {
              if (nameError) setNameError("");
              setScreen((cur) =>
                cur?.mode === "edit" ? { ...cur, draft: { ...cur.draft, name } } : cur,
              );
            }}
          />
          <ExerciseEditorBody
            data={data}
            id={editing.id}
            draft={editing.draft}
            onDraft={(alter) =>
              setScreen((cur) => (cur?.mode === "edit" ? { ...cur, draft: alter(cur.draft) } : cur))
            }
          />
        </EditorPage>
      )}
    </div>
  );
}
