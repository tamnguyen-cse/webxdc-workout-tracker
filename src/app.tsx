import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { AnalyticsTab, type StatFilter } from "@/components/analytics-tab";
import { AskDialog } from "@/components/ask-dialog";
import { PILL } from "@/components/colours";
import {
  BackIcon,
  GearIcon,
  LogIcon,
  PersonalIcon,
  PlanIcon,
  StatsIcon,
  WorkoutIcon,
} from "@/components/icons";
import { InfoSheets, type Sheet } from "@/components/info-sheets";
import { LogTab } from "@/components/log-tab";
import { NavContext, VisibleContext, type CycleRequest, type Nav } from "@/components/nav";
import { GlassButton, GlassTabs } from "@/components/liquid-glass";
import { warmLean } from "@/components/liquid-glass/glass-gather";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";
import { PersonalTab } from "@/components/personal-tab";
import { PlanTab } from "@/components/plan-tab";
import { SettingsView } from "@/components/settings-view";
import { WorkoutTab } from "@/components/workout-tab";
import { useShortcuts } from "@/components/use-shortcuts";
import { useTabSwipe } from "@/components/use-tab-swipe";
import { TimerPill, WorkoutTimerProvider, useWorkoutTimer } from "@/components/workout-timer";
import { requestGlassTitleBar, useBackScreen } from "@/lib/back";
import { pageSummary, type Page } from "@/lib/summary";
import type { Colour } from "@/lib/types";
import { useAppData } from "@/lib/use-app-data";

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

/* The dialog's pane takes 150 ms to go; a toast that arrives meanwhile draws the page in while
   the pane is still on it, so the two motions share frames. */
const AFTER_DIALOG_MS = 200;
const afterDialog = (show: () => void) => void setTimeout(show, AFTER_DIALOG_MS);

/* A toast's first arrival makes the page lean's WebGL context, program and first picture of
   the page, mid-motion. Made once while the app is idle, the first toast is as smooth as the
   rest. Toasts stand at the top right. Safari has no requestIdleCallback. */
function useWarmToasts() {
  useEffect(() => {
    const warm = () => warmLean({ x: innerWidth - 120, y: 48 });
    if ("requestIdleCallback" in window) {
      const id = requestIdleCallback(warm, { timeout: 2000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 800);
    return () => clearTimeout(id);
  }, []);
}

/* Snaptic's minimal bar: the app's title and Settings share its row (`html.glass-bar`). */
function useGlassBar(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    void requestGlassTitleBar().then((applied) => {
      document.documentElement.classList.toggle("glass-bar", applied);
      setOn(applied);
    });
  }, []);
  return on;
}

/* The dock: wider screens get icons and words at 48 px, phones the words alone at 40 px, and
   phones under 390 px (iPhone mini, SE) the small size, so all five fit. */
type DockSize = "sm" | "md" | "lg";
const WIDE = "(min-width: 640px)";
const NARROW = "(max-width: 389px)";
const watchWidth = (change: () => void) => {
  const queries = [matchMedia(WIDE), matchMedia(NARROW)];
  for (const q of queries) q.addEventListener("change", change);
  return () => {
    for (const q of queries) q.removeEventListener("change", change);
  };
};
const dockSize = (): DockSize =>
  matchMedia(WIDE).matches ? "lg" : matchMedia(NARROW).matches ? "sm" : "md";
const useDockSize = () => useSyncExternalStore(watchWidth, dockSize);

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
      size={glassBar ? "sm" : "md"}
      aria-label="Settings"
      title="Settings"
      icon={<GearIcon />}
      className={glassBar ? "w-8 !px-0" : "w-10 !px-0"}
      onClick={onSettings}
    />
  );
  if (glassBar)
    // The messenger floats Close and its menu at the row's ends: 64 px stays clear each side.
    return (
      <header className="fixed inset-x-0 top-0 z-20 flex h-[env(safe-area-inset-top)] items-end bg-neutral-100/85 px-16 backdrop-blur-md dark:bg-neutral-950/85">
        <div className="flex h-11 w-full items-center justify-between gap-2">
          {brand}
          <span className="flex items-center gap-2">
            <TimerPill size="sm" onJump={onTimer} />
            {gear}
          </span>
        </div>
      </header>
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

export function App() {
  const appData = useAppData();
  return (
    <WorkoutTimerProvider data={appData.data}>
      <Shell {...appData} />
    </WorkoutTimerProvider>
  );
}

function Shell({ data, error, change, replace }: ReturnType<typeof useAppData>) {
  const [tab, setTab] = useState<Tab>("log");
  const [settings, setSettings] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const glassBar = useGlassBar();
  const dock = useDockSize();
  useWarmToasts();

  const closeSettings = useCallback(() => setSettings(false), []);
  useBackScreen(settings, closeSettings);

  const page: Page = settings ? "settings" : tab;

  const timer = useWorkoutTimer();
  const [cycleRequest, setCycleRequest] = useState<CycleRequest | null>(null);
  const [statFilter, setStatFilter] = useState<StatFilter>({ range: "2w", ex: "" });
  const nav = useMemo<Nav>(() => {
    const openCycle = (id: string, edit?: { dayId?: string }) => {
      setSettings(false);
      setTab("log");
      setCycleRequest({ id, edit: !!edit, dayId: edit?.dayId, at: Date.now() });
    };
    return {
      openCycle,
      jumpToTimer: () => {
        if (timer.act) openCycle(timer.act.c.id, { dayId: timer.act.day.id });
      },
      openAnalytics: (ex) => {
        setSettings(false);
        setTab("stats");
        setStatFilter((f) => ({ ...f, ex }));
      },
    };
  }, [timer.act]);

  const toTab = useCallback((i: number) => {
    setSettings(false);
    setTab(TABS[i].value);
  }, []);
  const main = useRef<HTMLElement>(null);
  useTabSwipe(
    main,
    TABS.findIndex((t) => t.value === tab),
    TABS.length,
    !settings,
    toTab,
  );

  useShortcuts({
    tabs: TABS.length,
    onTab: toTab,
    onSettings: () => setSettings(true),
    onHelp: () => setSheet("help"),
    onContinue: () => {
      if (!timer.act?.timer.since) return false;
      nav.jumpToTimer();
      return true;
    },
  });

  return (
    <NavContext.Provider value={nav}>
      <div className="mx-auto min-h-dvh max-w-3xl px-4 pt-[env(safe-area-inset-top)] pb-[calc(112px+env(safe-area-inset-bottom))]">
        <TopBar
          glassBar={glassBar}
          onSettings={() => setSettings(true)}
          onTimer={nav.jumpToTimer}
        />

        <PageHeading
          page={page}
          summary={pageSummary(data, page, statFilter.range)}
          onBack={settings ? closeSettings : undefined}
        />

        {error && (
          <p
            role="alert"
            className="mb-4 rounded-2xl bg-red-100 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            Saved data could not be read, so nothing is saved until this is fixed: {error}
          </p>
        )}

        {/* Every view stays mounted and the others are hidden: mounting a view on each switch
          builds its glass again while the tab lens is still travelling. */}
        <main ref={main}>
          {TABS.map((t) => (
            <section key={t.value} hidden={settings || tab !== t.value}>
              <VisibleContext.Provider value={!settings && tab === t.value}>
                {t.value === "log" ? (
                  <LogTab data={data} change={change} request={cycleRequest} />
                ) : t.value === "workout" ? (
                  <WorkoutTab data={data} change={change} />
                ) : t.value === "plan" ? (
                  <PlanTab data={data} change={change} />
                ) : t.value === "personal" ? (
                  <PersonalTab data={data} change={change} />
                ) : (
                  <AnalyticsTab data={data} filter={statFilter} onFilter={setStatFilter} />
                )}
              </VisibleContext.Provider>
            </section>
          ))}
          <section hidden={!settings}>
            <SettingsView
              data={data}
              change={change}
              replace={replace}
              openSheet={setSheet}
              afterDialog={afterDialog}
            />
          </section>
        </main>

        <nav
          aria-label="Tabs"
          className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 flex justify-center px-2"
        >
          <GlassTabs
            aria-label="Tabs"
            size={dock}
            value={settings ? null : tab}
            onValueChange={(next) => {
              setSettings(false);
              setTab(next);
            }}
            options={TABS.map((t) => (dock === "lg" ? t : { value: t.value, label: t.label }))}
          />
        </nav>

        <InfoSheets sheet={sheet} onClose={() => setSheet(null)} data={data} />
        <AskDialog />
        <GlassToaster />
      </div>
    </NavContext.Provider>
  );
}
