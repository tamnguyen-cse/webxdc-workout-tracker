import type { ReactNode } from "react";

import { PILL } from "@/components/colours";
import { BodyweightIcon, WorkoutIcon } from "@/components/icons";
import { levelOf } from "@/lib/levels";
import type { Colour, Level } from "@/lib/types";

/** A soft tinted pill: a level, a status, a change. */
export const Pill = ({
  color,
  title,
  children,
}: {
  color: Colour;
  title?: string;
  children: ReactNode;
}) => (
  <span
    title={title}
    className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${PILL[color]}`}
  >
    {children}
  </span>
);

/** "2 · strength" in the level's colour. */
export function LevelPill({
  levels,
  level,
}: {
  levels: readonly Level[];
  level: number | undefined;
}) {
  const l = levelOf(levels, level);
  return (
    <Pill color={l.color}>
      {l.id} · {l.name}
    </Pill>
  );
}

/** What an exercise loads, as a line icon: a standing figure for bodyweight, a dumbbell for weights. */
export const LoadIcon = ({ bw }: { bw: boolean | undefined }) => (
  <span aria-hidden className="inline-flex shrink-0 text-neutral-500 [&_svg]:size-4">
    {bw ? <BodyweightIcon /> : <WorkoutIcon />}
  </span>
);

/** Bodyweight is the base load; weights only. */
export const BwPill = ({ bw }: { bw: boolean | undefined }) => (
  <Pill color="gray" title={bw ? "Bodyweight exercise" : "External weight only (not bodyweight)"}>
    <span className="inline-flex items-center gap-1 [&_svg]:size-3.5">
      {bw ? <BodyweightIcon /> : <WorkoutIcon />}
      {bw ? "bodyweight" : "weights"}
    </span>
  </Pill>
);

/** A video link, shown as "▶ video", never as the raw address. */
export const VideoLink = ({
  url,
  label = "▶ video",
}: {
  url: string | undefined;
  label?: string;
}) =>
  url ? (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
    >
      {label}
    </a>
  ) : null;
