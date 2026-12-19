/** Each page's title, tint and icon: its heading in the page, and in a list tab's band. */
import type { ReactNode } from "react";

import { LogIcon, PersonalIcon, PlanIcon, StatsIcon, WorkoutIcon } from "@/components/icons";
import type { Page } from "@/lib/summary";
import type { Colour } from "@/lib/types";
import { GearIcon } from "@/ui";

export const PAGE: Record<Page, { title: string; tint: Colour; icon: ReactNode }> = {
  log: { title: "Log", tint: "blue", icon: <LogIcon /> },
  plan: { title: "Plan", tint: "green", icon: <PlanIcon /> },
  workout: { title: "Workout", tint: "orange", icon: <WorkoutIcon /> },
  personal: { title: "Personal", tint: "pink", icon: <PersonalIcon /> },
  stats: { title: "Analytics", tint: "purple", icon: <StatsIcon /> },
  settings: { title: "Settings", tint: "gray", icon: <GearIcon /> },
};
