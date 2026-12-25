import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { AnalyticsTab, type StatFilter } from "@/components/analytics-tab";
import { LogIcon, PersonalIcon, PlanIcon, StatsIcon, WorkoutIcon } from "@/components/icons";
import { InfoSheets, type Sheet } from "@/components/info-sheets";
import { LogTab } from "@/components/log-tab";
import { NavContext, VisibleContext, type CycleRequest, type Nav } from "@/components/nav";
import { PAGE } from "@/components/pages";
import { PersonalTab } from "@/components/personal-tab";
import { PlanTab } from "@/components/plan-tab";
import { SettingsView } from "@/components/settings-view";
import { useKeyboardReset } from "@/components/use-keyboard-reset";
import { WorkoutTab } from "@/components/workout-tab";
import { TimerPill, WorkoutTimerProvider, useWorkoutTimer } from "@/components/workout-timer";
import { defaultStatFilter } from "@/lib/analytics";
import { pageSummary, type Page } from "@/lib/summary";
import { useAppData } from "@/lib/use-app-data";
import {
  AFTER_DIALOG_MS,
  AskHost,
  BackIcon,
  GearIcon,
  GlassButton,
  GlassTabBar,
  GlassToaster,
  PILL,
  TINTED,
  TitleBar,
  isTyping,
  overTab,
  useBackScreen,
  useGlassBar,
  usePageOpen,
  useTabKeys,
  useTabScroll,
  useTabSwipe,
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
      title="Settings (,)"
      icon={<GearIcon />}
      material="tinted"
      className={`w-10 !px-0 ${TINTED}`}
      onClick={onSettings}
    />
  );
  if (glassBar)
    // Brand in the middle of the bar's row, the timer and Settings before the messenger's ⋯.
    return (
      <TitleBar soft>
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

function TabDock({ value, onPick }: { value: Tab | null; onPick: (tab: Tab) => void }) {
  return (
    <nav
      aria-label="Tabs"
      className="pointer-events-none fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 flex justify-center overflow-x-clip px-4"
    >
      <GlassTabBar
        aria-label="Tabs"
        className="pointer-events-auto"
        value={value}
        onValueChange={onPick}
        items={TABS}
      />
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

function Views({ data, change, replace, tab, cycleRequest, ...rest }: ViewsProps) {
  return (
    <main className="relative">
      {TABS.map((t) => (
        <section key={t.value} role="tabpanel" aria-label={t.label} hidden={tab !== t.value}>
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
      <section aria-label="Settings" hidden={tab !== null}>
        <PageHeading
          page="settings"
          summary={pageSummary(data, "settings")}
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

function usePages() {
  const [tab, setTab] = useState<Tab>("log");
  const [settings, setSettings] = useState(false);
  const page: Page = settings ? "settings" : tab;
  const { leave, savedOf } = useTabScroll<Page>(page);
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
      openAnalytics: (exId) => {
        go("stats");
        setStatFilter((f) => ({ ...f, ex: exId }));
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

  useTabKeys({
    tabs: TABS.length,
    onTab: toTab,
    onSettings: () => go("settings"),
    onHelp: () => setSheet("help"),
  });

  // C jumps straight to the running timer's session while no field or overlay holds keys.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if ((event.key !== "c" && event.key !== "C") || !timer.act?.timer.since) return;
      const target = event.target instanceof Element ? event.target : null;
      if (isTyping(target) || overTab()) return;
      event.preventDefault();
      nav.jumpToTimer();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [timer.act, nav]);

  return (
    <NavContext.Provider value={nav}>
      {/* Clipped sideways: a swipe's neighbours sit beside the page, and any width past the
          screen made the phone widen the layout, which dropped the fixed dock off screen. */}
      <div
        className={`mx-auto min-h-dvh max-w-2xl overflow-x-clip px-4 pb-[calc(112px+env(safe-area-inset-bottom))] ${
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
            onSettingsBack={glassBar ? undefined : closeSettings}
          />
        </div>

        <TabDock value={settings ? null : tab} onPick={go} />

        {/* While a full-screen page is open, the running timer floats at the bottom where there
            is no dock. */}
        {pageOpen && timer.act && (
          <div className="pointer-events-none fixed inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] z-40 flex justify-center px-4">
            <div className="pointer-events-auto">
              <TimerPill onJump={nav.jumpToTimer} />
            </div>
          </div>
        )}

        <InfoSheets sheet={sheet} onClose={() => setSheet(null)} data={data} />
        <AskHost />
        <GlassToaster />
      </div>
    </NavContext.Provider>
  );
}
