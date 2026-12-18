import { useEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";

import {
  OVERLAY,
  PHONE,
  TAB_SWIPE,
  anyOpenOverlay,
  lockDirection,
  swipeOffset,
  swipeTarget,
  type Lock,
} from "@/lib/swipe";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* A drag is not a tab swipe on fields, the dock, an open page or dialog over the tab, or
   inside anything that scrolls sideways. */
const SKIP = "input, select, textarea, [contenteditable], nav[aria-label=Tabs]";

function scrollsSideways(el: Element | null): boolean {
  for (; el && el !== document.body; el = el.parentElement) {
    const ox = getComputedStyle(el).overflowX;
    if ((ox === "auto" || ox === "scroll") && el.scrollWidth > el.clientWidth) return true;
  }
  return false;
}

function allowed(e: TouchEvent, busy: boolean): boolean {
  const t = e.touches[0];
  if (busy || e.touches.length !== 1 || !matchMedia(PHONE).matches) return false;
  if (t.clientX < TAB_SWIPE.edge || t.clientX > innerWidth - TAB_SWIPE.edge) return false;
  const el = e.target instanceof Element ? e.target : null;
  if (!el || el.closest(SKIP) || anyOpenOverlay(document.querySelectorAll(OVERLAY))) return false;
  return !scrollsSideways(el);
}

type Drag = {
  el: Element;
  x: number;
  y: number;
  dx: number;
  lock: Lock;
  v: number;
  lastX: number;
  lastAt: number;
};

/**
 * Phone only: a sideways drag on the page moves it with the finger, and letting go a third of
 * the way across (or with a flick) switches to the neighbouring tab, which slides in from that
 * side at the scroll position it was left at. Ignored 20 px from the screen edges (iOS back
 * gesture). With Reduced Motion the page stays put and a swipe only switches the tab.
 */
export function useTabSwipe(
  page: RefObject<HTMLElement | null>,
  tab: number,
  tabs: number,
  enabled: boolean,
  onSwitch: (index: number) => void,
): void {
  const latest = useRef({ tab, tabs, enabled, onSwitch });
  useEffect(() => {
    latest.current = { tab, tabs, enabled, onSwitch };
  });

  useEffect(() => {
    let drag: Drag | null = null;
    let busy = false;
    const move = (x: number, ms: number) => {
      const el = page.current;
      if (!el) return;
      el.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.2, 0.8, 0.2, 1)` : "none";
      el.style.transform = x ? `translateX(${x}px)` : "";
    };

    const land = (d: Drag, to: number) => {
      const { tab: from } = latest.current;
      const w = page.current?.clientWidth || innerWidth;
      if (reducedMotion()) {
        if (to !== from) latest.current.onSwitch(to);
        return;
      }
      busy = true;
      const dir = to > from ? 1 : to < from ? -1 : 0;
      move(-dir * w, TAB_SWIPE.ms);
      setTimeout(
        () => {
          if (!dir) {
            move(0, 0);
            busy = false;
            return;
          }
          // The switch restores the new tab's own scroll position while the page is off screen.
          flushSync(() => latest.current.onSwitch(to));
          move(dir * w, 0);
          void page.current?.offsetWidth; // lay out the new start before sliding in
          move(0, TAB_SWIPE.ms);
          setTimeout(() => {
            move(0, 0);
            busy = false;
          }, TAB_SWIPE.ms);
        },
        d.dx ? TAB_SWIPE.ms : 0,
      );
    };

    const onMove = (e: TouchEvent) => {
      const d = drag;
      if (!d || d.lock === "other" || d.lock === "down") return;
      const t = e.touches[0];
      const dx = t.clientX - d.x;
      if (!d.lock) {
        d.lock = lockDirection(dx, t.clientY - d.y);
        if (d.lock !== "sideways") return;
      }
      e.preventDefault();
      const now = Date.now();
      d.v = (t.clientX - d.lastX) / Math.max(1, now - d.lastAt);
      d.lastX = t.clientX;
      d.lastAt = now;
      d.dx = dx;
      if (!reducedMotion()) {
        const { tab: at, tabs: n } = latest.current;
        move(swipeOffset(at, n, dx), 0);
      }
    };

    const unbind = (d: Drag) => {
      d.el.removeEventListener("touchmove", onMove as EventListener);
      d.el.removeEventListener("touchend", onDone);
      d.el.removeEventListener("touchcancel", onCancel);
    };

    const end = (cancelled: boolean) => {
      const d = drag;
      drag = null;
      if (!d) return;
      unbind(d);
      if (d.lock !== "sideways") return;
      const { tab: at, tabs: n } = latest.current;
      const w = page.current?.clientWidth || innerWidth;
      land(d, cancelled ? at : swipeTarget(at, n, d.dx, d.v, w));
    };
    const onDone = () => end(false);
    const onCancel = () => end(true);

    /* Move and end go on the touched element itself: iOS keeps sending a touch's later events
       to its first element, even once React has redrawn around it. */
    const onStart = (e: TouchEvent) => {
      if (drag) end(true);
      if (!latest.current.enabled || !allowed(e, busy)) return;
      const t = e.touches[0];
      const el = e.target as Element;
      drag = {
        el,
        x: t.clientX,
        y: t.clientY,
        dx: 0,
        lock: "",
        v: 0,
        lastX: t.clientX,
        lastAt: Date.now(),
      };
      el.addEventListener("touchmove", onMove as EventListener, { passive: false });
      el.addEventListener("touchend", onDone, { passive: true });
      el.addEventListener("touchcancel", onCancel, { passive: true });
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    return () => document.removeEventListener("touchstart", onStart);
  }, [page]);
}
