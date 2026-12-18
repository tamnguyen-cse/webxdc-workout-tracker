import type { ReactNode } from "react";

/**
 * The row of Snaptic's minimal bar, for the app's own title and actions. The messenger floats
 * Close (or Back) on the left and its ⋯ menu on the right of that row, so 64 px stay clear at
 * each end. Behind it the page fades and blurs out softly, with no band or edge: the app looks
 * as if no web view frames it. Use it only while `useGlassBar()` is true.
 */
export function TitleBar({ children }: { children: ReactNode }) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[calc(env(safe-area-inset-top)+20px)]">
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-b from-neutral-100 via-neutral-100/75 to-transparent backdrop-blur-md [mask-image:linear-gradient(to_bottom,black_60%,transparent)] dark:from-neutral-950 dark:via-neutral-950/75"
      />
      <div className="pointer-events-auto absolute inset-x-0 top-[calc(env(safe-area-inset-top)-44px)] flex h-11 items-center gap-2 px-16">
        {children}
      </div>
    </header>
  );
}
