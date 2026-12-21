"use client";

import Link from "next/link";
import { useState } from "react";
import { BaseError, zeroAddress } from "viem";
import { useAccount, usePublicClient, useReadContract, useReadContracts, useWriteContract } from "wagmi";
import { ConnectButton } from "@/components/connect-button";
import { Footer } from "@/components/footer";
import { buyBurnAbi, launchpadAbi, tokenAbi } from "@/lib/abi";
import { addressUrl, BUYBURN, chain, LAUNCHPAD, SITE_NAME, SUPPLY, txUrl } from "@/lib/config";
import { bps, eth, money, tokens } from "@/lib/format";
import { useEthUsd } from "@/lib/use-usd";

export function Buyback() {
  if (!BUYBURN)
    return (
      <div className="space-y-6">
        <h1 className="text-[28px] leading-none font-bold sm:text-[32px]">Buyback</h1>
        <div className="card p-6 text-muted">The buyback isn&apos;t live yet.</div>
        <Footer />
      </div>
    );
  return <Live bb={BUYBURN} />;
}

function Live({ bb }: { bb: `0x${string}` }) {
  const { address, chainId } = useAccount();
  const usd = useEthUsd();
  const client = usePublicClient({ chainId: chain.id });
  const { writeContractAsync } = useWriteContract();
  const [status, setStatus] = useState<{ kind: "busy" | "ok" | "err"; text: string; hash?: string } | null>(null);

  const c = { address: bb, abi: buyBurnAbi } as const;
  const reads = useReadContracts({
    contracts: [
      { ...c, functionName: "token" },
      { ...c, functionName: "burnShareBps" },
      { ...c, functionName: "toBurn" },
      { ...c, functionName: "totalRevenue" },
      { ...c, functionName: "totalSpent" },
      { ...c, functionName: "totalBurned" },
      { ...c, functionName: "unharvested" },
      { ...c, functionName: "nextBuy" },
      { ...c, functionName: "SQRT_PRICE_STEP" },
    ],
    query: { refetchInterval: 10_000 },
  });
  const [token, share, toBurn, revenue, spent, burned, unharvested, nextBuy, step] = (reads.data ?? []).map((r) => r.result);
  const tokenAddr = typeof token === "string" && token !== zeroAddress ? (token as `0x${string}`) : undefined;
  const big = (v: unknown) => (typeof v === "bigint" ? v : 0n);
  const treasury = useReadContract({ address: LAUNCHPAD, abi: launchpadAbi, functionName: "treasury" });
  const symbol = useReadContract({ address: tokenAddr, abi: tokenAbi, functionName: "symbol", query: { enabled: !!tokenAddr } }).data;
  const collecting = !!treasury.data && treasury.data.toLowerCase() === bb.toLowerCase();

  const n = (v: unknown) => Number(big(v)) / 1e18;
  const shareBps = typeof share === "bigint" ? Number(share) : null;
  const waiting = n(toBurn) + (n(unharvested) * (shareBps ?? 0)) / 10_000;
  const earned = n(revenue) + n(unharvested);
  const burnedTokens = n(burned);
  // A run stops once the sqrt price has moved by SQRT_PRICE_STEP / 10000, so the price itself moves by its square.
  const stepPct = typeof step === "bigint" ? ((Number(step) / 10_000) ** 2 - 1) * 100 : null;
  const next = big(nextBuy);
  const name = tokenAddr ? `$${symbol ?? "…"}` : "the platform token";
  const shareText = shareBps !== null ? bps(shareBps) : "A share";

  async function run() {
    if (!client) return;
    try {
      setStatus({ kind: "busy", text: "Confirm in your wallet…" });
      const hash = await writeContractAsync({ address: bb, abi: buyBurnAbi, functionName: "buyAndBurn" });
      setStatus({ kind: "busy", text: "Waiting for Ink…", hash });
      const r = await client.waitForTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error("Transaction reverted");
      setStatus({ kind: "ok", text: `Bought and burned ${name}.`, hash });
      reads.refetch();
    } catch (e) {
      setStatus({ kind: "err", text: e instanceof BaseError ? e.shortMessage : (e as Error).message });
    }
  }

  const note = !tokenAddr
    ? "The platform token isn't set yet. The burn share builds up here, and the first buyback spends it once the token is live."
    : next === 0n && waiting > 0
      ? `${name} is still in its anti-sniper window. Buybacks start when it ends.`
      : next === 0n
        ? "Nothing to spend yet. Fees build up with every trade."
        : null;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-[28px] leading-none font-bold sm:text-[32px]">Buyback</h1>
        <p className="max-w-2xl text-muted">
          {shareText} of everything {SITE_NAME} earns buys {name} in its own pool and sends it to the dead address, where no one can ever move it. Everything
          on this page is read live from the contract.
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Burned"
          value={tokenAddr ? `${tokens(burnedTokens)} ${symbol ?? ""}` : "–"}
          sub={tokenAddr ? `${((burnedTokens / SUPPLY) * 100).toFixed(3)}% of supply` : "No token yet"}
        />
        <Stat label="Spent on buybacks" value={`${eth(n(spent), 4)} ETH`} sub={usd ? money(n(spent), usd) : undefined} />
        <Stat label="Waiting to buy" value={`${eth(waiting, 4)} ETH`} sub={usd ? money(waiting, usd) : undefined} />
        <Stat label={`${SITE_NAME} has earned`} value={`${eth(earned, 4)} ETH`} sub={usd ? money(earned, usd) : undefined} />
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="max-w-xl space-y-1">
          <div className="label">Next buyback</div>
          <div className="num text-[24px] font-bold">{eth(n(next), 5)} ETH</div>
          <p className="text-[12px] text-muted">
            Anyone can run it. It costs a little gas and pays the caller nothing. Each run moves the price by at most
            {stepPct !== null ? ` about ${stepPct.toFixed(1)}%` : " a little"}, and whatever is left waits for the next run.
          </p>
          {note && <p className="text-[12px] text-muted">{note}</p>}
        </div>
        {!address || chainId !== chain.id ? (
          <ConnectButton compact />
        ) : (
          <button className="btn btn-brand h-11 px-6" disabled={next === 0n || status?.kind === "busy"} onClick={run}>
            {status?.kind === "busy" ? "Working…" : "Run buyback"}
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

      <section className="card space-y-3 p-6 text-[14px] leading-relaxed">
        <h2 className="text-[16px] font-semibold">How it works</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-muted">
          <li>The platform fee on every trade, launch fees and Terminal swap fees all go to the buyback contract.</li>
          <li>
            It splits them: {shareText.toLowerCase()} buys and burns {name}, and the rest goes to the {SITE_NAME} team wallet.
          </li>
          <li>Bought tokens go straight to the dead address, 0x…dEaD. No one holds a key to it.</li>
          <li>A buyback is an ordinary buy in the pool, so it pays the same fees as any other buy.</li>
        </ul>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
          <a href={addressUrl(bb)} target="_blank" rel="noreferrer" className="underline">
            Buyback contract
          </a>
          {tokenAddr && (
            <Link href={`/coin/${tokenAddr}`} className="underline">
              {name} coin page
            </Link>
          )}
          {treasury.data && !collecting && <span className="text-warn">The launchpad doesn&apos;t send its fees here yet.</span>}
        </div>
      </section>
      <Footer />
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card p-4">
      <div className="label">{label}</div>
      <div className="num mt-1 text-[20px] font-bold">{value}</div>
      {sub && <div className="num text-[12px] text-muted">{sub}</div>}
    </div>
  );
}
