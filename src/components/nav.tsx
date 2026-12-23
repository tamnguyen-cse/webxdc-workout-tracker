import { createContext, useContext } from "react";

/** Ways to reach another tab's page from anywhere in the app. */
export type Nav = {
  /** Opens a cycle's page, or its session editor on a day. */
  openCycle: (id: string, edit?: { dayId?: string }) => void;
  /** Opens the session editor on the active timer's day. */
  jumpToTimer: () => void;
  /** Shows the Analytics tab with an exercise picked, by id. */
  openAnalytics: (exId: string) => void;
};

export const NavContext = createContext<Nav | null>(null);

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useNav needs a NavContext provider around it");
  return nav;
}

/**
 * Whether the tab around a component is the one on screen. Every tab stays mounted, so a page
 * left open in a hidden tab must not answer Back or Esc.
 */
export const VisibleContext = createContext(true);

/** A cycle page or editor that another tab asked the Log tab to open. */
export type CycleRequest = { id: string; edit: boolean; dayId?: string; at: number };
