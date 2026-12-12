import { useRef, useState, type ReactNode } from "react";

import { ask } from "@/components/ask-dialog";
import {
  BackupIcon,
  ChevronIcon,
  EraseIcon,
  HelpIcon,
  RestoreIcon,
  SavedIcon,
} from "@/components/icons";
import type { Sheet } from "@/components/info-sheets";
import { LevelList } from "@/components/level-list";
import { GlassSlideToConfirm, GlassTabs } from "@/components/liquid-glass";
import { toast } from "@/components/liquid-glass/glass-toast";
import { APP_VERSION } from "@/lib/about";
import { sessionCount } from "@/lib/model";
import { backupName, backupText, readBackup } from "@/lib/store";
import { EraseCancelled, eraseAll, eraseOutcome, fmtSize, storageUse } from "@/lib/storage-use";
import type { AppState } from "@/lib/types";
import { plural, today } from "@/lib/units";
import { chooseTheme, currentTheme, type Theme } from "@/lib/theme";
import { webxdc } from "@/lib/webxdc";

const THEMES: readonly { value: Theme; label: string }[] = [
  { value: "os", label: "OS" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

type Props = {
  data: AppState;
  change: (next: (current: AppState) => AppState) => void;
  replace: (next: AppState) => void;
  openSheet: (sheet: Exclude<Sheet, null>) => void;
  /** Runs a toast once the dialog it follows has closed. */
  afterDialog: (show: () => void) => void;
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2">
    <h2 className="px-1 text-xs font-semibold tracking-wide text-neutral-500 uppercase">{title}</h2>
    <div className="flex flex-col divide-y divide-black/5 overflow-hidden rounded-2xl bg-white dark:divide-white/10 dark:bg-neutral-900">
      {children}
    </div>
  </section>
);

type RowProps = { lead: ReactNode; title: string; sub: ReactNode; onClick?: () => void };

/* One row of a grouped list: a button with a chevron when it does something, else text. */
function Row({ lead, title, sub, onClick }: RowProps) {
  const body = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300 [&_svg]:size-5">
        {lead}
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-[15px] font-semibold">{title}</b>
        <span className="block text-sm text-neutral-500">{sub}</span>
      </span>
    </>
  );
  const layout = "flex w-full items-center gap-3 px-4 py-3 text-left";
  if (!onClick) return <div className={layout}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${layout} hover:bg-black/[0.03] dark:hover:bg-white/[0.04]`}
    >
      {body}
      <span className="text-neutral-400 [&_svg]:size-4">
        <ChevronIcon />
      </span>
    </button>
  );
}

function StorageLine({ data }: { data: AppState }) {
  const counts = [
    plural(data.exercises.length, "exercise"),
    plural(data.templates.length, "plan"),
    plural(data.cycles.length, "cycle"),
    plural(sessionCount(data), "session"),
  ].join(" · ");
  let use;
  try {
    use = storageUse(localStorage);
  } catch (error) {
    return <>Storage size unavailable: {message(error)}</>;
  }
  return (
    <>
      {counts}
      <br />
      {fmtSize(use.app)} used · {fmtSize(use.free)} available
      {use.almostFull && (
        <span className="block text-red-600 dark:text-red-400">
          Almost full: back up, then erase old records.
        </span>
      )}
    </>
  );
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* A backup is the one way to move the data: in a messenger it is shared into the chat, where
   downloads do nothing; in a browser it downloads. */
async function makeBackup(data: AppState): Promise<void> {
  const day = today();
  const text = backupText(data);
  const x = webxdc();
  if (!x?.sendToChat) return download(backupName(day), text);
  try {
    await x.sendToChat({
      file: { name: backupName(day), plainText: text },
      text: `Workout Tracker backup · ${day}`,
    });
  } catch (error) {
    toast.error("Backup failed", { description: message(error) });
  }
}

/* Settings is a page, not a tab. Changes apply at once, with no Save. */
export function SettingsView({ data, change, replace, openSheet, afterDialog }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const [eraseKey, setEraseKey] = useState(0);

  const restoreFrom = async (text: string) => {
    let next: AppState;
    try {
      next = readBackup(text, data.personal);
    } catch (error) {
      toast.error("Restore failed", { description: message(error) });
      return;
    }
    const agreed = await ask({
      title: "Replace everything on this device?",
      description:
        `The backup holds ${plural(next.templates.length, "plan")}, ` +
        `${plural(next.cycles.length, "cycle")} and ${plural(sessionCount(next), "session")}. ` +
        "You can’t undo this.",
      confirm: "Replace",
    });
    if (!agreed) return;
    replace(next);
    afterDialog(() => toast.success("Backup restored"));
  };

  const restore = async () => {
    const x = webxdc();
    if (!x?.importFiles) return fileInput.current?.click();
    try {
      const [file] = await x.importFiles({ extensions: [".json"] });
      if (file) await restoreFrom(await file.text());
    } catch (error) {
      toast.error("Restore failed", { description: message(error) });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Group title="Appearance">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-[15px] font-semibold">Theme</span>
          <GlassTabs
            aria-label="Theme"
            value={theme}
            onValueChange={(v) => {
              chooseTheme(v);
              setTheme(v);
            }}
            options={THEMES}
          />
        </div>
      </Group>

      <LevelList data={data} change={change} />

      <Group title="Data">
        <Row
          lead={<SavedIcon />}
          title="Safely saved on this device"
          sub={<StorageLine data={data} />}
        />
        <Row
          lead={<BackupIcon />}
          title="Make a backup"
          sub="All your exercises, plans, cycles, sessions and settings in one file."
          onClick={() => void makeBackup(data)}
        />
        <Row
          lead={<RestoreIcon />}
          title="Restore a backup"
          sub="Bring back your workouts from a backup file."
          onClick={() => void restore()}
        />
        <div className="flex flex-col gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950 dark:text-red-400 [&_svg]:size-5">
              <EraseIcon />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-[15px] font-semibold text-red-600 dark:text-red-400">
                Erase everything
              </b>
              <span className="block text-sm text-neutral-500">
                Every exercise, plan, cycle and session, your body data, settings and a running
                workout timer leave this device. Make a backup first if you may want them back.
              </span>
            </span>
          </div>
          <GlassSlideToConfirm
            key={eraseKey}
            size="md"
            fillClassName="bg-red-600 text-white"
            pendingLabel="Confirm to erase"
            successLabel="Erased"
            onConfirm={async () => {
              // The slide alone is one gesture from gone: an alert asks once more. A Cancel
              // rejects, so the thumb springs back to the start.
              const agreed = await ask({
                title: "Erase everything?",
                description: "Everything on this device goes. It can’t be undone.",
                confirm: "Erase",
              });
              if (!agreed) throw new EraseCancelled();
              eraseAll(localStorage);
              // Start clean, as a fresh install: data/seed.js and the default layout.
              setTimeout(() => location.reload(), 600);
            }}
            onConfirmError={(error) => {
              const out = eraseOutcome(error);
              if (out.kind === "reset") setEraseKey((k) => k + 1);
              else toast.error("Erase failed", { description: out.description });
            }}
          >
            Slide to erase everything
          </GlassSlideToConfirm>
        </div>
      </Group>

      <Group title="About">
        <Row
          lead={<img src="./icon.png" alt="" width={36} height={36} className="rounded-xl" />}
          title="Workout Tracker"
          sub={`Version ${APP_VERSION} · what it does, your data, what’s new`}
          onClick={() => openSheet("about")}
        />
        <Row
          lead={<HelpIcon />}
          title="Help"
          sub="A quick guide to using the app."
          onClick={() => openSheet("help")}
        />
      </Group>

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // the same file can be picked again
          if (file) void file.text().then(restoreFrom);
        }}
      />
    </div>
  );
}
