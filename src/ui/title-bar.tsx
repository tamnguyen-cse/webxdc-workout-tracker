import type { ReactNode } from "react";

/**
 * The row of Snaptic's minimal bar, for the app's own title and actions. The messenger floats
 * Close (or Back) on the left and its ⋯ menu on the right of that row, so 64 px stay clear at
 * each end: room for a crumb and two buttons, never a third control such as a timer. Behind
 * the row, and 16 px below it, the page's own colour is solid, so the app still shows no band
 * or edge, and the page fades out softly below that. Solid, because glass in the row pictures
 * what lies behind and around it: page text scrolling up under a see-through fade, or just
 * below the row where a button's glass still reaches, was bent into the buttons' rims. Page
 * content under the bar starts at `env(safe-area-inset-top) + 20px`. Use it only while
 * `useGlassBar()` is true.
 */
export function TitleBar({ children }: { children: ReactNode }) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[calc(env(safe-area-inset-top)+36px)]">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+16px)] bg-neutral-100 dark:bg-neutral-950"
      />
      <div
        aria-hidden
        className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+16px)] h-5 bg-gradient-to-b from-neutral-100 to-transparent backdrop-blur-md [mask-image:linear-gradient(to_bottom,black,transparent)] dark:from-neutral-950"
      />
      <div className="pointer-events-auto absolute inset-x-0 top-[calc(env(safe-area-inset-top)-44px)] flex h-11 items-center gap-2 px-16">
        {children}
      </div>
    </header>
  );
}
