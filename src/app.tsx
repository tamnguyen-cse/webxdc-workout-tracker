import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { AnalyticsTab, type StatFilter } from "@/components/analytics-tab";
import { AskDialog } from "@/components/ask-dialog";
import { PILL } from "@/components/colours";
import { LogIcon, PersonalIcon, PlanIcon, StatsIcon, WorkoutIcon } from "@/components/icons";
import { InfoSheets, type Sheet } from "@/components/info-sheets";
import { LogTab } from "@/components/log-tab";
import { NavContext, VisibleContext, type CycleRequest, type Nav } from "@/components/nav";
import { PersonalTab } from "@/components/personal-tab";
import { PlanTab } from "@/components/plan-tab";
import { SettingsView } from "@/components/settings-view";
import { WorkoutTab } from "@/components/workout-tab";
import { useKeyboardReset } from "@/components/use-keyboard-reset";
import { useShortcuts } from "@/components/use-shortcuts";
import { useTabSwipe } from "@/components/use-tab-swipe";
import { TimerPill, WorkoutTimerProvider, useWorkoutTimer } from "@/components/workout-timer";
import { defaultStatFilter } from "@/lib/analytics";
import { lockedAt, onPageLock } from "@/lib/page-lock";
import { pageSummary, type Page } from "@/lib/summary";
import type { Colour } from "@/lib/types";
import { useAppData } from "@/lib/use-app-data";
import {
  AFTER_DIALOG_MS,
  BackIcon,
  GearIcon,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassToaster,
  TINTED,
  TitleBar,
  useBackScreen,
  useGlassBar,
  useWarmToasts,
} from "@/ui";

type Tab = Exclude<Page, "settings">;

const TABS: readonly { value: Tab; label: string; icon: ReactNode }[] = [
  { value: "log", label: "Log", icon: <LogIcon /> },
  { value: "plan", label: "Plan", icon: <PlanIcon /> },
  { value: "workout", label: "Workout", icon: <WorkoutIcon /> },
  { value: "personal", label: "Personal", icon: <PersonalIcon /> },
  { value: "stats", label: "Analytics", icon: <StatsIcon /> },
];

const PAGE: Record<Page, { title: string; tint: Colour; icon: ReactNode }> = {
  log: { title: "Log", tint: "blue", icon: <LogIcon /> },
  plan: { title: "Plan", tint: "green", icon: <PlanIcon /> },
  workout: { title: "Workout", tint: "orange", icon: <WorkoutIcon /> },
  personal: { title: "Personal", tint: "pink", icon: <PersonalIcon /> },
  stats: { title: "Analytics", tint: "purple", icon: <StatsIcon /> },
  settings: { title: "Settings", tint: "gray", icon: <GearIcon /> },
};

const afterDialog = (show: () => void) => void setTimeout(show, AFTER_DIALOG_MS);

function TopBar({
  glassBar,
  onSettings,
  onTimer,
}: {
  glassBar: boolean;
  onSettings: () => void;
  onTimer: () => void;
}) {
  const brand = (
    <span className="flex min-w-0 items-center gap-2">
      <img src="./icon.png" alt="" width={28} height={28} className="rounded-lg" />
      <span className="truncate text-[15px] font-semibold">Workout Tracker</span>
    </span>
  );
  const gear = (
    <GlassButton
      aria-label="Settings"
      title="Settings"
      icon={<GearIcon />}
      material="tinted"
      className={`w-10 !px-0 ${TINTED}`}
      onClick={onSettings}
    />
  );
  if (glassBar)
    // Brand in the middle of the bar's row, the timer and Settings before the messenger's ⋯.
    return (
      <TitleBar>
        <span className="flex-1" />
        {brand}
        <span className="flex flex-1 items-center justify-end gap-2">
          <TimerPill onJump={onTimer} />
          {gear}
        </span>
      </TitleBar>
    );
  return (
    <header className="flex h-14 items-center justify-between gap-2">
      {brand}
      <span className="flex items-center gap-2">
        <TimerPill onJump={onTimer} />
        {gear}
      </span>
    </header>
  );
}

function PageHeading({
  page,
  summary,
  onBack,
}: {
  page: Page;
  summary: string;
  onBack?: () => void;
}) {
  const { title, tint, icon } = PAGE[page];
  return (
    <div className="mt-2 mb-5 flex items-center gap-3">
      {onBack && (
        <GlassButton
          aria-label="Back"
          icon={<BackIcon />}
          className="w-10 shrink-0 !px-0"
          onClick={onBack}
        />
      )}
      <span
        className={`grid size-14 shrink-0 place-items-center rounded-2xl [&_svg]:size-7 ${PILL[tint]}`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">{title}</h1>
        <p className="truncate text-sm text-neutral-500">{summary}</p>
      </div>
    </div>
  );
}

/** Whether a record page is over the tab now (it holds the page lock). */
function usePageOpen(): boolean {
  return useSyncExternalStore(onPageLock, () => lockedAt(document.documentElement) !== null);
}

/**
 * Each page keeps its own window scroll position, since one window scroll serves every view.
 * Call `leave()` before any switch; the page switched to is then scrolled back to where it was
 * left before it paints, inside a swipe's `flushSync` too. `savedOf` tells a swipe where to
 * show a neighbour.
 */
function usePageScroll(page: Page) {
  const shown = useRef(page);
  const saved = useRef<Partial<Record<Page, number>>>({});
  useLayoutEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    scrollTo(0, saved.current[page] ?? 0);
  }, [page]);
  const leave = useCallback(() => {
    saved.current[shown.current] = scrollY;
  }, []);
  const savedOf = useCallback((p: Page) => saved.current[p] ?? 0, []);
  return { leave, savedOf };
}

/* The dock is one body of clear glass floating over the page, like a video app's dark dock: the
   page shows bent through it and mirrored along its rim. That is wanted here, because the bar is
   part of the main pages; overlays keep tinted glass so the page never shows through them. The
   kit has no tab bar, so this is a `GlassButtonGroup` (a toolbar of plain buttons in one glass
   body), not `GlassTabs`, whose glass is only the travelling lens. Its selected pill is a span
   of our own that slides under the icons. Clear glass is light or dark by what lies behind it,
   not by the theme, and the kit marks which on the group as `data-glass-tone`: the pill and the
   icons follow that mark (a white pill and white icons on dark glass, a faint black pill and
   near-black icons on light glass), and the theme only until the glass first draws. Icons alone
   keep all five tabs on the smallest phone; each says its name to a screen reader. */
const DOCK_PILL =
  "bg-black/8 dark:bg-white/18 group-data-[glass-tone=dark]/dock:bg-white/18 group-data-[glass-tone=light]/dock:bg-black/8";

function TabDock({ value, onPick }: { value: Tab | null; onPick: (tab: Tab) => void }) {
  const at = TABS.findIndex((t) => t.value === value);
  return (
    <nav
      aria-label="Tabs"
      className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 flex justify-center px-2"
    >
      <GlassButtonGroup
        aria-label="Tabs"
        size="lg"
        material="clear"
        tint={0.8}
        className="group/dock w-full max-w-md shadow-lg shadow-black/10 dark:shadow-black/40"
      >
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/5)] rounded-full transition-[translate,opacity] duration-250 ease-out motion-reduce:transition-none ${DOCK_PILL} ${at < 0 ? "opacity-0" : ""}`}
          style={{ translate: `${Math.max(at, 0) * 100}% 0` }}
        />
        {TABS.map((t) => (
          <GlassButtonGroupItem
            key={t.value}
            aria-label={t.label}
            aria-current={value === t.value ? "page" : undefined}
            className="relative h-12 flex-1 !px-0 opacity-60 transition-opacity aria-[current=page]:opacity-100 [&_svg]:!size-6"
            onClick={() => onPick(t.value)}
          >
            {t.icon}
          </GlassButtonGroupItem>
        ))}
      </GlassButtonGroup>
    </nav>
  );
}

type ViewsProps = Omit<ReturnType<typeof useAppData>, "error"> & {
  /** The tab on screen, or null while Settings is. */
  tab: Tab | null;
  cycleRequest: CycleRequest | null;
  statFilter: StatFilter;
  onStatFilter: (f: StatFilter) => void;
  openSheet: (sheet: Sheet) => void;
  /** Settings' Back, drawn in the page only outside Snaptic's bar. */
  onSettingsBack: (() => void) | undefined;
};

/* Every view stays mounted and the others are hidden: mounting a view on each switch builds
   its glass again while the tab lens is still travelling. Each section carries its own
   heading, so a swipe shows a neighbouring tab whole beside the page (`swipe-stage.ts`), and
   `main` is positioned for it. */
function Views({ data, change, replace, tab, cycleRequest, ...rest }: ViewsProps) {
  const range = rest.statFilter.range;
  return (
    <main className="relative">
      {TABS.map((t) => (
        <section key={t.value} hidden={tab !== t.value}>
          <PageHeading page={t.value} summary={pageSummary(data, t.value, range)} />
          <VisibleContext.Provider value={tab === t.value}>
            {t.value === "log" ? (
              <LogTab data={data} change={change} request={cycleRequest} />
            ) : t.value === "workout" ? (
              <WorkoutTab data={data} change={change} />
            ) : t.value === "plan" ? (
              <PlanTab data={data} change={change} />
            ) : t.value === "personal" ? (
              <PersonalTab data={data} change={change} />
            ) : (
              <AnalyticsTab data={data} filter={rest.statFilter} onFilter={rest.onStatFilter} />
            )}
          </VisibleContext.Provider>
        </section>
      ))}
      <section hidden={tab !== null}>
        <PageHeading
          page="settings"
          summary={pageSummary(data, "settings", range)}
          onBack={rest.onSettingsBack}
        />
        <SettingsView
          data={data}
          change={change}
          replace={replace}
          openSheet={rest.openSheet}
          afterDialog={afterDialog}
        />
      </section>
    </main>
  );
}

export function App() {
  const appData = useAppData();
  return (
    <WorkoutTimerProvider data={appData.data}>
      <Shell {...appData} />
    </WorkoutTimerProvider>
  );
}

/**
 * The page on screen: a tab, or Settings over it. Every switch goes through `go`, so dock taps,
 * tab keys, swipes and jumps from another tab all keep each page's scroll. A tap switches at
 * once, without the swipe's slide.
 */
function usePages() {
  const [tab, setTab] = useState<Tab>("log");
  const [settings, setSettings] = useState(false);
  const page: Page = settings ? "settings" : tab;
  const { leave, savedOf } = usePageScroll(page);
  const go = useCallback(
    (next: Page) => {
      leave();
      setSettings(next === "settings");
      if (next !== "settings") setTab(next);
    },
    [leave],
  );
  const closeSettings = useCallback(() => go(tab), [go, tab]);
  useBackScreen(settings, closeSettings);
  return { tab, settings, go, closeSettings, savedOf };
}

function Shell({ data, error, change, replace }: ReturnType<typeof useAppData>) {
  const { tab, settings, go, closeSettings, savedOf } = usePages();
  const [sheet, setSheet] = useState<Sheet>(null);
  const glassBar = useGlassBar();
  useWarmToasts();
  useKeyboardReset();
  const pageOpen = usePageOpen();

  const timer = useWorkoutTimer();
  const [cycleRequest, setCycleRequest] = useState<CycleRequest | null>(null);
  const [statFilter, setStatFilter] = useState<StatFilter>(() => defaultStatFilter(data));
  const nav = useMemo<Nav>(() => {
    const openCycle = (id: string, edit?: { dayId?: string }) => {
      go("log");
      setCycleRequest({ id, edit: !!edit, dayId: edit?.dayId, at: Date.now() });
    };
    return {
      openCycle,
      jumpToTimer: () => {
        if (timer.act) openCycle(timer.act.c.id, { dayId: timer.act.day.id });
      },
      openAnalytics: (ex) => {
        go("stats");
        setStatFilter((f) => ({ ...f, ex }));
      },
    };
  }, [timer.act, go]);

  const toTab = useCallback((i: number) => go(TABS[i].value), [go]);
  const tabScroll = useCallback((i: number) => savedOf(TABS[i].value), [savedOf]);
  const sliding = useRef<HTMLDivElement>(null);
  useTabSwipe(
    sliding,
    TABS.findIndex((t) => t.value === tab),
    TABS.length,
    !settings,
    toTab,
    tabScroll,
  );

  useShortcuts({
    tabs: TABS.length,
    onTab: toTab,
    onSettings: () => go("settings"),
    onHelp: () => setSheet("help"),
    onContinue: () => {
      if (!timer.act?.timer.since) return false;
      nav.jumpToTimer();
      return true;
    },
  });

  return (
    <NavContext.Provider value={nav}>
      {/* Clipped sideways: a swipe's neighbours sit beside the page, and any width past the
          screen made the phone widen the layout, which dropped the fixed dock off screen. */}
      <div
        className={`mx-auto min-h-dvh max-w-3xl overflow-x-clip px-4 pb-[calc(112px+env(safe-area-inset-bottom))] ${
          // Under Snaptic's bar the page starts below TitleBar's solid strip.
          glassBar ? "pt-[calc(env(safe-area-inset-top)+20px)]" : "pt-[env(safe-area-inset-top)]"
        }`}
      >
        {/* Hidden while a record page is over the tab: its glass (the timer pill, Settings) sat
            under the page's own bar buttons, and glass that close melts into one body, which
            smeared Save and Edit. */}
        <div hidden={pageOpen}>
          <TopBar glassBar={glassBar} onSettings={() => go("settings")} onTimer={nav.jumpToTimer} />
        </div>

        {/* A swipe slides this whole block: each page's heading slides with its page. */}
        <div ref={sliding}>
          {error && (
            <p
              role="alert"
              className="mb-4 rounded-2xl bg-red-100 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
            >
              Saved data could not be read, so nothing is saved until this is fixed: {error}
            </p>
          )}

          <Views
            data={data}
            change={change}
            replace={replace}
            tab={settings ? null : tab}
            cycleRequest={cycleRequest}
            statFilter={statFilter}
            onStatFilter={setStatFilter}
            openSheet={setSheet}
            // Under Snaptic's bar its own Back leaves Settings; the page draws none.
            onSettingsBack={glassBar ? undefined : closeSettings}
          />
        </div>

        <TabDock value={settings ? null : tab} onPick={go} />

        <InfoSheets sheet={sheet} onClose={() => setSheet(null)} data={data} />
        <AskDialog />
        <GlassToaster />
      </div>
    </NavContext.Provider>
  );
}
