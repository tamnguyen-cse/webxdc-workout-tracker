import type { ReactNode } from "react";

import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { ABOUT, APP_UPDATED, APP_VERSION, CHANGES, HELP } from "@/lib/about";
import { useBackScreen } from "@/lib/back";
import { SHORTCUTS } from "@/lib/shortcuts";
import { sessionCount } from "@/lib/model";
import { STORAGE_KEY } from "@/lib/store";
import { fmtSize, storageUse } from "@/lib/storage-use";
import type { AppState } from "@/lib/types";
import { plural } from "@/lib/units";
import { webxdc } from "@/lib/webxdc";

export type Sheet = "about" | "help" | null;

const Heading = ({ children }: { children: ReactNode }) => (
  <h3 className="mt-5 mb-2 text-xs font-semibold tracking-wide uppercase opacity-60 first:mt-0">
    {children}
  </h3>
);

function savedSize(): string {
  try {
    return fmtSize(storageUse(localStorage).app);
  } catch (error) {
    console.warn("Storage size unavailable:", error);
    return "unavailable";
  }
}

function AboutBody({ data }: { data: AppState }) {
  const details: [string, ReactNode][] = [
    ["Version", APP_VERSION],
    ["Updated", APP_UPDATED],
    ["Runs in", webxdc() ? "Delta Chat (mini app)" : "Web browser"],
    ["Saved data", `${savedSize()} · ${plural(sessionCount(data), "session")}`],
    ["Storage key", <code key="key">{STORAGE_KEY}</code>],
  ];
  return (
    <>
      <div className="flex flex-col items-center gap-1 pb-2 text-center">
        <img src="./icon.png" alt="" width={64} height={64} className="rounded-2xl" />
        <p className="text-sm opacity-70">
          Version {APP_VERSION} · updated {APP_UPDATED}
        </p>
      </div>
      <Heading>What it does</Heading>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {ABOUT.features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <Heading>Your data</Heading>
      <dl className="space-y-2 text-sm">
        {ABOUT.data.map((d) => (
          <div key={d.title}>
            <dt className="font-semibold">{d.title}</dt>
            <dd className="opacity-70">{d.text}</dd>
          </div>
        ))}
      </dl>
      <Heading>What’s new</Heading>
      <ul className="space-y-3 text-sm">
        {CHANGES.map((c) => (
          <li key={c.v}>
            <span className="font-semibold">{c.v}</span>{" "}
            <span className="opacity-60">{c.date}</span>
            <p className="opacity-80">{c.what}</p>
          </li>
        ))}
      </ul>
      <Heading>Details</Heading>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="opacity-60">{label}</dt>
            <dd className="text-right break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function HelpBody() {
  return (
    <>
      <Heading>Quick guide</Heading>
      <ol className="list-decimal space-y-2 pl-5 text-sm">
        {HELP.steps.map(([title, text]) => (
          <li key={title}>
            <b>{title}</b>
            <p className="opacity-80">{text}</p>
          </li>
        ))}
      </ol>
      {SHORTCUTS.map(([group, rows]) => (
        <div key={group}>
          <Heading>Keyboard · {group}</Heading>
          <table className="w-full text-sm">
            <tbody>
              {rows.map(([keys, what]) => (
                <tr key={keys} className="align-top">
                  <td className="py-1 pr-3 whitespace-nowrap">
                    <kbd className="rounded-md bg-black/5 px-1.5 py-0.5 font-mono text-xs dark:bg-white/10">
                      {keys}
                    </kbd>
                  </td>
                  <td className="py-1 opacity-80">{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}

/* About and Help: read-only panes over Settings. The pane never scrolls; its body does. */
export function InfoSheets({
  sheet,
  onClose,
  data,
}: {
  sheet: Sheet;
  onClose: () => void;
  data: AppState;
}) {
  useBackScreen(sheet !== null, onClose);
  return (
    <GlassDialog open={sheet !== null} onOpenChange={(open) => !open && onClose()}>
      <GlassDialogContent>
        <GlassDialogTitle>{sheet === "help" ? "Help" : "Workout Tracker"}</GlassDialogTitle>
        {sheet === "about" && <GlassDialogDescription>{ABOUT.summary}</GlassDialogDescription>}
        <div className="min-h-0 overflow-y-auto">
          {sheet === "about" && <AboutBody data={data} />}
          {sheet === "help" && <HelpBody />}
        </div>
        <GlassDialogFooter>
          <GlassDialogClose variant="solid">Done</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
