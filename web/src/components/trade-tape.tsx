"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api, type Trade } from "@/lib/api";
import { ago, eth, fromWei, short, tokens, txUrl } from "@/lib/format-links";
import { useNow } from "@/lib/use-feed";

/** Live trades: across all coins, or one coin when `token` is given. */
export function TradeTape({ token, title = "Live trades" }: { token?: `0x${string}`; title?: string }) {
  const now = useNow();
  const { data, error } = useQuery<Trade[]>({
    queryKey: token ? ["coin-trades", token] : ["trades"],
    queryFn: () => (token ? api.coinTrades(token, 120) : api.trades(80)),
    refetchInterval: 30_000,
  });

  return (
    <section className="panel flex min-h-0 flex-col">
      <div className="panel-head">
        <span>{title}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-[12px]">
          <thead className="sticky top-0 bg-panel text-[11px] text-muted">
            <tr className="border-b border-line">
              <th className="px-3 py-1.5 text-left font-medium">Age</th>
              {!token && <th className="px-2 py-1.5 text-left font-medium">Coin</th>}
              <th className="px-2 py-1.5 text-right font-medium">ETH</th>
              {token && <th className="px-2 py-1.5 text-right font-medium">Coins</th>}
              <th className="px-2 py-1.5 text-right font-medium">Mkt cap</th>
              <th className="px-3 py-1.5 text-right font-medium">Trader</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((t) => (
              <tr key={t.id} className={`border-b border-line/50 ${now - t.ts < 4 ? (t.side === "buy" ? "flash-up" : "flash-down") : ""}`}>
                <td className="num px-3 py-1.5 text-muted">
                  <a href={txUrl(t.tx)} target="_blank" rel="noreferrer" className="hover:text-text">
                    {ago(t.ts, now)}
                  </a>
                </td>
                {!token && (
                  <td className="px-2">
                    <Link href={`/coin/${t.token}`} className="font-medium hover:text-brand">
                      {t.symbol}
                    </Link>
                  </td>
                )}
                <td className={`num px-2 text-right ${t.side === "buy" ? "text-up" : "text-down"}`}>
                  {t.side === "buy" ? "+" : "−"}
                  {eth(t.eth, 4)}
                </td>
                {token && <td className="num px-2 text-right text-muted">{tokens(fromWei(t.tokens))}</td>}
                <td className="num px-2 text-right">{eth(t.mcapEth, 2)}</td>
                <td className="num px-3 text-right text-muted">{short(t.trader)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {error && <p className="p-3 text-down">Indexer offline.</p>}
        {data?.length === 0 && <p className="p-3 text-muted">No trades yet.</p>}
      </div>
    </section>
  );
}
