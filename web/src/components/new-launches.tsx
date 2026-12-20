"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { ago, bps, eth, short } from "@/lib/format";
import { useNow } from "@/lib/use-feed";
import { CoinAvatar } from "./coin-avatar";

export function NewLaunches() {
  const now = useNow();
  const { data, error } = useQuery({ queryKey: ["coins", "new", ""], queryFn: () => api.coins("new", { limit: 40 }), refetchInterval: 20_000 });

  return (
    <section className="panel flex min-h-0 flex-col">
      <div className="panel-head">
        <span>New launches</span>
        <Link href="/create" className="normal-case tracking-normal text-brand hover:underline">
          + Launch
        </Link>
      </div>
      <ul className="min-h-0 flex-1 overflow-auto">
        {data?.map((c) => (
          <li key={c.token} className={now - c.launchedAt < 8 ? "flash-up" : ""}>
            <Link href={`/coin/${c.token}`} className="flex gap-2.5 border-b border-line/60 px-3 py-2.5 hover:bg-panel-2">
              <CoinAvatar token={c.token} image={c.image} size={40} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold">{c.symbol}</span>
                  <span className="num text-[11px] text-muted">{ago(c.launchedAt, now)}</span>
                </span>
                <span className="block truncate text-muted">{c.name}</span>
                <span className="num mt-0.5 flex justify-between gap-2 whitespace-nowrap text-[11px] text-muted">
                  <span>
                    mc <span className="text-text">{eth(c.mcapEth, 2)} Ξ</span>
                  </span>
                  <span>
                    tax {bps(c.buyTaxBps)}/{bps(c.sellTaxBps)}
                  </span>
                  <span className="truncate" title={c.creator}>
                    {short(c.creator)}
                  </span>
                </span>
              </span>
            </Link>
          </li>
        ))}
        {error && <li className="p-3 text-down">Indexer offline.</li>}
        {data?.length === 0 && <li className="p-3 text-muted">Nothing launched yet.</li>}
      </ul>
    </section>
  );
}
