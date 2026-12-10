import { useCallback, useState } from "react";

import { loadState, readSeed, saveState } from "@/lib/store";
import { upgrade } from "@/lib/migrations";
import type { AppState } from "@/lib/types";

declare global {
  interface Window {
    /** Set by data/seed.js, a classic script index.html loads before the app. */
    WT_SEED?: unknown;
  }
}

type Loaded = { data: AppState; error: string | null };

function readStored(): Loaded {
  try {
    return { data: loadState(localStorage, window.WT_SEED), error: null };
  } catch (error) {
    // Show what went wrong and never overwrite data this version cannot read.
    console.error(error);
    return {
      data: upgrade(readSeed(window.WT_SEED)),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * The app's data and one way to change it: every change is saved at once. While the stored
 * data could not be read, changes stay in memory only, so the stored copy is never lost.
 */
export function useAppData() {
  const [{ data, error }, setLoaded] = useState(readStored);

  const change = useCallback(
    (next: (current: AppState) => AppState) => {
      setLoaded((current) => {
        const updated = next(current.data);
        if (!current.error) saveState(localStorage, updated);
        return { data: updated, error: current.error };
      });
    },
    [setLoaded],
  );

  /** Replaces everything (a restored backup) and saves it, even over data that failed to load. */
  const replace = useCallback(
    (next: AppState) => {
      saveState(localStorage, next);
      setLoaded({ data: next, error: null });
    },
    [setLoaded],
  );

  return { data, error, change, replace };
}
