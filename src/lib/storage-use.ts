/**
 * How much of this device's localStorage the app uses. localStorage holds about 5 MB per
 * origin, and Chrome and Arc give every file:// page the same origin, so the space left counts
 * every app opened from disk. Sizes are in characters, which is what browsers count against the
 * quota.
 */
import { APP_KEYS, STORAGE_KEY } from "@/lib/store";

export const STORAGE_QUOTA = 5 * 1024 * 1024;

/** Past this share of the quota, Settings warns that storage is almost full. */
export const FULL_SHARE = 0.7;

type Readable = Pick<Storage, "length" | "key" | "getItem">;

/**
 * `saved` is false while the data on screen is the seed: nothing is stored until the first
 * change. Under Snaptic a fresh device writes nothing either (`snaptic-runtime.md`, "What happens
 * at start"), so a packed seed of real data showed as "0 B used".
 */
export type StorageUse = {
  app: number;
  all: number;
  free: number;
  almostFull: boolean;
  saved: boolean;
};

export function storageUse(storage: Readable): StorageUse {
  const mine: readonly string[] = APP_KEYS;
  let app = 0;
  let all = 0;
  let saved = false;
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i) ?? "";
    const n = key.length + (storage.getItem(key) ?? "").length;
    all += n;
    if (mine.includes(key)) app += n;
    if (key === STORAGE_KEY) saved = true;
  }
  return {
    app,
    all,
    free: Math.max(0, STORAGE_QUOTA - all),
    almostFull: all / STORAGE_QUOTA >= FULL_SHARE,
    saved,
  };
}

/** "12.0 KB used", or that nothing is saved yet while the app shows its seed. */
export function usedLine(use: StorageUse): string {
  return use.saved ? `${fmtSize(use.app)} used` : "Not saved on this device yet";
}

/** 900 → "900 B", 2048 → "2.0 KB", 3 MB → "3.0 MB". */
export function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Clears every key the app writes, so the next load starts from the seed. */
export function eraseAll(storage: Pick<Storage, "removeItem">): void {
  for (const key of APP_KEYS) storage.removeItem(key);
}

/** Cancel on the erase alert: the slide resets cleanly, with no error toast. */
export class EraseCancelled extends Error {}

export type EraseOutcome = { kind: "reset" } | { kind: "error"; description: string };

/** Turns an erase rejection into a slide reset on Cancel or a user-facing error otherwise. */
export function eraseOutcome(error: unknown): EraseOutcome {
  if (error instanceof EraseCancelled) return { kind: "reset" };
  return { kind: "error", description: error instanceof Error ? error.message : String(error) };
}
