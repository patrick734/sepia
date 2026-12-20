"use client";

import Link from "next/link";
import type { Coin } from "@/lib/api";
import { ago, creatorFee, money } from "@/lib/format";
import { Change } from "./change";
import { CoinAvatar } from "./coin-avatar";
import { Sparkline } from "./sparkline";

export function CoinTable({ coins, usd, now }: { coins: Coin[]; usd: number | null; now: number }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[720px] text-[13px]">
        <thead className="text-[11px] text-muted">
          <tr className="border-b border-line">
            <th className="px-4 py-3 text-left font-medium">Coin</th>
            <th className="px-3 py-3 text-right font-medium">Market cap</th>
            <th className="px-3 py-3 text-right font-medium">24h</th>
            <th className="px-3 py-3 text-right font-medium">24h volume</th>
            <th className="px-3 py-3 text-right font-medium">Trades</th>
            <th className="px-3 py-3 text-right font-medium">Creator fee</th>
            <th className="px-3 py-3 text-right font-medium">Age</th>
            <th className="w-32 px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          {coins.map((c) => (
            <tr key={c.token} className="border-b border-line/70 last:border-0 hover:bg-panel-2">
              <td className="px-4 py-2.5">
                <Link href={`/coin/${c.token}`} className="flex items-center gap-3">
                  <CoinAvatar token={c.token} image={c.image} hash={c.imageHash} size={32} />
                  <span className="min-w-0">
                    <span className="block max-w-[200px] truncate font-semibold">{c.name}</span>
                    <span className="block text-[11px] text-muted">{c.symbol}</span>
                  </span>
                </Link>
              </td>
              <td className="num px-3 text-right font-medium">{money(c.mcapEth, usd)}</td>
              <td className="px-3 text-right">
                <Change value={c.change24h} />
              </td>
              <td className="num px-3 text-right">{money(c.volume24h, usd)}</td>
              <td className="num px-3 text-right text-muted">{c.trades24h}</td>
              <td className="num px-3 text-right text-muted">
                {creatorFee(c.buyTaxBps, c.sellTaxBps)}
              </td>
              <td className="num px-3 text-right text-muted">{ago(c.launchedAt, now)}</td>
              <td className="px-4">
                <Sparkline points={c.spark ?? [c.launchMcapEth, c.mcapEth]} height={28} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
