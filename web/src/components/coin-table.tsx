"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, type Sort } from "@/lib/api";
import { ago, bps, eth, pct } from "@/lib/format";
import { useNow } from "@/lib/use-feed";
import { CoinAvatar } from "./coin-avatar";

const SORTS: { key: Sort; label: string }[] = [
  { key: "volume", label: "Trending" },
  { key: "new", label: "New" },
  { key: "mcap", label: "Top" },
  { key: "active", label: "Active" },
];

export function CoinTable({ q = "" }: { q?: string }) {
  const [sort, setSort] = useState<Sort>("volume");
  const now = useNow(5000);
  const { data, error, isLoading } = useQuery({
    queryKey: ["coins", sort, q],
    queryFn: () => api.coins(sort, { q, limit: 100 }),
    refetchInterval: 15_000,
  });

  return (
    <section className="panel flex min-h-0 flex-col">
      <div className="panel-head normal-case tracking-normal">
        <div className="flex gap-1">
          {SORTS.map((s) => (
            <button key={s.key} className={`tab ${sort === s.key ? "tab-on" : ""}`} onClick={() => setSort(s.key)}>
              {s.label}
            </button>
          ))}
        </div>
        {q && <span className="truncate text-[12px]">Results for “{q}”</span>}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[640px] text-[12px]">
          <thead className="sticky top-0 bg-panel text-[11px] text-muted">
            <tr className="border-b border-line">
              <th className="px-3 py-2 text-left font-medium">Coin</th>
              <th className="px-2 py-2 text-right font-medium">Age</th>
              <th className="px-2 py-2 text-right font-medium">Mkt cap</th>
              <th className="px-2 py-2 text-right font-medium">24h</th>
              <th className="px-2 py-2 text-right font-medium">24h vol</th>
              <th className="px-2 py-2 text-right font-medium">Txns</th>
              <th className="px-3 py-2 text-right font-medium">Tax b/s</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((c) => (
              <tr key={c.token} className="border-b border-line/60 hover:bg-panel-2">
                <td className="px-3 py-2">
                  <Link href={`/coin/${c.token}`} className="flex items-center gap-2.5">
                    <CoinAvatar token={c.token} image={c.image} size={28} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{c.symbol}</span>
                      <span className="block max-w-[180px] truncate text-muted">{c.name}</span>
                    </span>
                  </Link>
                </td>
                <td className="num px-2 text-right text-muted">{ago(c.launchedAt, now)}</td>
                <td className="num px-2 text-right">{eth(c.mcapEth, 2)} Ξ</td>
                <td className={`num px-2 text-right ${c.change24h > 0 ? "text-up" : c.change24h < 0 ? "text-down" : "text-muted"}`}>{pct(c.change24h)}</td>
                <td className="num px-2 text-right">{eth(c.volume24h, 3)} Ξ</td>
                <td className="num px-2 text-right text-muted">{c.trades24h}</td>
                <td className="num px-3 text-right text-muted">
                  {bps(c.buyTaxBps)}/{bps(c.sellTaxBps)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {isLoading && <p className="p-4 text-muted">Loading coins…</p>}
        {error && <p className="p-4 text-down">Can’t reach the indexer: {(error as Error).message}</p>}
        {data && data.length === 0 && (
          <p className="p-4 text-muted">
            {q ? "No coins match that search." : "No coins yet. "}
            {!q && (
              <Link href="/create" className="text-brand hover:underline">
                Launch the first one.
              </Link>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
