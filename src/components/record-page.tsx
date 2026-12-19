import { useContext, useEffect, useRef, type ReactNode } from "react";

import { VisibleContext, useNav } from "@/components/nav";
import { useSheetSwipe } from "@/components/use-sheet-swipe";
import { TimerPill, useWorkoutTimer } from "@/components/workout-timer";
import { OVER_PAGE, anyOpen } from "@/lib/over-page";
import { lockPage } from "@/lib/page-lock";
import { isTyping, pageRoute, viewAction, type ViewAction } from "@/lib/shortcuts";
import { BackIcon, GlassButton, TitleBar, useBackScreen, useGlassBar } from "@/ui";

type Props = {
  /** Where the page sits: "Workout", "Plan / Edit v2". */
  crumb: string;
  /** The big title, or (in an editor) the name field. */
  title: ReactNode;
  /** The page's actions, at the bar's end. */
  actions?: ReactNode;
  /** Back, ✕, Esc and the messenger's Back all come here: an editor asks before dropping edits. */
  onClose: () => void;
  /** An editor's Save, also on ⌘Enter. */
  onSave?: () => void;
  /** A view's actions on keys: E edit, D duplicate, A restore, M done, ⌘⌫ delete. */
  keys?: Partial<Record<Exclude<ViewAction, "continue">, () => void>>;
  children: ReactNode;
};

/**
 * The page bar's own buttons (Back, Edit, Delete Forever) are tinted in the page's colours.
 * Clear glass there pictured what lay around it: the app's top bar under the page (the logo,
 * the Settings gear) and the page's own text, mirrored in the button's rim.
 */
export const BAR_BUTTON = "bg-white text-neutral-900 dark:bg-neutral-800 dark:text-white";

/**
 * The ⋯ menu's trigger takes no `material`: with `data-glass-fill` its glass, and the menu it
 * opens, take this background instead, as a tinted button's do. The `!` beats the kit's own.
 */
export const BAR_MENU = "!bg-white text-neutral-900 dark:!bg-neutral-800 dark:text-white";

/**
 * A record's own page over the tab: its view or its editor. A plain panel (the glass is on
 * its controls), the bar at the top and the page scrolling under it. Phones see it full
 * screen; wider screens a centred column.
 */
export function RecordPage({ crumb, title, actions, onClose, onSave, keys, children }: Props) {
  const visible = useContext(VisibleContext);
  const nav = useNav();
  const timer = useWorkoutTimer();
  const playing = !!timer.act?.timer.since;
  const glassBar = useGlassBar();
  useBackScreen(visible, onClose);
  const scroller = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  // a view closes on a swipe down; an editor never does, so a stray drag loses no edits
  useSheetSwipe(root, scroller, visible && !onSave, onClose);
  // Only the page on screen holds the lock: one left open in a hidden tab must not freeze the
  // tab the user switched to.
  useEffect(() => (visible ? lockPage(document.documentElement, scrollY) : undefined), [visible]);

  const handlers = useRef({ onClose, onSave, keys, playing, jump: nav.jumpToTimer });
  useEffect(() => {
    handlers.current = { onClose, onSave, keys, playing, jump: nav.jumpToTimer };
  });

  useEffect(() => {
    scroller.current?.focus({ preventScroll: true });
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      const { onClose: close, onSave: save, keys: on, playing: live, jump } = handlers.current;
      // Only an open surface takes the key: a closed list still mounted would block Esc.
      const over = anyOpen(document.querySelectorAll(OVER_PAGE));
      const route = pageRoute(event, over, !!save);
      if (route === "ignore") return;
      if (route === "save") {
        event.preventDefault();
        save?.();
        return;
      }
      if (route === "close") {
        close();
        return;
      }
      const target = event.target instanceof Element ? event.target : null;
      const action = viewAction(event, isTyping(target), !!target?.closest("button, a"));
      if (action === "continue") {
        if (!live) return;
        event.preventDefault();
        jump();
        return;
      }
      const run = action && on?.[action];
      if (!run) return;
      event.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible]);

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      data-record-page=""
      aria-label={crumb}
      className="fixed inset-0 z-30 flex flex-col bg-neutral-100 motion-safe:animate-[record-in_200ms_ease-out] dark:bg-neutral-950"
    >
      {glassBar ? (
        // Snaptic's own Back leaves the page; the crumb and actions join its row.
        <TitleBar>
          <span className="min-w-0 flex-1 truncate text-sm text-neutral-500">{crumb}</span>
          <TimerPill onJump={nav.jumpToTimer} />
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        </TitleBar>
      ) : (
        <header className="shrink-0 pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-4">
            <GlassButton
              aria-label="Back"
              title="Back (Esc)"
              icon={<BackIcon />}
              material="tinted"
              className={`w-10 shrink-0 !px-0 ${BAR_BUTTON}`}
              onClick={onClose}
            />
            <span className="min-w-0 flex-1 truncate text-sm text-neutral-500">{crumb}</span>
            <TimerPill onJump={nav.jumpToTimer} />
            <div className="flex shrink-0 items-center gap-2">{actions}</div>
          </div>
        </header>
      )}
      <div
        ref={scroller}
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain outline-none"
      >
        <div
          // Clips the glass canvases' bleed past each control. On the scroller itself
          // `overflow-x-hidden` still lets focus scroll it sideways (opening a picker did).
          className={`mx-auto max-w-3xl overflow-x-clip px-4 pb-[calc(32px+env(safe-area-inset-bottom))] ${
            glassBar ? "pt-[calc(env(safe-area-inset-top)+12px)]" : "pt-2"
          }`}
        >
          <div className="mb-4">{title}</div>
          {children}
        </div>
      </div>
    </div>
  );
}

type PropProps = {
  label: string;
  /** A line icon before the label; the label column widens to keep "Workouts/week" on one line. */
  icon?: ReactNode;
  /** A control wider than the value column (a segmented control) goes under its label on a phone. */
  stack?: boolean;
  children?: ReactNode;
};

/** A property row: grey label on the left, value on the right, "Empty" when blank. */
export function Prop({ label, icon, stack = false, children }: PropProps) {
  const empty =
    children === undefined ||
    children === null ||
    children === "" ||
    children === 0 ||
    children === false;
  const row = stack
    ? "flex-col items-start gap-1.5 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:py-1.5"
    : "items-center gap-3 py-1.5";
  // Whole class names, so Tailwind finds them.
  const width = icon ? (stack ? "sm:w-32" : "w-32") : stack ? "sm:w-28" : "w-28";
  return (
    <div
      className={`flex min-h-10 border-b border-black/5 last:border-0 dark:border-white/10 ${row}`}
    >
      <span
        className={`flex shrink-0 items-center gap-1.5 text-sm text-neutral-500 [&_svg]:size-4 ${width}`}
      >
        {icon}
        {label}
      </span>
      <span className={`min-w-0 text-[15px] ${stack ? "max-w-full sm:flex-1" : "flex-1"}`}>
        {empty ? <span className="text-neutral-400">Empty</span> : children}
      </span>
    </div>
  );
}

/** A small uppercase heading over a block of the page. */
export const BlockHeading = ({ children }: { children: ReactNode }) => (
  <h3 className="mt-6 mb-2 flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
    {children}
  </h3>
);

/** A plain panel on the page. */
export const Panel = ({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) => <div className={`rounded-2xl bg-white p-4 dark:bg-neutral-900 ${className}`}>{children}</div>;
