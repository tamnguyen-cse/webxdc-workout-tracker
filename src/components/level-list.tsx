import { useState, type FormEvent } from "react";

import { ask } from "@/components/ask-dialog";
import { PILL } from "@/components/colours";
import { CloseIcon } from "@/components/icons";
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
  BackPopover,
  GlassButton,
  GlassInput,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverTitle,
  GlassPopoverTrigger,
  toast,
} from "@/ui";

type Change = (next: (current: AppState) => AppState) => void;

/* The level pills on Workout, Plan and Log. Each level's button unfolds its ten colours; the
   rows themselves are plain. Changes apply at once, with no Save. */
export function LevelList({ data, change }: { data: AppState; change: Change }) {
  const [name, setName] = useState("");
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

  const remove = async (level: Level) => {
    const used = levelUse(data, level.id);
    if (used) {
      const agreed = await ask({
        title: `Remove “${level.name}”?`,
        description: `${plural(used, "exercise")} use it and keep it.`,
        confirm: "Remove",
      });
      if (!agreed) return;
    }
    change((current) => removeLevel(current, level.id));
  };

  return (
    <section className="rounded-2xl bg-white p-4 dark:bg-neutral-900">
      <h2 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
        Exercise levels <span className="tabular-nums">{levels.length}</span>
      </h2>
      <p className="mt-1 text-sm text-neutral-500">
        The level pills on Workout, Plan and Log. Pick a colour for each. Removing one keeps it on
        exercises that already use it.
      </p>
      <ul className="mt-3 flex flex-col divide-y divide-black/5 dark:divide-white/10">
        {levels.map((level) => (
          <li key={level.id} className="flex items-center gap-3 py-2">
            <BackPopover>
              <GlassPopoverTrigger
                aria-label={`${level.name}: ${level.color}. Change colour`}
                className="h-10 min-w-0 px-4 text-sm"
              >
                <span
                  className={`truncate rounded-full px-2.5 py-0.5 text-xs font-semibold ${PILL[level.color]}`}
                >
                  {level.id} · {level.name}
                </span>
              </GlassPopoverTrigger>
              <GlassPopoverContent>
                <GlassPopoverTitle>Colour of “{level.name}”</GlassPopoverTitle>
                {/* Each colour shows as the pill it makes, with this level's name in it: the
                    colour is for a label, so the choice is seen as that label. */}
                <div role="group" className="mt-3 grid grid-cols-2 gap-2">
                  {COLOURS.map((colour) => (
                    <GlassPopoverClose
                      key={colour}
                      aria-label={`${colour}${colour === level.color ? " (current)" : ""}`}
                      aria-pressed={colour === level.color}
                      title={colour}
                      onClick={() => change((current) => setLevelColour(current, level.id, colour))}
                      className="min-w-0 !justify-start !px-2"
                    >
                      <span
                        className={`truncate rounded-full px-2.5 py-0.5 text-xs font-semibold ${PILL[colour]} ${
                          colour === level.color ? "ring-2 ring-current" : ""
                        }`}
                      >
                        {level.name}
                      </span>
                    </GlassPopoverClose>
                  ))}
                </div>
              </GlassPopoverContent>
            </BackPopover>
            <button
              type="button"
              aria-label={`Remove ${level.name}`}
              title={`Remove ${level.name}`}
              onClick={() => void remove(level)}
              className="ml-auto grid size-10 shrink-0 place-items-center rounded-full text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10 [&_svg]:size-4"
            >
              <CloseIcon />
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
            className="w-full min-w-0 bg-white text-neutral-900 dark:bg-neutral-800 dark:text-white"
            inputClassName="placeholder:text-neutral-500 dark:placeholder:text-neutral-400"
            value={name}
            onValueChange={setName}
          />
        </span>
        <GlassButton type="submit" material="tinted" className="bg-blue-600 text-white">
          Add
        </GlassButton>
      </form>
    </section>
  );
}
