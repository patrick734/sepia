"use client";

import { useId } from "react";
import { GlassMark, splitName } from "@/lib/brand-mark";
import { SITE_NAME } from "@/lib/config";

export function Logo({ size = 22 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return <GlassMark id={`mark${id}`} size={size} />;
}

export function Wordmark({ className = "" }: { className?: string }) {
  const [a, b] = splitName(SITE_NAME);
  return (
    <span className={`font-bold tracking-tight ${className}`}>
      {a}
      {b && <span className="text-brand">{b}</span>}
    </span>
  );
}
