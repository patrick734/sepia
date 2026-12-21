import { pct } from "@/lib/format";

export function Change({ value, className = "" }: { value: number | null; className?: string }) {
  if (value === null) return <span className={`num text-muted ${className}`}>–</span>;
  const tone = value > 0.0005 ? "up" : value < -0.0005 ? "down" : "text-muted";
  return <span className={`num ${tone} ${className}`}>{pct(value)}</span>;
}
