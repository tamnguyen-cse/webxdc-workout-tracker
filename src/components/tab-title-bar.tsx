import type { ReactNode } from "react";

/**
 * The row of Snaptic's minimal bar over the main tabs, as money-tracker's: the page fades and
 * blurs out softly behind it, with no band or edge. The messenger floats Close and its ⋯ menu
 * at the ends of that row, so 64 px stay clear at each end. Main pages only: a record page keeps
 * `@/ui`'s `TitleBar`, whose solid strip stops its Save and Edit glass from bending the page
 * scrolling under them, as an overlay must. Use it only while `useGlassBar()` is true.
 */
export function TabTitleBar({ children }: { children: ReactNode }) {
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
