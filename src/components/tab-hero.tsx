/**
 * The top of a list tab: one band of flat colour holding a glass summary card, then the
 * tab's tools in one row (search, the utilities menu, +). Every list tab opens the same way,
 * so a user finds the count, the search and New in the same place on each.
 */
import type { ReactNode } from "react";

import { VIEWS, type View } from "@/lib/paging";
import {
  BackMenu,
  FilterIcon,
  PlusIcon,
  SearchIcon,
  GlassButton,
  GlassCard,
  GlassInput,
  GlassMenuContent,
  GlassMenuGroup,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuTrigger,
} from "@/ui";

/* One flat colour per tab, the tab's tint, framing the card and the tools. */
const TONE = {
  blue: "bg-blue-600",
  green: "bg-emerald-600",
  orange: "bg-orange-500",
} as const;

export type HeroTone = keyof typeof TONE;

/* The card and the tools are tinted glass in the theme's own colours. Clear glass takes its tone
   from what is behind it, so on these bands it went dark on blue and green but light on orange:
   one theme, two looks. Tinted glass takes the colour of its own background instead. */
const CARD = "bg-white/85 text-neutral-900 dark:bg-neutral-900/75 dark:text-white";
const TOOL = "bg-white text-neutral-900 dark:bg-neutral-800 dark:text-white";
/* The menu's button has no `material`: `data-glass-fill` has its glass, and the menu it opens,
   take the button's own background, as a tinted button's does. The kit's default background
   must lose, hence the `!`. */
const MENU_TOOL = "!bg-white dark:!bg-neutral-800";

export function TabHero({
  tone,
  kicker,
  stats,
  children,
}: {
  tone: HeroTone;
  /** The card's small heading: what the figures count, and the shelf when it is Archive. */
  kicker: string;
  stats: readonly { value: string; label: string }[];
  /** The tools row: `ListTools`. */
  children: ReactNode;
}) {
  return (
    <section className={`flex flex-col gap-3 rounded-3xl p-3 sm:p-4 ${TONE[tone]}`}>
      <GlassCard material="tinted" className={`w-full p-4 ${CARD}`}>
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

/** The hero's tools: search when the tab has one, the utilities menu, and New. */
export function ListTools({
  search,
  archived,
  onArchived,
  counts,
  view,
  onView,
  newLabel,
  newTitle,
  onNew,
}: {
  search?: { label: string; query: string; onQuery: (q: string) => void };
  archived: boolean;
  onArchived: (archived: boolean) => void;
  counts: { active: number; archived: number };
  view: View;
  onView: (v: View) => void;
  newLabel: string;
  newTitle?: string;
  /** Null on the Archive shelf, where nothing is added; undefined while New cannot run. */
  onNew: (() => void) | null | undefined;
}) {
  const shifted = archived || view !== "";
  return (
    <div className="flex items-center gap-2">
      {search ? (
        <GlassInput
          size="lg"
          type="search"
          aria-label={search.label}
          data-key="search"
          placeholder={`${search.label}…`}
          clearLabel="Clear search"
          start={<SearchIcon />}
          value={search.query}
          onValueChange={search.onQuery}
          material="tinted"
          className={`min-w-0 flex-1 ${TOOL}`}
        />
      ) : (
        <span className="flex-1" />
      )}
      <BackMenu>
        <GlassMenuTrigger
          aria-label={shifted ? "Show and layout (changed)" : "Show and layout"}
          data-glass-fill=""
          className={`w-12 !px-0 ${MENU_TOOL}`}
        >
          <span className="relative">
            <FilterIcon />
            {shifted && (
              <span className="absolute -top-1 -right-1.5 size-2 rounded-full bg-[#3291FF]" />
            )}
          </span>
        </GlassMenuTrigger>
        <GlassMenuContent align="end" className="min-w-56">
          <GlassMenuGroup>
            <GlassMenuLabel>Show</GlassMenuLabel>
            <GlassMenuRadioGroup
              value={archived ? "archive" : "active"}
              onValueChange={(v) => onArchived(v === "archive")}
            >
              <GlassMenuRadioItem value="active">Active ({counts.active})</GlassMenuRadioItem>
              <GlassMenuRadioItem value="archive">Archive ({counts.archived})</GlassMenuRadioItem>
            </GlassMenuRadioGroup>
          </GlassMenuGroup>
          <GlassMenuSeparator />
          <GlassMenuGroup>
            <GlassMenuLabel>Layout</GlassMenuLabel>
            <GlassMenuRadioGroup
              value={view || "auto"}
              onValueChange={(v) => onView((v === "auto" ? "" : v) as View)}
            >
              {VIEWS.map((v) => (
                <GlassMenuRadioItem key={v.label} value={v.value || "auto"}>
                  {v.label}
                </GlassMenuRadioItem>
              ))}
            </GlassMenuRadioGroup>
          </GlassMenuGroup>
        </GlassMenuContent>
      </BackMenu>
      {onNew !== null && (
        <GlassButton
          size="lg"
          aria-label={newLabel}
          title={newTitle ?? `${newLabel} (N)`}
          data-key="new"
          icon={<PlusIcon />}
          material="tinted"
          className={`w-12 !px-0 ${TOOL}`}
          disabled={!onNew}
          onClick={onNew}
        />
      )}
    </div>
  );
}
