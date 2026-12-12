import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/components/liquid-glass/glass-toast";
import { loadState, readSeed, tryChange, trySave } from "@/lib/store";
import { upgrade } from "@/lib/migrations";
import type { AppState } from "@/lib/types";

declare global {
  interface Window {
    /** Set by data/seed.js, a classic script index.html loads before the app. */
    WT_SEED?: unknown;
  }
}

/* A change that failed. A new object each time, so the same message twice shows twice. */
type Problem = { message: string };

type Loaded = { data: AppState; error: string | null; problem: Problem | null };

function readStored(): Loaded {
  try {
    return { data: loadState(localStorage, window.WT_SEED), error: null, problem: null };
  } catch (error) {
    // Show what went wrong and never overwrite data this version cannot read.
    console.error(error);
    return {
      data: upgrade(readSeed(window.WT_SEED)),
      error: error instanceof Error ? error.message : String(error),
      problem: null,
    };
  }
}

/**
 * The app's data and one way to change it: every change is saved at once. While the stored
 * data could not be read, changes stay in memory only, so the stored copy is never lost.
 * A change that throws or a save that fails shows a toast; the app keeps running.
 */
export function useAppData() {
  const [{ data, error, problem }, setLoaded] = useState(readStored);

  // The updater stays pure (React may run it twice): a failed change is kept in state and
  // shown by the effect below, never toasted from inside the updater.
  const change = useCallback(
    (next: (current: AppState) => AppState) => {
      setLoaded((current) => {
        const result = tryChange(current.data, next);
        if (result.problem) return { ...current, problem: { message: result.problem } };
        return { ...current, data: result.data };
      });
    },
    [setLoaded],
  );

  /** Replaces everything (a restored backup); it is saved even over data that failed to load. */
  const replace = useCallback(
    (next: AppState) => setLoaded((current) => ({ ...current, data: next, error: null })),
    [setLoaded],
  );

  // The last data written (or read) from storage. Comparing against it, rather than skipping
  // a first render, stays right when StrictMode runs this effect twice on mount.
  const saved = useRef(data);
  useEffect(() => {
    if (error || data === saved.current) return;
    const failure = trySave(localStorage, data);
    if (failure) toast.error(failure);
    else saved.current = data;
  }, [data, error]);

  useEffect(() => {
    if (problem) toast.error(problem.message);
  }, [problem]);

  return { data, error, change, replace };
}
