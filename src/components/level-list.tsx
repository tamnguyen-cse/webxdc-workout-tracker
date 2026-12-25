import { useState, type FormEvent } from "react";

import { addLevel, levelNameError, levelUse, removeLevel, setLevelColour } from "@/lib/levels";
import type { AppState, Level } from "@/lib/types";
import { plural } from "@/lib/units";
import {
  CheckIcon,
  ChevronIcon,
  FIELD,
  FieldError,
  FormDialog,
  GlassButton,
  Pill,
  ValueDialog,
  tell,
  toast,
} from "@/ui";

type Change = (next: (current: AppState) => AppState) => void;

const usedBy = (n: number) => `${plural(n, "exercise")} ${n === 1 ? "uses" : "use"} it`;

/* What Remove does to the exercises that use the level, or why it cannot. */
function removeNote(used: number, only: boolean): string {
  if (!used) return "No exercise uses it.";
  if (only) return `${usedBy(used)}, and it is the only level. Add another one to remove it.`;
  return `${usedBy(used)}. Removing it asks which level replaces it.`;
}

type Removal = { level: Level; used: number; others: readonly Level[] };

/* Asks which level the exercises of a level being removed move to. */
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
  const [error, setError] = useState("");
  const [last, setLast] = useState(removal);
  if (removal && removal !== last) setLast(removal);
  const shown = removal ?? last;
  const open = removal !== null;

  const close = () => {
    setTo(null);
    setError("");
    onClose();
  };

  const save = () => {
    if (to === null) {
      setError("Pick a replacement level.");
      return;
    }
    const picked = to;
    setTo(null);
    setError("");
    onMove(picked);
  };

  return (
    <FormDialog
      open={open}
      title={`Remove “${shown?.level.name ?? ""}”?`}
      dirty={to !== null}
      saveLabel="Move & remove"
      onClose={close}
      onSave={save}
    >
      <p className="text-sm opacity-75">
        {usedBy(shown?.used ?? 0)}. Pick the level that replaces it.
      </p>
      <div
        role="radiogroup"
        aria-label="New level"
        aria-invalid={error ? true : undefined}
        className="flex flex-col gap-1"
      >
        {shown?.others.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={to === l.id}
            onClick={() => {
              setTo(l.id);
              setError("");
            }}
            className="flex min-h-11 shrink-0 cursor-pointer items-center justify-between gap-2 rounded-xl px-2 text-left outline-none hover:bg-current/5 focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[#3291FF]"
          >
            <Pill colour={l.color}>
              {l.id} · {l.name}
            </Pill>
            <span className="grid size-4 shrink-0 place-items-center [&_svg]:size-4">
              {to === l.id && <CheckIcon />}
            </span>
          </button>
        ))}
      </div>
      {error && <FieldError>{error}</FieldError>}
    </FormDialog>
  );
}

/* The level pills on Workout, Plan and Log, as plain rows. A row opens its level's pane. */
export function LevelList({ data, change }: { data: AppState; change: Change }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const levels = data.settings.levels;
  const active = picked === null ? null : (levels.find((l) => l.id === picked) ?? null);
  const used = active ? levelUse(data, active.id) : 0;
  const others = active ? levels.filter((l) => l.id !== active.id) : [];

  const add = (event: FormEvent) => {
    event.preventDefault();
    const problem = levelNameError(data, name);
    if (problem) {
      setError(problem);
      return;
    }
    change((current) => (levelNameError(current, name) ? current : addLevel(current, name)));
    setName("");
    setError("");
    toast.success("Level added");
  };

  const remove = (id: number, to: number | null) => {
    change((current) => removeLevel(current, id, to));
    setRemoval(null);
    setPicked(null);
    toast.success("Level removed");
  };

  const askOrRemove = () => {
    if (!active) return;
    if (used && !others.length) {
      void tell(
        "Can’t remove level",
        `${usedBy(used)}, and it is the only level. Add another one first.`,
      );
      return;
    }
    if (used) {
      const target = active;
      setPicked(null);
      setRemoval({ level: target, used, others });
    } else {
      remove(active.id, null);
    }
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
        {levels.map((level) => {
          const count = levelUse(data, level.id);
          return (
            <li key={level.id}>
              <button
                type="button"
                aria-label={`${level.name}, ${level.color}. Edit`}
                onClick={() => setPicked(level.id)}
                className="flex min-h-11 w-full cursor-pointer select-none items-center justify-between gap-2 py-1.5 text-left"
              >
                <Pill colour={level.color}>
                  {level.id} · {level.name}
                </Pill>
                <span className="ml-auto flex shrink-0 items-center gap-2 text-sm text-neutral-400">
                  <span className="tabular-nums">{count}</span>
                  <span className="[&_svg]:size-4">
                    <ChevronIcon />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <form className="mt-3 flex flex-col gap-1.5" onSubmit={add}>
        <div className="flex items-center gap-2">
          <input
            aria-label="New level"
            aria-invalid={error ? true : undefined}
            placeholder="Name a new level"
            maxLength={40}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError("");
            }}
            className={`min-w-0 flex-1 ${FIELD}`}
          />
          <GlassButton type="submit" material="tinted" className="bg-[#0088ff] text-white">
            Add
          </GlassButton>
        </div>
        {error && <FieldError>{error}</FieldError>}
      </form>
      <ValueDialog
        value={active ? { name: `${active.id} · ${active.name}`, colour: active.color } : null}
        noun="level"
        note={active ? removeNote(used, !others.length) : undefined}
        onColour={(colour) => {
          if (active) change((current) => setLevelColour(current, active.id, colour));
        }}
        onRemove={askOrRemove}
        onClose={() => setPicked(null)}
      />
      <MoveDialog
        removal={removal}
        onClose={() => setRemoval(null)}
        onMove={(to) => removal && remove(removal.level.id, to)}
      />
    </section>
  );
}
