/**
 * The top of a list tab: one colour band holding the page's heading, a glass summary card, then
 * the tab's tools in one row (search, the utilities menu, +). Every list tab opens the same way,
 * so a user finds the summary, the search and New in the same place on each.
 */
import type { ReactNode } from "react";

import { PAGE } from "@/components/pages";
import type { HeroStat } from "@/lib/heroes";
import { VIEWS, type View } from "@/lib/paging";
import {
  BackMenu,
  FilterIcon,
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
  PlusIcon,
  SearchIcon,
  TINTED_FILL,
} from "@/ui";

/* wise-cart's band: a base colour and three large circles clipped to it, so the glass on it has
   shapes to bend. Dark theme takes deep shades, kept below the page's brightest text; light
   theme keeps the bright ones. Base first, then the three circles. */
const TONES = {
  log: [
    "bg-blue-600 dark:bg-blue-900",
    "bg-sky-400 dark:bg-sky-700",
    "bg-indigo-400 dark:bg-indigo-700",
    "bg-cyan-300 dark:bg-cyan-800",
  ],
  plan: [
    "bg-emerald-600 dark:bg-emerald-900",
    "bg-teal-400 dark:bg-teal-700",
    "bg-lime-300 dark:bg-lime-800",
    "bg-sky-500 dark:bg-sky-800",
  ],
  workout: [
    "bg-orange-500 dark:bg-orange-900",
    "bg-rose-500 dark:bg-rose-800",
    "bg-yellow-300 dark:bg-amber-700",
    "bg-violet-500 dark:bg-violet-800",
  ],
  personal: [
    "bg-pink-500 dark:bg-pink-900",
    "bg-rose-400 dark:bg-rose-800",
    "bg-fuchsia-400 dark:bg-fuchsia-800",
    "bg-amber-300 dark:bg-amber-800",
  ],
  stats: [
    "bg-violet-600 dark:bg-violet-900",
    "bg-fuchsia-500 dark:bg-fuchsia-800",
    "bg-sky-400 dark:bg-sky-800",
    "bg-amber-300 dark:bg-amber-800",
  ],
} as const;

export type HeroPage = keyof typeof TONES;

/* The card and the tools are clear glass, as wise-cart's: they bend the circles behind them.
   Clear glass takes its tone from its ancestors' colour, so the band's colour sits on a child
   layer behind them, never on the section itself: on an ancestor, the card went dark on blue
   and green but light on orange, one theme with two looks. With the band out of the ancestors
   the tone follows the page, so the theme. The Show and layout menu's trigger stays filled
   (`data-glass-fill`): the list it opens takes the trigger's colour, and a clear list showed the
   cards under it through its rows. */
export function TabHero({
  page,
  summary,
  kicker,
  stats,
  children,
}: {
  page: HeroPage;
  /** The heading's line under the title: what the page holds (`pageSummary`). */
  summary: string;
  /** The card's small heading: the subject of the figures, never the tab's name again. */
  kicker: string;
  /** Two or four figures, laid out two to a row. */
  stats: readonly HeroStat[];
  /** The tools row: `ListTools`, or Analytics' range tabs. */
  children: ReactNode;
}) {
  const [base, a, b, c] = TONES[page];
  const { title, icon } = PAGE[page];
  return (
    <section className="relative isolate flex flex-col gap-3 rounded-3xl p-3 sm:p-4">
      <div
        aria-hidden="true"
        className={`absolute inset-0 -z-10 overflow-hidden rounded-3xl ${base}`}
      >
        <span className={`absolute -top-10 -left-6 size-40 rounded-full ${a}`} />
        <span className={`absolute top-6 right-4 size-28 rounded-full ${b}`} />
        <span className={`absolute -bottom-12 left-1/3 size-36 rounded-full ${c}`} />
      </div>
      <div className="flex items-center gap-3 px-1 pt-1 text-white">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/20 [&_svg]:size-6">
          {icon}
        </span>
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">{title}</h1>
          <p className="truncate text-sm text-white/80">{summary}</p>
        </div>
      </div>
      <GlassCard className="w-full p-4">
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
          className="min-w-0 flex-1"
        />
      ) : (
        <span className="flex-1" />
      )}
      <BackMenu>
        <GlassMenuTrigger
          aria-label={shifted ? "Show and layout (changed)" : "Show and layout"}
          data-glass-fill=""
          className={`w-12 !px-0 ${TINTED_FILL}`}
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
          className="w-12 !px-0"
          disabled={!onNew}
          onClick={onNew}
        />
      )}
    </div>
  );
}
