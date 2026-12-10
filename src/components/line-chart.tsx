import { useEffect, useRef, useState } from "react";

import { Panel } from "@/components/record-page";
import { niceTicks, type ChartPoint } from "@/lib/analytics";

/* The Prism chart's margins in a box as wide as the card, so text keeps its size on a phone;
   room for the y labels on the left. */
const BOX = { H: 196, L: 52, R: 16, T: 18, B: 30 };
type Box = typeof BOX & { W: number };

export type Series = "blue" | "orange" | "purple";

const STROKE: Record<Series, string> = {
  blue: "stroke-blue-600 dark:stroke-blue-400",
  orange: "stroke-orange-600 dark:stroke-orange-400",
  purple: "stroke-purple-600 dark:stroke-purple-400",
};
const FILL: Record<Series, string> = {
  blue: "fill-blue-600 dark:fill-blue-400",
  orange: "fill-orange-600 dark:fill-orange-400",
  purple: "fill-purple-600 dark:fill-purple-400",
};

const scaleY = (CH: Box, top: number) => (v: number) =>
  CH.H - CH.B - (v * (CH.H - CH.T - CH.B)) / top;

function scaleX(CH: Box, n: number) {
  const span = CH.W - CH.L - CH.R - 24;
  return (i: number) => CH.L + 12 + (n === 1 ? span / 2 : (i * span) / (n - 1));
}

/* Each point's tap target: the column halfway to its neighbours. */
function hitBounds(CH: Box, i: number, n: number, X: (i: number) => number) {
  if (n === 1) return { x: CH.L, w: CH.W - CH.L - CH.R };
  const half = (X(1) - X(0)) / 2;
  const x1 = Math.max(CH.L, X(i) - half);
  const x2 = Math.min(CH.W - CH.R, X(i) + half);
  return { x: x1, w: Math.max(8, x2 - x1) };
}

/* Every how many points an x label fits: about `cap` across a wide card, fewer on a narrow one
   (a date label needs about 44 px). */
function labelEvery(n: number, cap: number, width: number) {
  const limit = Math.max(2, Math.min(cap, Math.floor(width / 44)));
  return Math.max(1, Math.ceil(n / limit));
}

/* The card's inner width, followed as it changes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(Math.max(200, el.clientWidth)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * A titled single-series line chart. Tapping or hovering a point writes its value into the
 * readout line under the title, which starts on the latest point: hover-only tooltips never
 * show on a phone, so a value is never only in the picture.
 */
export function LineChart({
  title,
  desc,
  points,
  fmt = String,
  byTime = false,
  series = "blue",
  empty,
  maxLabels = 12,
}: {
  title: string;
  desc: string;
  points: readonly ChartPoint[];
  fmt?: (v: number) => string;
  byTime?: boolean;
  series?: Series;
  empty: string;
  maxLabels?: number;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [box, width] = useWidth();
  const CH: Box = { ...BOX, W: width };
  const n = points.length;
  const on = picked !== null && picked < n ? picked : n - 1;

  let chart = <p className="text-sm text-neutral-500">{empty}</p>;
  if (n) {
    const ticks = niceTicks(Math.max(...points.map((p) => p.y)), byTime);
    const Y = scaleY(CH, ticks[ticks.length - 1]);
    const X = scaleX(CH, n);
    const step = labelEvery(n, maxLabels, width);
    chart = (
      <svg
        viewBox={`0 0 ${CH.W} ${CH.H}`}
        width="100%"
        role="img"
        aria-label={`${title}: ${n} points, latest ${fmt(points[n - 1].y)}`}
        className="block touch-pan-y select-none"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={CH.L}
              x2={CH.W - CH.R}
              y1={Y(t)}
              y2={Y(t)}
              className={
                t ? "stroke-black/10 dark:stroke-white/10" : "stroke-black/30 dark:stroke-white/30"
              }
            />
            <text
              x={CH.L - 6}
              y={Y(t) + 3}
              fontSize={11}
              textAnchor="end"
              className="fill-neutral-500"
            >
              {fmt(t)}
            </text>
          </g>
        ))}
        {n > 1 && (
          <polyline
            points={points.map((p, i) => `${X(i)},${Y(p.y)}`).join(" ")}
            fill="none"
            strokeWidth={2}
            strokeLinejoin="round"
            className={STROKE[series]}
          />
        )}
        {points.map((p, i) => {
          const hit = hitBounds(CH, i, n, X);
          return (
            // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the readout line above repeats every value as text
            <g key={p.tip} onPointerEnter={() => setPicked(i)} onClick={() => setPicked(i)}>
              <rect
                x={hit.x}
                y={CH.T}
                width={hit.w}
                height={CH.H - CH.T - CH.B}
                fill="transparent"
              />
              {i === on && (
                <line
                  x1={X(i)}
                  x2={X(i)}
                  y1={CH.T}
                  y2={CH.H - CH.B}
                  className="stroke-black/25 dark:stroke-white/25"
                  strokeDasharray="3 3"
                />
              )}
              <circle
                cx={X(i)}
                cy={Y(p.y)}
                r={i === on ? 5 : 4}
                className={`${FILL[series]} stroke-white dark:stroke-neutral-900`}
                strokeWidth={2}
              />
              {(n - 1 - i) % step === 0 && (
                <text
                  x={X(i)}
                  y={CH.H - CH.B + 18}
                  fontSize={10}
                  textAnchor="middle"
                  className="fill-neutral-500"
                >
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    );
  }

  return (
    <Panel>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-0.5 text-xs text-neutral-500">{desc}</p>
      {n > 0 && (
        <p aria-live="polite" className="mt-2 min-h-5 text-sm tabular-nums">
          {points[on].tip}
        </p>
      )}
      <div ref={box} className="mt-2">
        {chart}
      </div>
    </Panel>
  );
}
