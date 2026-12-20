"use client";

import { useState } from "react";
import { imageSrc } from "@/lib/image";

const INKS = ["#d6a46a", "#b9773f", "#e8c79a", "#8f5a33", "#c98d52", "#f0d9b5"];

/** A 5×5 mirrored block pattern drawn from the coin address, used when a coin has no image (or it fails to load). */
function Pattern({ seed, size }: { seed: string; size: number }) {
  const h = seed.toLowerCase().replace(/^0x/, "").padEnd(40, "0");
  const color = INKS[parseInt(h.slice(0, 2), 16) % INKS.length];
  const cells: [number, number][] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++) {
      if (parseInt(h[2 + y * 3 + x] ?? "0", 16) % 2 === 0) {
        cells.push([x, y]);
        if (x < 2) cells.push([4 - x, y]);
      }
    }
  return (
    <svg viewBox="-1 -1 7 7" width={size} height={size} className="block bg-panel-2" aria-hidden>
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={color} />
      ))}
    </svg>
  );
}

export function CoinAvatar({ token, image, size = 36, className = "" }: { token: string; image?: string; size?: number; className?: string }) {
  const src = image ? imageSrc(image) : null;
  const [broken, setBroken] = useState(false);
  return (
    <span className={`inline-block shrink-0 overflow-hidden rounded-md border border-line ${className}`} style={{ width: size, height: size }}>
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={size} height={size} className="h-full w-full object-cover" onError={() => setBroken(true)} referrerPolicy="no-referrer" />
      ) : (
        <Pattern seed={token} size={size} />
      )}
    </span>
  );
}
