import { useState, type FormEvent } from "react";

import { PILL } from "@/components/colours";
import {
  COLOURS,
  addLevel,
  levelNameError,
  levelUse,
  removeLevel,
  setLevelColour,
} from "@/lib/levels";
import type { AppState, Level } from "@/lib/types";
import { plural } from "@/lib/units";
import {
  ChevronIcon,
  GlassButton,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassInput,
  PANE_GLASS,
  PANE_PLACE,
  TINTED,
  toast,
  useBackScreen,
} from "@/ui";

type Change = (next: (current: AppState) => AppState) => void;

const PILL_SHAPE = "truncate rounded-full px-2.5 py-0.5 text-xs font-semibold";

const usedBy = (n: number) => `${plural(n, "exercise")} ${n === 1 ? "uses" : "use"} it`;

/* What Remove does to the exercises that use the level, or why it cannot. */
function removeNote(used: number, only: boolean): string {
  if (!used) return "No exercise uses it.";
  if (only) return `${usedBy(used)}, and it is the only level. Add another one to remove it.`;
  return `${usedBy(used)}. Removing it asks which level replaces it.`;
}

type Removal = { level: Level; used: number; others: readonly Level[] };

/* Asks which level the exercises of a level being removed move to. The list scrolls: there can be
   many levels. */
function MoveDialog({
  removal,
  onClose,
  onMove,
}: {
  /** What is being removed; null while closed. */
  removal: Removal | null;
  onClose: () => void;
  onMove: (to: number) => void;
}) {
  const [to, setTo] = useState<number | null>(null);
  // The question last asked stays on the pane while it closes, so it does not blank.
  const [last, setLast] = useState(removal);
  if (removal && removal !== last) setLast(removal);
  const shown = removal ?? last;
  const open = removal !== null;
  const close = () => {
    setTo(null);
    onClose();
  };
  useBackScreen(open, close);

  return (
    <GlassDialog alert open={open} onOpenChange={(next) => !next && close()}>
      <GlassDialogContent {...PANE_GLASS}>
        <GlassDialogTitle>Remove “{shown?.level.name}”?</GlassDialogTitle>
        <GlassDialogDescription>
          {usedBy(shown?.used ?? 0)}. Pick the level that replaces it.
        </GlassDialogDescription>
        <div
          role="radiogroup"
          aria-label="New level"
          className="-mx-1 flex max-h-[40dvh] min-h-0 flex-col gap-1 overflow-y-auto p-1"
        >
          {shown?.others.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={to === l.id}
              onClick={() => setTo(l.id)}
              className="flex min-h-11 shrink-0 items-center rounded-2xl px-3 text-left ring-current/60 aria-checked:ring-2"
            >
              <span className={`min-w-0 ${PILL_SHAPE} ${PILL[l.color]}`}>
                {l.id} · {l.name}
              </span>
            </button>
          ))}
        </div>
        <GlassDialogFooter>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose
            variant="solid"
            disabled={to === null}
            onClick={() => to !== null && onMove(to)}
          >
            Move & Remove
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}

/* One level's pane: its colour and Remove. A colour applies at once, with no Save. */
function LevelSheet({
  data,
  change,
  id,
  onClose,
}: {
  data: AppState;
  change: Change;
  id: number | null;
  onClose: () => void;
}) {
  const live = id === null ? undefined : data.settings.levels.find((l) => l.id === id);
  // The last level shown stays on the pane while it closes, so its title does not blank.
  const [last, setLast] = useState<Level | undefined>(live);
  if (live && live !== last) setLast(live);
  const level = live ?? last;
  const open = live !== undefined;
  const [removal, setRemoval] = useState<Removal | null>(null);
  useBackScreen(open, onClose);

  const used = level ? levelUse(data, level.id) : 0;
  const others = data.settings.levels.filter((l) => l.id !== level?.id);
  const stuck = used > 0 && !others.length;
  const remove = (to: number | null) => {
    if (!live) return;
    change((current) => removeLevel(current, live.id, to));
    setRemoval(null);
    onClose();
  };
  const askOrRemove = () => {
    if (live && used) setRemoval({ level: live, used, others });
    else remove(null);
  };

  return (
    <>
      <GlassDialog open={open} onOpenChange={(next) => !next && onClose()}>
        <GlassDialogContent {...PANE_GLASS} className={PANE_PLACE}>
          <GlassDialogTitle>{level?.name ?? ""}</GlassDialogTitle>
          {level && (
            <div className="-mx-[22px] flex min-h-0 flex-col gap-4 overflow-y-auto px-[22px] pt-1 pb-1">
              {/* Each choice reads "Text" in its colour, the current one ringed: the colour is
                for a label, so it is seen as one. */}
              <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
                {COLOURS.map((colour) => (
                  <button
                    key={colour}
                    type="button"
                    role="radio"
                    aria-checked={level.color === colour}
                    aria-label={colour}
                    title={colour}
                    onClick={() => change((current) => setLevelColour(current, level.id, colour))}
                    className="grid h-11 max-w-full place-items-center rounded-full px-1.5 ring-current/60 aria-checked:ring-2"
                  >
                    <span className={`${PILL_SHAPE} ${PILL[colour]}`}>Text</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={stuck}
                onClick={askOrRemove}
                className="h-11 rounded-2xl bg-current/5 text-[15px] font-medium text-red-600 disabled:opacity-40 dark:text-red-400"
              >
                Remove level
              </button>
              <p className="text-sm text-neutral-500">{removeNote(used, !others.length)}</p>
            </div>
          )}
          <GlassDialogFooter>
            <GlassDialogClose variant="solid">Done</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
      <MoveDialog removal={removal} onClose={() => setRemoval(null)} onMove={remove} />
    </>
  );
}

/* The level pills on Workout, Plan and Log, as plain rows. A row opens its level's pane. */
export function LevelList({ data, change }: { data: AppState; change: Change }) {
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const levels = data.settings.levels;

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const problem = levelNameError(data, name);
    if (problem) {
      toast.error(problem);
      return;
    }
    change((current) => (levelNameError(current, name) ? current : addLevel(current, name)));
    setName("");
  };

  return (
    <section className="rounded-2xl bg-white p-4 dark:bg-neutral-900">
      <h2 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
        Exercise levels <span className="tabular-nums">{levels.length}</span>
      </h2>
      <p className="mt-1 text-sm text-neutral-500">
        The level pills on Workout, Plan and Log. Tap a level to change its colour or remove it.
      </p>
      <ul className="mt-3 flex flex-col divide-y divide-black/5 dark:divide-white/10">
        {levels.map((level) => (
          <li key={level.id}>
            <button
              type="button"
              aria-label={`${level.name}, ${level.color}. Edit`}
              onClick={() => setPicked(level.id)}
              className="flex min-h-11 w-full select-none items-center justify-between gap-2 py-1.5 text-left"
            >
              <span className={`min-w-0 ${PILL_SHAPE} ${PILL[level.color]}`}>
                {level.id} · {level.name}
              </span>
              <span className="shrink-0 text-neutral-400 [&_svg]:size-4">
                <ChevronIcon />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <form className="mt-3 flex items-center gap-2" onSubmit={add}>
        {/* A grey fill on the white card read as a disabled field in light theme. A white field
            with an outline reads as one to type in; the outline sits on a wrapper because the
            glass clears its own host's border and shadow once it draws. */}
        <span className="flex min-w-0 flex-1 rounded-full ring-1 ring-black/15 dark:ring-white/15">
          <GlassInput
            aria-label="New level"
            placeholder="Name a new level"
            maxLength={40}
            material="tinted"
            className={`w-full min-w-0 ${TINTED}`}
            inputClassName="placeholder:text-neutral-500 dark:placeholder:text-neutral-400"
            value={name}
            onValueChange={setName}
          />
        </span>
        <GlassButton type="submit" material="tinted" className="bg-blue-600 text-white">
          Add
        </GlassButton>
      </form>
      <LevelSheet data={data} change={change} id={picked} onClose={() => setPicked(null)} />
    </section>
  );
}
