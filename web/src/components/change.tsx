import { pct } from "@/lib/format";

export function Change({ value, className = "" }: { value: number; className?: string }) {
  const tone = value > 0.0005 ? "up" : value < -0.0005 ? "down" : "text-muted";
  return <span className={`num ${tone} ${className}`}>{pct(value)}</span>;
}
