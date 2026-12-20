"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { BaseError } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { CoinAvatar } from "@/components/coin-avatar";
import { Footer } from "@/components/footer";
import { ConnectButton } from "@/components/connect-button";
import { launchpadAbi } from "@/lib/abi";
import { api } from "@/lib/api";
import { chain, LAUNCHPAD, txUrl } from "@/lib/config";
import { creatorFee, eth, money } from "@/lib/format";
import { useEthUsd } from "@/lib/use-usd";

export function Earnings() {
  const { address, chainId } = useAccount();
  const usd = useEthUsd();
  const client = usePublicClient({ chainId: chain.id });
  const { writeContractAsync } = useWriteContract();
  const [status, setStatus] = useState<{ kind: "busy" | "ok" | "err"; text: string; hash?: string } | null>(null);

  const owed = useReadContract({ address: LAUNCHPAD, abi: launchpadAbi, functionName: "owed", args: [address!], query: { enabled: !!address, refetchInterval: 10_000 } });
  const treasury = useReadContract({ address: LAUNCHPAD, abi: launchpadAbi, functionName: "treasury" });
  const isTreasury = !!address && !!treasury.data && treasury.data.toLowerCase() === address.toLowerCase();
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
      <div className="space-y-6">
        <h1 className="text-[28px] leading-none font-bold sm:text-[32px]">Earnings</h1>
        <div className="card flex flex-col items-start gap-4 p-6">
          <p className="text-muted">Connect the wallet you launched with to see and claim your creator fees.</p>
          <ConnectButton compact />
        </div>
        <Footer />
      </div>
    );

  const amount = owed.data ?? 0n;
  return (
    <div className="space-y-6">
      <h1 className="text-[28px] leading-none font-bold sm:text-[32px]">Earnings</h1>
      <section className="card flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <div className="label">{isTreasury ? "Ready to claim · platform and creator fees" : "Ready to claim"}</div>
          <div className="num text-[32px] font-bold">{eth(Number(amount) / 1e18, 5)} ETH</div>
          {usd && amount > 0n && <div className="num text-muted">{money(Number(amount) / 1e18, usd)}</div>}
          {isTreasury && <div className="mt-1 text-[12px] text-muted">This wallet is the platform treasury: launch fees, platform fees and anti-sniper fees build up here.</div>}
        </div>
        {chainId !== chain.id ? (
          <ConnectButton compact />
        ) : (
          <button className="btn btn-brand h-11 px-6" disabled={amount === 0n || status?.kind === "busy"} onClick={claim}>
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
      <section className="card overflow-hidden">
        <div className="card-head">
          <h2 className="card-title">Your coins</h2>
        </div>
        <ul className="border-t border-line">
          {mine.data?.map((c) => (
            <li key={c.token}>
              <Link href={`/coin/${c.token}`} className="flex items-center gap-3 border-b border-line/70 px-5 py-3 hover:bg-panel-2">
                <CoinAvatar token={c.token} image={c.image} hash={c.imageHash} size={34} />
                <span className="flex-1">
                  <span className="font-semibold">{c.symbol}</span> <span className="text-muted">{c.name}</span>
                </span>
                <span className="num text-[12px] text-muted">
                  creator fee {creatorFee(c.buyTaxBps, c.sellTaxBps)} · volume {money(c.volumeTotal, usd)}
                </span>
              </Link>
            </li>
          ))}
          {mine.data?.length === 0 && (
            <li className="px-5 py-4 text-muted">
              You haven’t launched a coin from this wallet.{" "}
              <Link href="/create" className="text-brand hover:underline">
                Launch one
              </Link>
            </li>
          )}
        </ul>
      </section>
      <Footer />
    </div>
  );
}
