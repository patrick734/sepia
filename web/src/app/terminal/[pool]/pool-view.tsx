"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { getAddress } from "viem";
import { CandleChart } from "@/components/candle-chart";
import { Change } from "@/components/change";
import { CoinAvatar } from "@/components/coin-avatar";
import { Footer } from "@/components/footer";
import { CheckIcon, CopyIcon } from "@/components/icons";
import { PoolTrades } from "@/components/pool-trades";
import { SwapPanel } from "@/components/swap-panel";
import { api, type Pool } from "@/lib/api";
import { addressUrl, chain, SITE_NAME } from "@/lib/config";
import { ago, compactNum, short, usd, usdPrice } from "@/lib/format";
import { useNow } from "@/lib/use-feed";

export function PoolView({ id }: { id: string }) {
  const now = useNow();
  const info = useQuery({
    queryKey: ["terminal"],
    queryFn: api.terminal,
    staleTime: 300_000,
  });
  const {
    data: p,
    error,
    isLoading,
  } = useQuery({
    queryKey: ["pool", id],
    queryFn: () => api.pool(id),
    refetchInterval: 20_000,
    retry: 1,
  });

  if (isLoading)
    return (
      <div className="card flex h-40 items-center justify-center text-muted">
        <span className="animate-pulse">Loading…</span>
      </div>
    );
  if (error || !p)
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="font-semibold">
          {(error as Error)?.message === "not found" || (error as Error)?.message === "pool not found"
            ? `No pair at that address on ${chain.name}.`
            : `Can’t load this pair: ${(error as Error)?.message}`}
        </p>
        <Link href="/terminal" className="btn btn-brand mt-4">
          Back to the terminal
        </Link>
      </div>
    );

  const coin = getAddress(p.coin.address);
  return (
    <div className="space-y-5">
      <section className="card p-5">
        <div className="flex flex-wrap items-start gap-4">
          <CoinAvatar token={p.coin.address} image={p.picture.image ?? ""} hash={p.picture.hash} size={60} rounded="rounded-2xl" />
          <div className="min-w-0 flex-1">
            <h1 className="flex flex-wrap items-baseline gap-x-2 text-[22px] leading-tight font-bold sm:text-[26px]">
              {p.coin.symbol} <span className="text-[15px] font-medium text-muted">/ {p.against.symbol}</span>
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-muted">
              <span className="max-w-[240px] truncate">{p.coin.name}</span>
              <span className="chip py-0">{p.dex}</span>
              <Copy label="Token" value={coin} />
              <Copy label="Pair" value={p.address} />
              {p.createdAt && <span>· {ago(p.createdAt, now)} old</span>}
            </div>
          </div>
          <div className="text-right">
            <div className="num text-[26px] leading-tight font-bold">{usdPrice(p.priceUsd)}</div>
            <Change value={p.change.h24} className="text-[13px]" />
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Liquidity" value={usd(p.liquidityUsd)} />
          <Stat label="Market cap" value={usd(p.mcapUsd)} />
          <Stat label="FDV" value={usd(p.fdvUsd)} />
          <Stat label="Volume 24h" value={usd(p.volume.h24)} />
          <Stat label="Buys 24h" value={compactNum(p.txns24h.buys)} tone="text-up" />
          <Stat label="Sells 24h" value={compactNum(p.txns24h.sells)} tone="text-down" />
        </div>
        <div className="mt-4 grid grid-cols-4 gap-1 rounded-xl bg-panel-2 p-1 text-center text-[12px]">
          {(["m5", "h1", "h6", "h24"] as const).map((k) => (
            <div key={k} className="rounded-lg px-2 py-1.5">
              <div className="text-[11px] text-muted">
                {k.slice(1)}
                {k[0]}
              </div>
              <Change value={p.change[k]} className="font-semibold" />
              <div className="num text-[11px] text-muted">{usd(p.volume[k])}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="order-2 min-w-0 lg:order-1">
          <div className="h-[460px]">
            <PoolChart id={p.address} side={p.flipped ? "quote" : "base"} />
          </div>
          <div className="mt-5 h-[480px]">
            <PoolTrades id={p.address} symbol={p.coin.symbol} />
          </div>
        </div>
        <aside className="order-1 space-y-5 lg:order-2">
          {p.launchpad ? (
            <section className="card p-5 text-[13px]">
              <p>
                {p.coin.symbol} was launched on {SITE_NAME}. Trade it on its coin page, where the creator and platform fees are taken by the launchpad contract.
              </p>
              <Link href={`/coin/${p.coin.address}`} className="btn btn-brand mt-4 w-full">
                Trade {p.coin.symbol}
              </Link>
            </section>
          ) : info.data?.trading ? (
            <SwapPanel token={coin} symbol={p.coin.symbol} feeBps={info.data.feeBps} />
          ) : (
            <section className="card p-5 text-[13px] text-muted">Swaps aren’t switched on on this site yet. Prices and charts still update live.</section>
          )}
          <Links pool={p} network={info.data?.network ?? ""} coin={coin} />
        </aside>
      </div>
      <Footer />
    </div>
  );
}

function PoolChart({ id, side }: { id: string; side: "base" | "quote" }) {
  const [tf, setTf] = useState(300);
  const { data, error } = useQuery({
    queryKey: ["pool-candles", id, tf, side],
    queryFn: () => api.poolCandles(id, tf, side),
    refetchInterval: tf < 3600 ? 30_000 : 120_000,
    retry: 3,
    retryDelay: (n) => 2_000 * 2 ** n,
  });
  return (
    <CandleChart
      title="Price (USD)"
      candles={data ?? (error ? [] : undefined)}
      tf={tf}
      onTf={setTf}
      format={usdPrice}
      empty={error && !data ? `Chart unavailable: ${(error as Error).message}` : "No trades in this range."}
    />
  );
}

function Links({ pool, network, coin }: { pool: Pool; network: string; coin: string }) {
  return (
    <section className="card p-5">
      <h2 className="card-title">Links</h2>
      <ul className="mt-3 space-y-2 text-[13px]">
        <li>
          <a href={addressUrl(coin)} target="_blank" rel="noreferrer" className="hover:underline">
            {pool.coin.symbol} on the explorer ↗
          </a>
        </li>
        {network && (
          <li>
            <a href={`https://www.geckoterminal.com/${network}/pools/${pool.address}`} target="_blank" rel="noreferrer" className="hover:underline">
              Pair on GeckoTerminal ↗
            </a>
          </li>
        )}
      </ul>
      <p className="mt-4 text-[11px] leading-relaxed text-muted">
        Listed automatically. Anyone can make a coin on {chain.name}, and coins that weren’t launched on {SITE_NAME} aren’t checked by it. Check the contract
        before you buy.
      </p>
    </section>
  );
}

function Copy({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="num inline-flex items-center gap-1 rounded-full bg-panel-2 px-2 py-0.5 hover:text-text"
      title={`Copy ${label.toLowerCase()} address`}
      onClick={() => {
        navigator.clipboard.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {label} {short(value)} {done ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
    </button>
  );
}

function Stat({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[12px] text-muted">{label}</div>
      <div className={`num mt-0.5 text-[17px] font-bold ${tone}`}>{value}</div>
    </div>
  );
}
