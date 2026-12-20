import { splitName } from "@/lib/brand-mark";
import { SITE_NAME } from "@/lib/config";

/** Shared pieces for the generated share image (rendered by next/og, so inline styles only). */
export const BRAND_BLUE = "#4d8bff";
export const BG = "#0a0a0b";

export function NameArt({ fontSize }: { fontSize: number }) {
  const [a, b] = splitName(SITE_NAME);
  return (
    <div style={{ display: "flex", fontSize, fontWeight: 700, letterSpacing: "-0.03em", color: "#f4f4f5" }}>
      <span>{a}</span>
      {b ? <span style={{ color: BRAND_BLUE }}>{b}</span> : null}
    </div>
  );
}
