/**
 * The top of a list tab, the same on every tab: one band of flat colour holding a glass
 * summary card, then the tab's tools in one row: search, the utilities menu, +. A user finds
 * the count, the search and New in the same place on each tab.
 */
import type { ReactNode } from "react";

import { BackMenu } from "@/ui/back-popups";
import { TINTED, TINTED_FILL } from "@/ui/glass";
import { FilterIcon, PlusIcon, SearchIcon } from "@/ui/icons";
import { GlassButton, GlassCard } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassMenuContent, GlassMenuTrigger } from "@/components/liquid-glass/glass-menu";

/* One flat colour, no shapes, a different tone per tab. The card and the tools are tinted
   glass in the theme's colours: clear glass takes its tone from what is behind it, so on these
   bands it went dark on indigo and emerald but light on orange, one theme with two looks. */
const TONE = {
  indigo: "bg-indigo-600",
  emerald: "bg-emerald-600",
  orange: "bg-orange-500",
} as const;

export type HeroTone = keyof typeof TONE;

export function TabHero({
  tone,
  kicker,
  stats,
  children,
}: {
  tone: HeroTone;
  /** The card's small heading: what the figures count. */
  kicker: string;
  stats: readonly { value: string; label: string }[];
  /** The tools row: `ListTools`. */
  children: ReactNode;
}) {
  return (
    <section className={`mb-4 flex flex-col gap-3 rounded-3xl p-3 sm:p-4 ${TONE[tone]}`}>
      <GlassCard
        material="tinted"
        className="w-full bg-white/85 p-4 text-neutral-900 dark:bg-neutral-900/75 dark:text-white"
      >
        <p className="mb-2 truncate text-xs font-semibold tracking-wide uppercase opacity-70">
          {kicker}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <p className="truncate text-xl font-semibold tracking-tight tabular-nums">
                {s.value}
              </p>
              <p className="truncate text-xs opacity-70">{s.label}</p>
            </div>
          ))}
        </div>
      </GlassCard>
      {children}
    </section>
  );
}

/** The hero's tools: search, the utilities menu (`menu` holds its groups) and New. */
export function ListTools({
  query,
  onQuery,
  searchLabel,
  menu,
  menuChanged,
  newLabel,
  onNew,
}: {
  query: string;
  onQuery: (q: string) => void;
  searchLabel: string;
  /** `GlassMenuGroup`s: show, sort, layout. */
  menu: ReactNode;
  /** True when the menu's choices differ from their defaults: a dot marks its button. */
  menuChanged: boolean;
  newLabel: string;
  onNew: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <GlassInput
        size="lg"
        type="search"
        aria-label={searchLabel}
        placeholder={`${searchLabel}…`}
        clearLabel="Clear search"
        start={<SearchIcon />}
        value={query}
        onValueChange={onQuery}
        material="tinted"
        className={`min-w-0 flex-1 ${TINTED}`}
      />
      <BackMenu>
        <GlassMenuTrigger
          aria-label={menuChanged ? "Options (changed)" : "Options"}
          data-glass-fill=""
          className={`w-12 !px-0 ${TINTED_FILL}`}
        >
          <span className="relative">
            <FilterIcon />
            {menuChanged && (
              <span className="absolute -top-1 -right-1.5 size-2 rounded-full bg-[#3291FF]" />
            )}
          </span>
        </GlassMenuTrigger>
        <GlassMenuContent align="end" className="min-w-56">
          {menu}
        </GlassMenuContent>
      </BackMenu>
      <GlassButton
        size="lg"
        aria-label={newLabel}
        icon={<PlusIcon />}
        material="tinted"
        className={`w-12 !px-0 ${TINTED}`}
        onClick={onNew}
      />
    </div>
  );
}
