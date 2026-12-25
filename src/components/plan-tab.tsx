import { useCallback, useContext, useState } from "react";

import { StarIcon } from "@/components/icons";
import { VisibleContext } from "@/components/nav";
import { PAGE } from "@/components/pages";
import { Pill } from "@/components/pills";
import { PlanEditorBody } from "@/components/plan-editor";
import { PlanBody } from "@/components/plan-page";
import { planHero } from "@/lib/heroes";
import {
  archiveRecord,
  curV,
  defaultTpl,
  exCount,
  live,
  restoreRecord,
  tplById,
} from "@/lib/model";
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
import { pageSummary } from "@/lib/summary";
import type { AppState, Template } from "@/lib/types";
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
  toast,
} from "@/ui";

type Change = (next: (current: AppState) => AppState) => void;

const notify = (msg: string) => void setTimeout(() => toast.success(msg), AFTER_DIALOG_MS);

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
  const visible = useContext(VisibleContext);
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [saveError, setSaveError] = useState("");
  const editScreen = useCallback(
    (alter: (cur: EditScreen) => EditScreen) =>
      setScreen((cur) => (cur?.mode === "edit" ? alter(cur) : cur)),
    [],
  );

  const q = query.trim().toLowerCase();
  const list = planList(data.templates.filter((t) => !!t.archived === archived)).filter((t) => {
    if (!q) return true;
    const v = curV(t);
    return t.name.toLowerCase().includes(q) || v.days.some((d) => d.name.toLowerCase().includes(q));
  });
  const activeCount = live(data.templates).length;
  const defaultPlan = defaultTpl(data);

  const openView = (id: string, ver?: number) => {
    const t = tplById(data, id);
    if (t) setScreen({ mode: "view", id, ver: ver ?? curV(t).v });
  };

  const openEditor = (t: Template, ver: number | undefined, isNew: boolean, fromView: boolean) => {
    const draft = openPlanDraft(t, ver, isNew);
    setSaveError("");
    setScreen({ mode: "edit", draft, dayId: draft.days[0]?.id ?? null, quick: null, fromView });
  };

  const create = () => {
    const draft = newPlanDraft({ plan: uid(), day: uid() });
    setSaveError("");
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
    const t = tplById(made.state, copyId);
    if (t) openEditor(t, undefined, false, false);
    notify("Plan duplicated");
  };

  const remove = async (id: string, ver: number | null) => {
    const t = tplById(data, id);
    if (!t) return;
    const version = ver === null ? undefined : t.versions.find((x) => x.v === ver);
    if (version && t.versions.length > 1 && !t.archived) {
      const agreed = await ask(
        `Delete version v${version.v} of “${t.name}”?`,
        "Cycles created from it keep their own copy.",
        "Delete version",
      );
      if (!agreed) return;
      change((s) => deleteVersion(s, id, version.v));
      const left = t.versions.filter((x) => x.v !== version.v);
      setScreen({ mode: "view", id, ver: left[left.length - 1].v });
      notify("Version deleted");
      return;
    }
    const cyc = cyclesFrom(data, id);
    const picked = await confirmDelete({
      name: t.name,
      canArchive: !t.archived,
      uses: cyc ? plural(cyc, "cycle") : undefined,
      detail: "Cycles already created from it keep their own copy.",
    });
    if (!picked) return;
    change((s) => (picked === "archive" ? archiveRecord(s, "tpl", id) : deletePlan(s, id)));
    setScreen(null);
    notify(picked === "archive" ? "Plan archived" : "Plan deleted");
  };

  const save = () => {
    if (screen?.mode !== "edit") return;
    const { draft } = screen;
    const problem = planProblem(data, draft);
    if (problem) {
      setScreen({ ...screen, dayId: problem.day.id, quick: null });
      setSaveError(problem.message);
      return;
    }
    setSaveError("");
    const t = tplById(data, draft.id);
    const shownV = draft.isNew && t ? nextVersion(data, t) : draft.viewV;
    change((s) => savePlan(s, draft).state);
    if (screen.fromView) setScreen({ mode: "view", id: draft.id, ver: shownV });
    else setScreen(null);
    notify(draft.fresh ? "Plan added" : "Plan saved");
  };

  const closeEditor = () => {
    if (screen?.mode !== "edit") return;
    setSaveError("");
    if (screen.fromView) setScreen({ mode: "view", id: screen.draft.id, ver: screen.draft.viewV });
    else setScreen(null);
  };

  const quickAdd = () => {
    if (screen?.mode !== "edit" || !screen.quick || !screen.dayId) return;
    if (!screen.quick.name.trim()) return;
    const exId = uid();
    const { quick, dayId, draft } = screen;
    const made = quickCreate(data, draft, dayId, quick, exId);
    change((s) => quickCreate(s, draft, dayId, quick, exId).state);
    setScreen({ ...screen, draft: made.draft, quick: null });
    notify("Exercise added");
  };

  const viewed = visible && screen?.mode === "view" ? tplById(data, screen.id) : null;
  const editing = visible && screen?.mode === "edit" ? screen : null;

  return (
    <div className="flex flex-col gap-3">
      <TabHero
        tone="emerald"
        icon={PAGE.plan.icon}
        title={PAGE.plan.title}
        summary={pageSummary(data, "plan")}
        {...(archived
          ? {
              kicker: "Archive",
              stats: [
                { value: String(data.templates.length - activeCount), label: "archived" },
                { value: defaultPlan?.name ?? "—", label: "default plan" },
              ],
            }
          : planHero(data))}
      >
        <ListTools
          query={query}
          onQuery={setQuery}
          searchLabel="Search plans"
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
                    Archive ({data.templates.length - activeCount})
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
          newLabel="New plan"
          onNew={archived ? null : create}
        />
      </TabHero>

      {!list.length ? (
        <EmptyPanel>
          {query
            ? `No plans match “${query}”.`
            : archived
              ? "Nothing archived."
              : "No plans yet. Add one with +."}
        </EmptyPanel>
      ) : (
        <GrowingList items={list} step={10} resetKey={`${archived}|${query}`} keyOf={(t) => t.id}>
          {(t) => {
            const isDefault = t.id === defaultPlan?.id;
            return (
              <>
                <RowCard
                  name={t.name}
                  onOpen={() => openView(t.id)}
                  onDelete={() => void remove(t.id, null)}
                >
                  <PlanCard data={data} t={t} isDefault={isDefault} />
                </RowCard>
                {!t.archived && (
                  <button
                    type="button"
                    aria-label={isDefault ? "Default plan" : "Set as default"}
                    aria-pressed={isDefault}
                    title={isDefault ? "Default plan" : "Set as default"}
                    onClick={() => {
                      change((s) => setDefault(s, t.id));
                      toast.success("Default plan updated");
                    }}
                    className={`absolute right-2 bottom-2 grid size-8 cursor-pointer place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 [&_svg]:size-4 ${
                      isDefault ? "text-amber-500" : "text-neutral-400"
                    }`}
                  >
                    <StarIcon filled={isDefault} />
                  </button>
                )}
              </>
            );
          }}
        </GrowingList>
      )}

      {viewed && screen?.mode === "view" && (
        <RecordPage
          key={viewed.id}
          crumb={viewed.archived ? "Plan / Archive" : "Plan"}
          title={viewed.name}
          onClose={() => setScreen(null)}
          {...(viewed.archived
            ? {
                onRestore: () => {
                  change((s) => restoreRecord(s, "tpl", viewed.id));
                  setScreen(null);
                  notify("Plan restored");
                },
                onDelete: () => void remove(viewed.id, null),
              }
            : {
                onEdit: () => openEditor(viewed, screen.ver, false, true),
                onDuplicate: () => duplicate(viewed.id, screen.ver),
                onDelete: () => void remove(viewed.id, screen.ver),
                actions: [
                  {
                    label: "New version",
                    run: () => openEditor(viewed, screen.ver, true, true),
                  },
                  ...(viewed.id !== defaultPlan?.id
                    ? [
                        {
                          label: "Set as default",
                          run: () => {
                            change((s) => setDefault(s, viewed.id));
                            notify("Default plan updated");
                          },
                        },
                      ]
                    : []),
                ],
              })}
        >
          {viewed.archived && (
            <p className="rounded-2xl bg-white p-3 text-sm text-neutral-500 dark:bg-neutral-900">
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

      {editing && (
        <EditorPage
          key={`edit-${editing.draft.id}`}
          crumb={
            editing.draft.fresh
              ? "Plan / New"
              : editing.draft.isNew
                ? `Plan / New version from v${editing.draft.viewV}`
                : `Plan / Edit v${editing.draft.viewV}`
          }
          dirty={planDirty(data, editing.draft)}
          onSave={save}
          onClose={closeEditor}
        >
          <TitleField
            placeholder="New plan"
            value={editing.draft.name}
            onChange={(name) => {
              if (saveError) setSaveError("");
              editScreen((cur) => renamePlanDraft(cur, name));
            }}
          />
          <PlanEditorBody
            data={data}
            draft={editing.draft}
            dayId={editing.dayId}
            quick={editing.quick}
            onDraft={(draft, dayId) => {
              if (saveError) setSaveError("");
              editScreen((cur) => replacePlanDraft(cur, draft, dayId));
            }}
            edit={(alter) => {
              if (saveError) setSaveError("");
              editScreen((cur) => ({ ...cur, draft: alter(cur.draft) }));
            }}
            onDay={(dayId) => editScreen((cur) => showPlanDay(cur, dayId))}
            onQuick={(quick) => editScreen((cur) => setQuick(cur, quick))}
            onQuickCreate={quickAdd}
            error={saveError || undefined}
            saveNote={
              editing.draft.fresh
                ? "Save creates this plan."
                : editing.draft.isNew
                  ? `Save adds these days as a new version, starting from v${editing.draft.viewV}.`
                  : `Save writes your changes to v${editing.draft.viewV}.`
            }
          />
        </EditorPage>
      )}
    </div>
  );
}
