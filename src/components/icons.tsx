import type { SVGProps } from "react";

/* Line icons, 24 × 24, stroke in currentColor (the Prism app's set). The kit ships none and
   sizes the icons it holds, so these carry no size of their own. */
const Line = (props: SVGProps<SVGSVGElement>) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  />
);

export const LogIcon = () => (
  <Line>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 9.5h17M8 3v3.5M16 3v3.5M8 13.5h3M8 17h6" />
  </Line>
);

export const PlanIcon = () => (
  <Line>
    <rect x="4" y="4" width="16" height="16" rx="3" />
    <path d="M8 9h8M8 12.5h8M8 16h5" />
  </Line>
);

export const WorkoutIcon = () => (
  <Line>
    <path d="M3 12h2.5M8.5 12h7M18.5 12H21" />
    <rect x="5.5" y="6.5" width="3" height="11" rx="1.2" />
    <rect x="15.5" y="6.5" width="3" height="11" rx="1.2" />
  </Line>
);

export const PersonalIcon = () => (
  <Line>
    <circle cx="12" cy="7.5" r="3.5" />
    <path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6" />
  </Line>
);

export const StatsIcon = () => (
  <Line>
    <path d="M4 19.5h16" />
    <rect x="5.5" y="11.5" width="3" height="8" rx="1" />
    <rect x="10.5" y="6.5" width="3" height="13" rx="1" />
    <rect x="15.5" y="9" width="3" height="10.5" rx="1" />
  </Line>
);

export const GearIcon = () => (
  <Line>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Line>
);

export const BackIcon = () => (
  <Line>
    <path d="M15 5l-7 7 7 7" />
  </Line>
);

export const ChevronIcon = () => (
  <Line>
    <path d="M9 6l6 6-6 6" />
  </Line>
);

export const CloseIcon = () => (
  <Line>
    <path d="M6 6l12 12M18 6L6 18" />
  </Line>
);

export const SavedIcon = () => (
  <Line>
    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />
    <path d="M4 7.5l8 4.5 8-4.5M12 12v9" />
  </Line>
);

export const BackupIcon = () => (
  <Line>
    <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </Line>
);

export const RestoreIcon = () => (
  <Line>
    <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </Line>
);

export const EraseIcon = () => (
  <Line>
    <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
  </Line>
);

export const OfflineIcon = () => (
  <Line>
    <path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.8M14.5 10.4A10 10 0 0 1 19 13" />
    <path d="M2 9.5a14.5 14.5 0 0 1 4.2-2.7M10.6 5.6A14.5 14.5 0 0 1 22 9.5M12 20h.01" />
  </Line>
);

export const HelpIcon = () => (
  <Line>
    <path d="M2.5 9L12 4.5 21.5 9 12 13.5z" />
    <path d="M6.5 11v4.5c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3V11M21.5 9v5" />
  </Line>
);

export const PlusIcon = () => (
  <Line>
    <path d="M12 5v14M5 12h14" />
  </Line>
);

export const DotsIcon = () => (
  <Line>
    <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth={3} />
  </Line>
);

export const FilterIcon = () => (
  <Line>
    <path d="M4 6h16M7 12h10M10 18h4" />
  </Line>
);

export const SearchIcon = () => (
  <Line>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M20 20l-4.2-4.2" />
  </Line>
);

export const StarIcon = ({ filled = false }: { filled?: boolean }) => (
  <Line fill={filled ? "currentColor" : "none"}>
    <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
  </Line>
);

export const UpIcon = () => (
  <Line>
    <path d="M6 15l6-6 6 6" />
  </Line>
);

export const DownIcon = () => (
  <Line>
    <path d="M6 9l6 6 6-6" />
  </Line>
);

export const ClockIcon = () => (
  <Line>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 1.5M9.5 2h5M12 2v3" />
  </Line>
);

export const PauseIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="6" y="4" width="4" height="16" rx="1.2" />
    <rect x="14" y="4" width="4" height="16" rx="1.2" />
  </svg>
);

export const PlayIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 4.8a1 1 0 0 1 1.5-.86l11 6.7a1 1 0 0 1 0 1.72l-11 6.7A1 1 0 0 1 7 18.2V4.8Z" />
  </svg>
);

export const ResetIcon = () => (
  <Line>
    <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
  </Line>
);
