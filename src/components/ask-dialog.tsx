import { useState, useSyncExternalStore } from "react";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  createAlertDialogController,
  useBackScreen,
} from "@/ui";

/**
 * The glass of every dialog in the app. The kit's defaults (tint 0.6, a 10 px frost, the page
 * dimmed 30 %) left the cards and the hero behind an alert readable through its text.
 */
export const PANE_GLASS = { tint: 0.85, blur: 20, dim: 0.45 } as const;

/**
 * One answer besides Cancel: a verb or two ("Delete", "Archive"). `destructive` words it in red,
 * for an answer that destroys what the user may not have set out to destroy.
 */
export type Answer = { value: string; label: string; main?: boolean; destructive?: boolean };

/** A question before something that cannot be taken back, written as Apple writes an alert. */
export type Choice = {
  /** What will happen, as a question: "Erase everything?". */
  title: string;
  /** Only what the title cannot say. */
  description?: string;
  /** At most two besides Cancel, which always comes first; the `main` one is the solid one. */
  answers: Answer[];
};

export type Question = Omit<Choice, "answers"> & {
  /** The verb on the one main action: "Remove", "Replace". */
  confirm: string;
};

const controller = createAlertDialogController();
let current: Choice | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/**
 * Asks in the app's one alert and resolves the value of the answer picked, or null for
 * Cancel, Escape or Back. Every confirm in the app goes through here: `window.confirm` shows
 * nothing in Delta Chat on iOS.
 */
export async function choose(choice: Choice): Promise<string | null> {
  current = choice;
  for (const listener of listeners) listener();
  const { returnValue } = await controller.open();
  return choice.answers.some((a) => a.value === returnValue) ? String(returnValue) : null;
}

/** A yes-or-Cancel question: true when its one main action answers it. */
export async function ask(question: Question): Promise<boolean> {
  const { confirm, ...rest } = question;
  return (
    (await choose({ ...rest, answers: [{ value: "confirm", label: confirm, main: true }] })) ===
    "confirm"
  );
}

/** The main answer is solid even when it destroys, as the kit asks when the user chose it. */
export function variantOf(answer: Answer): "solid" | "destructive" | "quiet" {
  if (answer.main) return "solid";
  return answer.destructive ? "destructive" : "quiet";
}

/** The alert `choose()` and `ask()` open. Render it once, near the root. */
export function AskDialog() {
  const choice = useSyncExternalStore(subscribe, () => current);
  const [open, setOpen] = useState(false);
  useBackScreen(open, () => controller.close());

  return (
    <GlassDialog alert controller={controller} onOpenChange={setOpen}>
      <GlassDialogContent {...PANE_GLASS}>
        <GlassDialogTitle>{choice?.title}</GlassDialogTitle>
        {choice?.description && (
          <GlassDialogDescription>{choice.description}</GlassDialogDescription>
        )}
        <GlassDialogFooter>
          <GlassDialogClose>Cancel</GlassDialogClose>
          {choice?.answers.map((a) => (
            <GlassDialogClose key={a.value} value={a.value} variant={variantOf(a)}>
              {a.label}
            </GlassDialogClose>
          ))}
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
