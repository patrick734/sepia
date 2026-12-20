"use client";

import Link from "next/link";
import type { Coin } from "@/lib/api";
import { ago, creatorFee, money, short } from "@/lib/format";
import { CoinAvatar } from "./coin-avatar";
import { Change } from "./change";
import { Sparkline } from "./sparkline";

export function CoinCard({ c, usd, now }: { c: Coin; usd: number | null; now: number }) {
  const snipeLeft = c.snipeWindow - (now - c.launchedAt);
  return (
    <Link
      href={`/coin/${c.token}`}
      className={`card group block p-4 transition hover:-translate-y-0.5 hover:border-line-2 ${now - c.launchedAt < 10 ? "pop-in" : ""}`}
    >
      <div className="flex items-start gap-3">
        <CoinAvatar token={c.token} image={c.image} hash={c.imageHash} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="truncate text-[14px] font-semibold">{c.name}</span>
            <span className="shrink-0 text-[12px] text-muted">{c.symbol}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
            <span className="num truncate" title={c.creator}>
              {short(c.creator)}
            </span>
            <span className="text-faint">·</span>
            <span className="shrink-0">ETH</span>
            <span className="text-faint">·</span>
            <span className="num shrink-0">{ago(c.launchedAt, now)}</span>
          </div>
        </div>
      </div>
      <Sparkline points={c.spark ?? [c.launchMcapEth, c.mcapEth]} height={72} className="mt-3" />
      <div className="mt-3 flex items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] text-muted">
            Market cap <Change value={c.change24h} />
          </div>
          <div className="num mt-0.5 text-[16px] font-semibold">{money(c.mcapEth, usd)}</div>
        </div>
        {snipeLeft > 0 ? (
          <span className="chip border-warn/40 text-warn" title="Extra fee on buys right after launch, falling to zero">
            anti-sniper {Math.ceil(snipeLeft)}s
          </span>
        ) : (
          <span className="chip" title="Share of each trade paid to the creator, in ETH">
            creator fee {creatorFee(c.buyTaxBps, c.sellTaxBps)}
          </span>
        )}
      </div>
    </Link>
  );
}
