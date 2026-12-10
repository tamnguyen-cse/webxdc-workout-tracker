import { useState, type FormEvent } from "react";

import { ask } from "@/components/ask-dialog";
import { SWATCH } from "@/components/colours";
import { CloseIcon } from "@/components/icons";
import { GlassButton } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from "@/components/liquid-glass/glass-popover";
import { toast } from "@/components/liquid-glass/glass-toast";
import { COLOURS, addLevel, levelUse, removeLevel, setLevelColour } from "@/lib/levels";
import type { AppState, Level } from "@/lib/types";
import { plural } from "@/lib/units";

type Change = (next: (current: AppState) => AppState) => void;

/* The level pills on Workout, Plan and Log. Each level's button unfolds its ten colours; the
   rows themselves are plain. Changes apply at once, with no Save. */
export function LevelList({ data, change }: { data: AppState; change: Change }) {
  const [name, setName] = useState("");
  const levels = data.settings.levels;

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      change((current) => addLevel(current, name));
      setName("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    }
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
            <GlassPopover>
              <GlassPopoverTrigger
                aria-label={`${level.name}: ${level.color}. Change colour`}
                className="h-10 min-w-0 px-4 text-sm"
              >
                <span
                  aria-hidden
                  className={`size-3.5 shrink-0 rounded-full ${SWATCH[level.color]}`}
                />
                <span className="truncate">
                  {level.id} · {level.name}
                </span>
              </GlassPopoverTrigger>
              <GlassPopoverContent>
                <GlassPopoverTitle>Colour of “{level.name}”</GlassPopoverTitle>
                <div role="group" className="mt-3 grid grid-cols-5 gap-2">
                  {COLOURS.map((colour) => (
                    <GlassPopoverClose
                      key={colour}
                      aria-label={colour}
                      aria-pressed={colour === level.color}
                      title={colour}
                      onClick={() => change((current) => setLevelColour(current, level.id, colour))}
                      className="size-10 !px-0"
                    >
                      <span
                        aria-hidden
                        className={`size-6 rounded-full ${SWATCH[colour]} ${
                          colour === level.color
                            ? "ring-2 ring-current ring-offset-2 ring-offset-transparent"
                            : ""
                        }`}
                      />
                    </GlassPopoverClose>
                  ))}
                </div>
              </GlassPopoverContent>
            </GlassPopover>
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
        <GlassInput
          aria-label="New level"
          placeholder="New level"
          maxLength={40}
          material="tinted"
          className="min-w-0 flex-1 bg-neutral-100 dark:bg-neutral-800"
          value={name}
          onValueChange={setName}
        />
        <GlassButton type="submit" material="tinted" className="bg-blue-600 text-white">
          Add
        </GlassButton>
      </form>
    </section>
  );
}
