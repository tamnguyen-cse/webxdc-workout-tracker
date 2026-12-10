import { useState, useSyncExternalStore } from "react";

import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  createConfirm,
} from "@/components/liquid-glass/glass-dialog";
import { useBackScreen } from "@/lib/back";

/** A question before something that cannot be taken back, written as Apple writes an alert. */
export type Question = {
  /** What will happen, as a question: "Erase everything?". */
  title: string;
  /** Only what the title cannot say. */
  description?: string;
  /** The verb on the main action: "Remove", "Replace". */
  confirm: string;
};

const confirm = createConfirm();
let current: Question | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/**
 * Asks the question in the app's one alert and resolves true when the main action answers it.
 * Every confirm in the app goes through here: `window.confirm` shows nothing in Delta Chat on iOS.
 */
export function ask(question: Question): Promise<boolean> {
  current = question;
  for (const listener of listeners) listener();
  return confirm();
}

/** The alert `ask()` opens. Render it once, near the root. */
export function AskDialog() {
  const question = useSyncExternalStore(subscribe, () => current);
  const [open, setOpen] = useState(false);
  useBackScreen(open, () => confirm.controller.close());

  return (
    <GlassDialog alert controller={confirm.controller} onOpenChange={setOpen}>
      <GlassDialogContent>
        <GlassDialogTitle>{question?.title}</GlassDialogTitle>
        {question?.description && (
          <GlassDialogDescription>{question.description}</GlassDialogDescription>
        )}
        <GlassDialogFooter>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose variant="solid" value="confirm">
            {question?.confirm}
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
