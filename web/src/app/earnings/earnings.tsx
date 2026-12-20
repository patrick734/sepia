"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { BaseError } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { CoinAvatar } from "@/components/coin-avatar";
import { ConnectButton } from "@/components/connect-button";
import { launchpadAbi } from "@/lib/abi";
import { api } from "@/lib/api";
import { chain, LAUNCHPAD, txUrl } from "@/lib/config";
import { bps, eth } from "@/lib/format";

export function Earnings() {
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: chain.id });
  const { writeContractAsync } = useWriteContract();
  const [status, setStatus] = useState<{ kind: "busy" | "ok" | "err"; text: string; hash?: string } | null>(null);

  const owed = useReadContract({ address: LAUNCHPAD, abi: launchpadAbi, functionName: "owed", args: [address!], query: { enabled: !!address, refetchInterval: 10_000 } });
  const mine = useQuery({ queryKey: ["coins", "mine", address], enabled: !!address, queryFn: () => api.coins("new", { creator: address!.toLowerCase(), limit: 200 }) });

  async function claim() {
    if (!address || !client) return;
    try {
      setStatus({ kind: "busy", text: "Confirm in your wallet…" });
      const hash = await writeContractAsync({ address: LAUNCHPAD, abi: launchpadAbi, functionName: "claim", args: [address] });
      setStatus({ kind: "busy", text: "Waiting for Ink…", hash });
      const r = await client.waitForTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error("Transaction reverted");
      setStatus({ kind: "ok", text: "Sent to your wallet.", hash });
      owed.refetch();
    } catch (e) {
      setStatus({ kind: "err", text: e instanceof BaseError ? e.shortMessage : (e as Error).message });
    }
  }

  if (!address)
    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        <p className="text-muted">Connect the wallet you launched with to see and claim your tax earnings.</p>
        <ConnectButton />
      </div>
    );

  const amount = owed.data ?? 0n;
  return (
    <div className="mx-auto max-w-3xl space-y-2 p-2">
      <section className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="label">Ready to claim</div>
          <div className="num text-[24px]">{eth(Number(amount) / 1e18, 5)} ETH</div>
        </div>
        {chainId !== chain.id ? (
          <ConnectButton />
        ) : (
          <button className="btn btn-brand h-10 px-5" disabled={amount === 0n || status?.kind === "busy"} onClick={claim}>
            {status?.kind === "busy" ? "Working…" : "Claim"}
          </button>
        )}
        {status && (
          <p className={`w-full text-[12px] ${status.kind === "err" ? "text-down" : status.kind === "ok" ? "text-up" : "text-muted"}`}>
            {status.text}{" "}
            {status.hash && (
              <a href={txUrl(status.hash)} target="_blank" rel="noreferrer" className="underline">
                view
              </a>
            )}
          </p>
        )}
      </section>
      <section className="panel">
        <div className="panel-head">Your coins</div>
        <ul>
          {mine.data?.map((c) => (
            <li key={c.token}>
              <Link href={`/coin/${c.token}`} className="flex items-center gap-3 border-b border-line/60 px-3 py-2 hover:bg-panel-2">
                <CoinAvatar token={c.token} image={c.image} size={32} />
                <span className="flex-1">
                  <span className="font-semibold">{c.symbol}</span> <span className="text-muted">{c.name}</span>
                </span>
                <span className="num text-[12px] text-muted">
                  tax {bps(c.buyTaxBps)}/{bps(c.sellTaxBps)} · vol {eth(c.volumeTotal, 3)} Ξ
                </span>
              </Link>
            </li>
          ))}
          {mine.data?.length === 0 && (
            <li className="p-3 text-muted">
              You haven’t launched a coin from this wallet.{" "}
              <Link href="/create" className="text-brand hover:underline">
                Launch one
              </Link>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
