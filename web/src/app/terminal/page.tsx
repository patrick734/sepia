import type { Metadata } from "next";
import { Suspense } from "react";
import { chain } from "@/lib/config";
import { TerminalView } from "./terminal-view";

export const metadata: Metadata = {
  title: "Terminal",
  description: `Every coin trading on ${chain.name}: prices, volume and charts, with swaps.`,
};

export default function TerminalPage() {
  return (
    <Suspense>
      <TerminalView />
    </Suspense>
  );
}
