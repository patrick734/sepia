"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Change } from "@/components/change";
import { CoinAvatar } from "@/components/coin-avatar";
import { CoinTable } from "@/components/coin-table";
import { Footer } from "@/components/footer";
import { SearchIcon } from "@/components/icons";
import { api, type Pool, type PoolList } from "@/lib/api";
import { chain, SITE_NAME } from "@/lib/config";
import { ago, compactNum, usd, usdPrice } from "@/lib/format";
import { useNow } from "@/lib/use-feed";
import { useEthUsd } from "@/lib/use-usd";

type Tab = PoolList | "launchpad";
const TABS: { id: Tab; label: string }[] = [
  { id: "trending", label: "Trending" },
  { id: "new", label: "New pairs" },
  { id: "top", label: "Top volume" },
  { id: "launchpad", label: SITE_NAME },
];
const PAGE_SIZE = 20;
const MAX_PAGES = 10;

export const poolHref = (p: Pool) => (p.launchpad ? `/coin/${p.coin.address}` : `/terminal/${p.address}`);

export function TerminalView() {
  const [tab, setTab] = useState<Tab>("trending");
  const usd = useEthUsd();
  const asked = useSearchParams().get("q") ?? "";
  const [input, setInput] = useState(asked);
  const [q, setQ] = useState(asked.trim());
  const now = useNow();
  // A search started from the sidebar while already on this page
  useEffect(() => {
    setInput(asked);
    setQ(asked.trim());
  }, [asked]);
  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 350);
    return () => clearTimeout(t);
  }, [input]);

  const info = useQuery({
    queryKey: ["terminal"],
    queryFn: api.terminal,
    staleTime: 300_000,
  });
  const lists = useInfiniteQuery({
    queryKey: ["pools", tab],
    queryFn: ({ pageParam }) => api.pools(tab as PoolList, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.length >= PAGE_SIZE && all.length < MAX_PAGES ? all.length + 1 : undefined),
    refetchInterval: 30_000,
    enabled: q.length < 2 && tab !== "launchpad",
  });
  // Coins launched here, from this site's own indexer: they can be missing from market data for a while.
  const ours = useQuery({
    queryKey: ["terminal-ours", q.length >= 2 ? q : ""],
    queryFn: () => (q.length >= 2 ? api.coins("mcap", { q, limit: 10 }) : api.coins("trending", { limit: 100 })),
    enabled: q.length >= 2 || tab === "launchpad",
    refetchInterval: 30_000,
  });
  const search = useQuery({
    queryKey: ["pool-search", q],
    queryFn: () => api.searchPools(q),
    enabled: q.length >= 2,
    staleTime: 30_000,
  });

  const searching = q.length >= 2;
  const pools = dedupe(searching ? (search.data ?? []) : (lists.data?.pages.flat() ?? []));
  const loading = searching ? search.isLoading : lists.isLoading;
  const error = (searching ? search.error : lists.error) as Error | null;

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight">Terminal</h1>
          <p className="mt-1 max-w-xl text-[13px] text-muted">
            Every coin trading on {chain.name}, from every DEX.{" "}
            {info.data?.trading ? `Buy and sell any of them with ETH, routed to the best price.` : "Prices update live."}
          </p>
        </div>
        <label className="relative w-full sm:w-[300px]">
          <SearchIcon size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input className="field h-10 pl-9" placeholder="Search name, symbol or address" value={input} onChange={(e) => setInput(e.target.value)} />
        </label>
      </section>

      {!searching && (
        <div className="seg w-fit">
          {TABS.map((t) => (
            <button key={t.id} className={`seg-btn px-3 ${tab === t.id ? "seg-on" : ""}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {(searching || tab === "launchpad") && !!ours.data?.length && (
        <section className="space-y-2">
          {searching && <h2 className="card-title">Launched on {SITE_NAME}</h2>}
          <CoinTable coins={ours.data} usd={usd} now={now} />
        </section>
      )}
      {!searching && tab === "launchpad" ? (
        ours.isLoading ? (
          <div className="card flex h-40 items-center justify-center text-muted">
            <span className="animate-pulse">Loading coins…</span>
          </div>
        ) : !ours.data?.length ? (
          <div className="card p-8 text-center text-muted">No coins launched on {SITE_NAME} yet.</div>
        ) : null
      ) : info.data && !info.data.market ? (
        <div className="card p-8 text-center text-muted">The terminal is switched off on this site.</div>
      ) : error && !pools.length ? (
        searching && ours.data?.length ? null : <div className="card p-8 text-center text-muted">{error.message}</div>
      ) : loading ? (
        <div className="card flex h-40 items-center justify-center text-muted">
          <span className="animate-pulse">Loading pairs…</span>
        </div>
      ) : !pools.length ? (
        searching && ours.data?.length ? null : (
          <div className="card p-8 text-center text-muted">{searching ? `Nothing on ${chain.name} matches “${q}”.` : "No pairs yet."}</div>
        )
      ) : (
        <PoolTable pools={pools} now={now} />
      )}

      {!searching && tab !== "launchpad" && lists.hasNextPage && (
        <div className="flex justify-center">
          <button className="btn btn-soft h-10 px-5" disabled={lists.isFetchingNextPage} onClick={() => lists.fetchNextPage()}>
            {lists.isFetchingNextPage ? "Loading…" : "Show more"}
          </button>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-muted">
        Pairs are listed automatically from {chain.name}. Coins marked {SITE_NAME} were launched here; the rest were made elsewhere and {SITE_NAME} has no part
        in them. Market data by{" "}
        <a href="https://www.geckoterminal.com" target="_blank" rel="noreferrer" className="underline hover:text-text">
          GeckoTerminal
        </a>
        .
      </p>
      <Footer />
    </div>
  );
}

/** The same pool can show up on two pages while the list moves. */
function dedupe(pools: Pool[]) {
  const seen = new Set<string>();
  return pools.filter((p) => (seen.has(p.address) ? false : (seen.add(p.address), true)));
}

function PoolTable({ pools, now }: { pools: Pool[]; now: number }) {
  return (
    <>
      <PoolList pools={pools} />
      <div className="card hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[980px] text-[13px] [&_td]:whitespace-nowrap">
          <thead className="text-[11px] text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-3 text-left font-medium">Pair</th>
              <th className="px-3 py-3 text-right font-medium">Price</th>
              <th className="px-3 py-3 text-right font-medium">Age</th>
              <th className="px-3 py-3 text-right font-medium">Txns 24h</th>
              <th className="px-3 py-3 text-right font-medium">Volume 24h</th>
              <th className="px-3 py-3 text-right font-medium">5m</th>
              <th className="px-3 py-3 text-right font-medium">1h</th>
              <th className="px-3 py-3 text-right font-medium">6h</th>
              <th className="px-3 py-3 text-right font-medium">24h</th>
              <th className="px-3 py-3 text-right font-medium">Liquidity</th>
              <th className="px-4 py-3 text-right font-medium">Mcap / FDV</th>
            </tr>
          </thead>
          <tbody>
            {pools.map((p) => (
              <tr key={p.address} className="border-b border-line/70 last:border-0 hover:bg-panel-2">
                <td className="px-4 py-2.5">
                  <Link href={poolHref(p)} className="flex items-center gap-3">
                    <CoinAvatar token={p.coin.address} image={p.picture.image ?? ""} hash={p.picture.hash} size={32} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5">
                        <span className="max-w-[170px] truncate font-semibold">{p.coin.symbol || p.coin.name}</span>
                        <span className="text-[11px] text-muted">/ {p.against.symbol}</span>
                        {p.launchpad && <span className="chip border-brand/40 py-0 text-[10px] text-brand">{SITE_NAME}</span>}
                      </span>
                      <span className="block max-w-[240px] truncate text-[11px] text-muted">
                        {p.coin.name} · {p.dex}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="num px-3 text-right font-medium">{usdPrice(p.priceUsd)}</td>
                <td className="num px-3 text-right text-muted">{p.createdAt ? ago(p.createdAt, now) : "–"}</td>
                <td className="num px-3 text-right">
                  <span className="text-up">{compactNum(p.txns24h.buys)}</span>
                  <span className="text-muted"> / </span>
                  <span className="text-down">{compactNum(p.txns24h.sells)}</span>
                </td>
                <td className="num px-3 text-right">{usd(p.volume.h24)}</td>
                {(["m5", "h1", "h6", "h24"] as const).map((k) => (
                  <td key={k} className="px-3 text-right">
                    <Change value={p.change[k]} />
                  </td>
                ))}
                <td className="num px-3 text-right">{usd(p.liquidityUsd)}</td>
                <td className="num px-4 text-right text-muted">{usd(p.mcapUsd ?? p.fdvUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function PoolList({ pools }: { pools: Pool[] }) {
  return (
    <ul className="card divide-y divide-line/70 sm:hidden">
      {pools.map((p) => (
        <li key={p.address}>
          <Link href={poolHref(p)} className="flex items-center gap-3 px-3.5 py-3">
            <CoinAvatar token={p.coin.address} image={p.picture.image ?? ""} hash={p.picture.hash} size={36} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate font-semibold">{p.coin.symbol || p.coin.name}</span>
                <span className="text-[11px] text-muted">/ {p.against.symbol}</span>
                {p.launchpad && <span className="chip border-brand/40 py-0 text-[10px] text-brand">{SITE_NAME}</span>}
              </span>
              <span className="num block truncate text-[11px] text-muted">
                vol {usd(p.volume.h24)} · liq {usd(p.liquidityUsd)}
              </span>
            </span>
            <span className="text-right">
              <span className="num block font-medium">{usdPrice(p.priceUsd)}</span>
              <Change value={p.change.h24} className="text-[12px]" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
