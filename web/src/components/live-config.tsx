"use client";

import { useReadContract } from "wagmi";
import { launchpadAbi } from "@/lib/abi";
import { LAUNCHPAD, SUPPLY } from "@/lib/config";
import { bps, eth, money } from "@/lib/format";
import { useEthUsd } from "@/lib/use-usd";

/** The launchpad's current launch settings, read from the contract and formatted for reading. */
export function useLaunchFigures() {
  const usd = useEthUsd();
  const { data } = useReadContract({ address: LAUNCHPAD, abi: launchpadAbi, functionName: "config" });
  if (!data) return null;
  const [startTick, platformBps, snipeBps, snipeWindow, launchFee, maxDevBuy, paused] = data;
  const startMcap = SUPPLY / Math.pow(1.0001, startTick);
  return {
    platformFee: bps(platformBps),
    snipeFee: bps(snipeBps),
    snipeWindow: `${snipeWindow} seconds`,
    launchFee: `${eth(Number(launchFee) / 1e18)} ETH`,
    maxDevBuy: `${eth(Number(maxDevBuy) / 1e18)} ETH`,
    openingMcap: `${eth(startMcap, 2)} ETH${usd ? ` (about ${money(startMcap, usd)})` : ""}`,
    paused,
  };
}

export type Figure = Exclude<keyof NonNullable<ReturnType<typeof useLaunchFigures>>, "paused">;

/** One live figure inside running text, e.g. <Fig k="launchFee" />. */
export function Fig({ k }: { k: Figure }) {
  const f = useLaunchFigures();
  return <strong className="num">{f ? f[k] : "…"}</strong>;
}
