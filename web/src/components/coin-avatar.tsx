"use client";

import { useState } from "react";
import { imageSrc } from "@/lib/image";

const HUES = [212, 266, 330, 18, 42, 152, 188];

/** A 5×5 mirrored block pattern drawn from the coin address, used when a coin has no picture (or it fails to load). */
function Pattern({ seed }: { seed: string }) {
  const h = seed.toLowerCase().replace(/^0x/, "").padEnd(40, "0");
  const hue = HUES[parseInt(h.slice(0, 2), 16) % HUES.length];
  const cells: [number, number][] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++) {
      if (parseInt(h[2 + y * 3 + x] ?? "0", 16) % 2 === 0) {
        cells.push([x, y]);
        if (x < 2) cells.push([4 - x, y]);
      }
    }
  return (
    <svg viewBox="-1.5 -1.5 8 8" className="block h-full w-full" style={{ background: `hsl(${hue} 45% 14%)` }} aria-hidden>
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} rx={0.18} fill={`hsl(${hue} 80% 66%)`} />
      ))}
    </svg>
  );
}

export function CoinAvatar({
  token,
  image,
  hash,
  size = 36,
  rounded = "rounded-xl",
  className = "",
}: {
  token: string;
  image?: string;
  hash?: string | null;
  size?: number | "fill";
  rounded?: string;
  className?: string;
}) {
  const src = imageSrc(image ?? "", hash);
  const [broken, setBroken] = useState(false);
  const style = size === "fill" ? undefined : { width: size, height: size };
  return (
    <span className={`inline-block shrink-0 overflow-hidden bg-panel-2 ${rounded} ${size === "fill" ? "h-full w-full" : ""} ${className}`} style={style}>
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setBroken(true)} referrerPolicy="no-referrer" />
      ) : (
        <Pattern seed={token} />
      )}
    </span>
  );
}
