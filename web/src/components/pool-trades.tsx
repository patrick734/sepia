"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { addressUrl, txUrl } from "@/lib/config";
import { ago, compactNum, short, usd, usdPrice } from "@/lib/format";
import { useNow } from "@/lib/use-feed";

/** Recent trades in a market pool (last 24 hours, up to 300), from market data. */
export function PoolTrades({ id, symbol }: { id: string; symbol: string }) {
  const now = useNow();
  const { data, error, isLoading } = useQuery({ queryKey: ["pool-trades", id], queryFn: () => api.poolTrades(id), refetchInterval: 15_000, retry: 2 });

  return (
    <section className="card flex h-full min-h-0 flex-col overflow-hidden">
      <div className="card-head">
        <h2 className="card-title">Trades</h2>
        <span className="text-[11px] text-muted">last 24h</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-[12px] [&_td]:whitespace-nowrap">
          <thead className="sticky top-0 bg-panel text-[11px] text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-2 text-left font-medium">Age</th>
              <th className="px-2 py-2 text-left font-medium">Side</th>
              <th className="px-2 py-2 text-right font-medium">Value</th>
              <th className="px-2 py-2 text-right font-medium">{symbol}</th>
              <th className="px-2 py-2 text-right font-medium">Price</th>
              <th className="px-4 py-2 text-right font-medium">Trader</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((t, i) => (
              <tr key={`${t.tx}-${i}`} className={`border-b border-line/60 ${t.odd ? "opacity-50" : ""} ${now - t.ts < 20 ? (t.side === "buy" ? "flash-up" : "flash-down") : ""}`}>
                <td className="num px-4 py-2 text-muted">
                  <a href={txUrl(t.tx)} target="_blank" rel="noreferrer" className="hover:text-text">
                    {ago(t.ts, now)}
                  </a>
                </td>
                <td className={`px-2 font-medium ${t.side === "buy" ? "text-up" : "text-down"}`}>{t.side === "buy" ? "Buy" : "Sell"}</td>
                <td className={`num px-2 text-right ${t.side === "buy" ? "text-up" : "text-down"}`}>{usd(t.usd)}</td>
                <td className="num px-2 text-right text-muted">{t.amount === null ? "–" : compactNum(t.amount)}</td>
                <td className="num px-2 text-right">{usdPrice(t.priceUsd)}</td>
                <td className="num px-4 text-right text-muted">
                  <a href={addressUrl(t.trader)} target="_blank" rel="noreferrer" className="hover:text-text">
                    {short(t.trader)}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {isLoading && <p className="animate-pulse p-4 text-muted">Loading trades…</p>}
        {error && !data && <p className="p-4 text-muted">Trades unavailable right now: {(error as Error).message}</p>}
        {data?.length === 0 && <p className="p-4 text-muted">No trades in the last 24 hours.</p>}
      </div>
    </section>
  );
}
