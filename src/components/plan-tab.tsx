import { useCallback, useState } from "react";

import { ask } from "@/components/ask-dialog";
import { confirmDelete } from "@/components/confirm-delete";
import { TitleField } from "@/components/exercise-editor";
import { StarIcon } from "@/components/icons";
import { CardGrid, Pager, RowCard, focusRow, useView } from "@/components/list-tools";
import { PlanEditorBody } from "@/components/plan-editor";
import { PlanBody } from "@/components/plan-page";
import { Pill } from "@/components/pills";
import { RecordPage } from "@/components/record-page";
import { ListTools, TabHero } from "@/components/tab-hero";
import {
  archiveRecord,
  curV,
  defaultTpl,
  exCount,
  live,
  restoreRecord,
  tplById,
} from "@/lib/model";
import { planHero } from "@/lib/heroes";
import { PAGE_ROWS, paginate } from "@/lib/paging";
import {
  cyclesFrom,
  deletePlan,
  deleteVersion,
  duplicatePlan,
  newPlanDraft,
  nextVersion,
  openPlanDraft,
  planDirty,
  planList,
  planProblem,
  quickCreate,
  renamePlanDraft,
  replacePlanDraft,
  savePlan,
  setDefault,
  setQuick,
  showPlanDay,
  type PlanDraft,
  type QuickDraft,
} from "@/lib/plans";
import type { AppState, Template } from "@/lib/types";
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

type Screen =
  | { mode: "view"; id: string; ver: number }
  | {
      mode: "edit";
      draft: PlanDraft;
      dayId: string | null;
      quick: QuickDraft | null;
      /** The page to go back to, with the version to show there. */
      fromView: boolean;
    };

type EditScreen = Extract<Screen, { mode: "edit" }>;

function PlanCard({ data, t, isDefault }: { data: AppState; t: Template; isDefault: boolean }) {
  const v = curV(t);
  return (
    <>
      <span className="truncate font-semibold">{t.name}</span>
      {isDefault && (
        <div>
          <Pill color="blue">default</Pill>
        </div>
      )}
      <p className="text-sm text-neutral-500">
        {plural(v.days.length, "day")} · {plural(exCount(data, v.days), "exercise")} · version {v.v}{" "}
        of {t.versions.length}
        {t.updated ? ` · updated ${t.updated}` : ""}
        {t.archived ? ` · archived ${t.archived}` : ""}
      </p>
    </>
  );
}

/** The Plan tab: plans, their pages and the plan editor. */
export function PlanTab({ data, change }: { data: AppState; change: Change }) {
  const [archived, setArchived] = useState(false);
  const [first, setFirst] = useState(0);
  const [reveal, setReveal] = useState("");
  const [screen, setScreen] = useState<Screen | null>(null);
  /** Changes the editor's screen from its latest value. */
  const editScreen = useCallback(
    (alter: (cur: EditScreen) => EditScreen) =>
      setScreen((cur) => (cur?.mode === "edit" ? alter(cur) : cur)),
    [],
  );
  const [view, setView] = useView();

  const list = planList(data.templates.filter((t) => !!t.archived === archived));
  const activeCount = live(data.templates).length;
  const defaultPlan = defaultTpl(data);

  const closeTo = useCallback((id: string | null) => {
    setScreen(null);
    if (id) focusRow(id);
  }, []);

  const openView = (id: string, ver?: number) => {
    const t = tplById(data, id);
    if (t) setScreen({ mode: "view", id, ver: ver ?? curV(t).v });
  };

  const openEditor = (t: Template, ver: number | undefined, isNew: boolean, fromView: boolean) => {
    const draft = openPlanDraft(t, ver, isNew);
    setScreen({ mode: "edit", draft, dayId: draft.days[0]?.id ?? null, quick: null, fromView });
  };

  const create = () => {
    const draft = newPlanDraft({ plan: uid(), day: uid() });
    setScreen({
      mode: "edit",
      draft,
      dayId: draft.days[0]?.id ?? null,
      quick: null,
      fromView: false,
    });
  };

  const duplicate = (id: string, ver: number) => {
    const copyId = uid();
    const made = duplicatePlan(data, id, ver, undefined, copyId);
    change((s) => duplicatePlan(s, id, ver, undefined, copyId).state);
    setReveal(copyId);
    const t = tplById(made.state, copyId);
    if (t) openEditor(t, undefined, false, false);
  };

  const remove = async (id: string, ver: number | null) => {
    const t = tplById(data, id);
    if (!t) return;
    const version = ver === null ? undefined : t.versions.find((x) => x.v === ver);
    if (version && t.versions.length > 1 && !t.archived) {
      const agreed = await ask({
        title: `Delete version v${version.v} of “${t.name}”?`,
        description: "Cycles created from it keep their own copy.",
        confirm: "Delete Version",
      });
      if (!agreed) return;
      change((s) => deleteVersion(s, id, version.v));
      const left = t.versions.filter((x) => x.v !== version.v);
      setScreen({ mode: "view", id, ver: left[left.length - 1].v });
      return;
    }
    const cyc = cyclesFrom(data, id);
    const picked = await confirmDelete(
      t.name,
      !!t.archived,
      cyc ? plural(cyc, "cycle") : "",
      "Cycles already created from it keep their own copy.",
    );
    if (!picked) return;
    change((s) => (picked === "archive" ? archiveRecord(s, "tpl", id) : deletePlan(s, id)));
    setScreen(null);
  };

  const save = () => {
    if (screen?.mode !== "edit") return;
    const { draft } = screen;
    const problem = planProblem(data, draft);
    if (problem) {
      setScreen({ ...screen, dayId: problem.day.id, quick: null });
      toast.error(problem.message);
      return;
    }
    const t = tplById(data, draft.id);
    const shownV = draft.isNew && t ? nextVersion(data, t) : draft.viewV;
    change((s) => savePlan(s, draft).state);
    setReveal(draft.id);
    if (screen.fromView) setScreen({ mode: "view", id: draft.id, ver: shownV });
    else closeTo(draft.id);
  };

  const cancelEdit = async () => {
    if (screen?.mode !== "edit") return;
    const { draft } = screen;
    const dirty = planDirty(data, draft);
    if (dirty && !(await ask({ title: "Discard unsaved changes?", confirm: "Discard" }))) return;
    if (screen.fromView) setScreen({ mode: "view", id: draft.id, ver: draft.viewV });
    else closeTo(draft.id);
  };

  const quickAdd = () => {
    if (screen?.mode !== "edit" || !screen.quick || !screen.dayId) return;
    if (!screen.quick.name.trim()) {
      toast.error("Give the exercise a name first.");
      return;
    }
    const exId = uid();
    const { quick, dayId, draft } = screen;
    const made = quickCreate(data, draft, dayId, quick, exId);
    change((s) => quickCreate(s, draft, dayId, quick, exId).state);
    setScreen({ ...screen, draft: made.draft, quick: null });
  };

  const viewed = screen?.mode === "view" ? tplById(data, screen.id) : null;

  return (
    <div className="flex flex-col gap-3">
      <TabHero
        page="plan"
        summary={pageSummary(data, "plan")}
        {...(archived
          ? {
              kicker: "Plans · Archive",
              stats: [
                { value: String(data.templates.length - activeCount), label: "archived" },
                { value: defaultPlan?.name ?? "None", label: "default plan" },
              ],
            }
          : planHero(data))}
      >
        <ListTools
          archived={archived}
          onArchived={(a) => {
            setArchived(a);
            setFirst(0);
          }}
          counts={{ active: activeCount, archived: data.templates.length - activeCount }}
          view={view}
          onView={setView}
          newLabel="New plan"
          onNew={archived ? null : create}
        />
      </TabHero>
      <p className="text-sm text-neutral-500">
        Plans are reusable sets of days and exercises, apart from cycles. New cycles start from the
        default plan, in the Log tab.
      </p>

      {!list.length && (
        <p className="rounded-2xl bg-white p-4 text-sm text-neutral-500 dark:bg-neutral-900">
          {archived ? "No archived plans." : "No plans yet: create one to get started."}
        </p>
      )}
      <CardGrid view={view}>
        {(cols) => {
          const pg = paginate(list, cols, first, reveal);
          return (
            <>
              {pg.rows.map((t) => {
                const isDefault = t.id === defaultPlan?.id;
                return (
                  <RowCard
                    key={t.id}
                    id={t.id}
                    onOpen={() => openView(t.id)}
                    onDelete={() => void remove(t.id, null)}
                    deleteLabel={t.archived ? "Delete forever" : "Delete plan"}
                    corner={
                      !t.archived && (
                        <button
                          type="button"
                          aria-label={isDefault ? "Default plan" : "Set as default"}
                          aria-pressed={isDefault}
                          title={isDefault ? "Default plan" : "Set as default"}
                          onClick={() => change((s) => setDefault(s, t.id))}
                          className={`grid size-8 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 [&_svg]:size-4 ${
                            isDefault ? "text-amber-500" : "text-neutral-400"
                          }`}
                        >
                          <StarIcon filled={isDefault} />
                        </button>
                      )
                    }
                  >
                    <PlanCard data={data} t={t} isDefault={isDefault} />
                  </RowCard>
                );
              })}
              <div className="col-span-full">
                <Pager
                  label="Plan pages"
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

      {viewed && screen?.mode === "view" && (
        <RecordPage
          key={viewed.id}
          crumb={viewed.archived ? "Plan / Archive" : "Plan"}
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
                    change((s) => restoreRecord(s, "tpl", viewed.id));
                    setReveal(viewed.id);
                    closeTo(viewed.id);
                  },
                  delete: () => void remove(viewed.id, null),
                }
              : {
                  edit: () => openEditor(viewed, screen.ver, false, true),
                  duplicate: () => duplicate(viewed.id, screen.ver),
                  delete: () => void remove(viewed.id, screen.ver),
                }
          }
          actions={
            viewed.archived ? (
              <>
                <GlassButton
                  material="tinted"
                  className={TINTED}
                  onClick={() => void remove(viewed.id, null)}
                >
                  Delete Forever
                </GlassButton>
                <GlassButton
                  material="tinted"
                  className="bg-blue-600 text-white"
                  onClick={() => {
                    change((s) => restoreRecord(s, "tpl", viewed.id));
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
                  onClick={() => openEditor(viewed, screen.ver, false, true)}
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
                    <GlassDropdownMenuItem
                      onSelect={() => openEditor(viewed, screen.ver, true, true)}
                    >
                      New Version
                    </GlassDropdownMenuItem>
                    <GlassDropdownMenuItem onSelect={() => duplicate(viewed.id, screen.ver)}>
                      Duplicate
                    </GlassDropdownMenuItem>
                    {viewed.id !== defaultPlan?.id && (
                      <GlassDropdownMenuItem
                        onSelect={() => change((s) => setDefault(s, viewed.id))}
                      >
                        Set as Default
                      </GlassDropdownMenuItem>
                    )}
                    <GlassDropdownMenuSeparator />
                    <GlassDropdownMenuItem
                      destructive
                      onSelect={() => void remove(viewed.id, screen.ver)}
                    >
                      {viewed.versions.length > 1 ? `Delete v${screen.ver}` : "Delete"}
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
          <PlanBody
            data={data}
            t={viewed}
            ver={screen.ver}
            onVersion={(ver) => setScreen({ ...screen, ver })}
          />
        </RecordPage>
      )}

      {screen?.mode === "edit" && (
        <RecordPage
          key={`edit-${screen.draft.id}`}
          crumb={
            screen.draft.fresh
              ? "Plan / New"
              : screen.draft.isNew
                ? `Plan / New version from v${screen.draft.viewV}`
                : `Plan / Edit v${screen.draft.viewV}`
          }
          title={
            <TitleField
              label="Plan name"
              placeholder="Plan name"
              value={screen.draft.name}
              onChange={(name) => editScreen((cur) => renamePlanDraft(cur, name))}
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
          <PlanEditorBody
            data={data}
            draft={screen.draft}
            dayId={screen.dayId}
            quick={screen.quick}
            onDraft={(draft, dayId) => editScreen((cur) => replacePlanDraft(cur, draft, dayId))}
            edit={(alter) => editScreen((cur) => ({ ...cur, draft: alter(cur.draft) }))}
            onDay={(dayId) => editScreen((cur) => showPlanDay(cur, dayId))}
            onQuick={(quick) => editScreen((cur) => setQuick(cur, quick))}
            onQuickCreate={quickAdd}
            saveNote={
              screen.draft.fresh
                ? "Save creates this plan."
                : screen.draft.isNew
                  ? `Save adds these days as a new version, starting from v${screen.draft.viewV}.`
                  : `Save writes your changes to v${screen.draft.viewV}.`
            }
          />
        </RecordPage>
      )}
    </div>
  );
}
