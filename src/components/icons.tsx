import { Line } from "@/ui";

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

/* A standing figure: an exercise whose base load is the body. Weights use WorkoutIcon. */
export const BodyweightIcon = () => (
  <Line>
    <circle cx="12" cy="4.5" r="2" />
    <path d="M6 9.5h12M12 9.5v5M12 14.5l-3 6M12 14.5l3 6" />
  </Line>
);

export const RulerIcon = () => (
  <Line>
    <rect x="8" y="2.5" width="8" height="19" rx="1.5" />
    <path d="M8 6.5h3M8 10h2M8 13.5h3M8 17h2" />
  </Line>
);

export const ScaleIcon = () => (
  <Line>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="M8 9a5.5 5.5 0 0 1 8 0M12 9.5l1.5-2" />
  </Line>
);

export const CakeIcon = () => (
  <Line>
    <path d="M4.5 20.5v-7a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v7M3 20.5h18" />
    <path d="M4.5 15.5c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0M12 11.5V8M12 5.5v-.01" />
  </Line>
);

export const GenderIcon = () => (
  <Line>
    <circle cx="10" cy="14" r="5" />
    <path d="M13.5 10.5L20 4M15 4h5v5" />
  </Line>
);

export const RangeIcon = () => (
  <Line>
    <path d="M3.5 12h17M7 8.5L3.5 12 7 15.5M17 8.5l3.5 3.5-3.5 3.5" />
  </Line>
);

export const FlameIcon = () => (
  <Line>
    <path d="M12 21c3.6 0 6-2.4 6-5.8 0-3.7-2.8-5.7-3.8-9.7-1.9 1.4-2.7 3.4-2.7 5.2C10.3 9.7 9.4 8.6 9.2 7 7.3 8.9 6 11.6 6 14.6 6 18.4 8.4 21 12 21z" />
  </Line>
);

export const BoltIcon = () => (
  <Line>
    <path d="M13 2.5L4.5 13.5H12l-1 8 8.5-11H12z" />
  </Line>
);

export const TargetIcon = () => (
  <Line>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.5" />
  </Line>
);

export const ProteinIcon = () => (
  <Line>
    <path d="M12 3.5c-3.3 0-6 4.6-6 9.3C6 16.8 8.7 20.5 12 20.5s6-3.7 6-7.7c0-4.7-2.7-9.3-6-9.3z" />
  </Line>
);

export const CheckIcon = () => (
  <Line>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Line>
);
