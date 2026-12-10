import type { ReactNode } from "react";

import { BackPopover } from "@/components/back-popups";
import {
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from "@/components/liquid-glass/glass-popover";

export type ChoiceOption = { value: string; label: ReactNode };

/**
 * A choice among a few values that look like something (a level pill, a colour): the button
 * shows the current one and unfolds into the list of all of them. Plain words with two or three
 * options are a GlassTabs instead.
 */
export function ChoicePopover({
  title,
  value,
  options,
  onChange,
}: {
  /** Names the choice: "Level". */
  title: string;
  value: string;
  options: readonly ChoiceOption[];
  onChange: (value: string) => void;
}) {
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <BackPopover>
      <GlassPopoverTrigger aria-label={`${title}: change`} className="h-10 min-w-0 px-3 text-sm">
        {current?.label}
      </GlassPopoverTrigger>
      <GlassPopoverContent>
        <GlassPopoverTitle>{title}</GlassPopoverTitle>
        <div role="group" className="mt-3 flex max-h-72 flex-col gap-1.5 overflow-y-auto">
          {options.map((o) => (
            <GlassPopoverClose
              key={o.value}
              aria-pressed={o.value === value}
              onClick={() => onChange(o.value)}
              className={`!justify-start ${o.value === value ? "ring-2 ring-current/40" : ""}`}
            >
              {o.label}
            </GlassPopoverClose>
          ))}
        </div>
      </GlassPopoverContent>
    </BackPopover>
  );
}
