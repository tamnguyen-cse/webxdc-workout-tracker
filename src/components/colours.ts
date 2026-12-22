/* The ten value-list colours as Tailwind classes: a soft pill (tint behind strong text) and a
   solid swatch. Written out whole so Tailwind finds every class. */
import type { Colour } from "@/lib/types";

export const PILL: Record<Colour, string> = {
  gray: "bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200",
  brown: "bg-amber-200/70 text-amber-950 dark:bg-amber-950 dark:text-amber-200",
  orange: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  yellow: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200",
  green: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  cyan: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200",
  blue: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  purple: "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200",
  pink: "bg-pink-100 text-pink-800 dark:bg-pink-950 dark:text-pink-200",
  red: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
};

export const SWATCH: Record<Colour, string> = {
  gray: "bg-neutral-400",
  brown: "bg-amber-800",
  orange: "bg-orange-500",
  yellow: "bg-yellow-400",
  green: "bg-green-500",
  cyan: "bg-cyan-500",
  blue: "bg-blue-500",
  purple: "bg-purple-500",
  pink: "bg-pink-500",
  red: "bg-red-500",
};
