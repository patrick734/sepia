import { useId } from "react";

/** Area sparkline: green when the last point is at or above the first, red when below. */
export function Sparkline({ points, height = 64, className = "" }: { points: number[]; height?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const w = 200;
  const pts = points.length >= 2 ? points : [points[0] ?? 1, points[0] ?? 1];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || max * 0.02 || 1;
  const pad = 4;
  const xy = pts.map((p, i) => [(i / (pts.length - 1)) * w, pad + (1 - (p - min) / span) * (height - pad * 2)] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const up = pts[pts.length - 1]! >= pts[0]!;
  const color = up ? "var(--up)" : "var(--down)";
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className={`block w-full ${className}`} style={{ height }} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w} ${height} L0 ${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
