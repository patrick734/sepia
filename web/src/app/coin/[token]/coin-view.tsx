"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { getAddress } from "viem";
import { CoinAvatar } from "@/components/coin-avatar";
import { PriceChart } from "@/components/price-chart";
import { TradePanel } from "@/components/trade-panel";
import { TradeTape } from "@/components/trade-tape";
import { api } from "@/lib/api";
import { addressUrl, txUrl } from "@/lib/config";
import { ago, bps, eth, fromWei, pct, short, tokens } from "@/lib/format";
import { useNow } from "@/lib/use-feed";

export function CoinView({ token }: { token: `0x${string}` }) {
  const now = useNow();
  const { data: c, error, isLoading } = useQuery({ queryKey: ["coin", token], queryFn: () => api.coin(token), refetchInterval: 15_000 });

  if (isLoading) return <p className="p-6 text-muted">Loading…</p>;
  if (error || !c)
    return (
      <div className="p-6">
        <p className="text-down">{(error as Error)?.message === "coin not found" ? "No Sepia coin at this address (or the indexer hasn’t seen it yet)." : `Can’t load this coin: ${(error as Error)?.message}`}</p>
        <Link href="/" className="mt-2 inline-block text-brand hover:underline">
          Back to the terminal
        </Link>
      </div>
    );

  const snipeLeft = c.snipeWindow - (now - c.launchedAt);
  const checksum = getAddress(c.token);

  return (
    <div className="space-y-2 p-2">
      <section className="panel flex flex-wrap items-center gap-x-6 gap-y-3 px-3 py-2.5">
        <div className="flex items-center gap-3">
          <CoinAvatar token={c.token} image={c.image} size={44} />
          <div>
            <h1 className="text-[16px] font-semibold leading-tight">
              {c.name} <span className="text-muted">${c.symbol}</span>
            </h1>
            <button className="num text-[11px] text-muted hover:text-text" onClick={() => navigator.clipboard.writeText(checksum)} title="Copy contract address">
              {short(checksum)} ⧉
            </button>
          </div>
        </div>
        <Stat label="Market cap" value={`${eth(c.mcapEth, 3)} Ξ`} />
        <Stat label="24h" value={pct(c.change24h)} tone={c.change24h > 0 ? "up" : c.change24h < 0 ? "down" : undefined} />
        <Stat label="24h volume" value={`${eth(c.volume24h, 3)} Ξ`} />
        <Stat label="Trades" value={String(c.trades)} />
        <Stat label="Age" value={ago(c.launchedAt, now)} />
        <div className="ml-auto flex flex-wrap gap-1.5">
          <span className="chip">
            buy tax <b className="text-text">{bps(c.buyTaxBps)}</b>
          </span>
          <span className="chip">
            sell tax <b className="text-text">{bps(c.sellTaxBps)}</b>
          </span>
          <span className="chip" title="All coins sit in a Uniswap v4 pool whose liquidity can never be removed">
            liquidity <b className="text-up">locked</b>
          </span>
          {snipeLeft > 0 && (
            <span className="chip border-warn/40 text-warn" title="Extra fee on buys right after launch, falling to zero">
              anti-sniper {Math.ceil(snipeLeft)}s
            </span>
          )}
        </div>
      </section>

      <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="order-2 grid min-w-0 gap-2 lg:order-1 lg:h-[calc(100dvh-140px)] lg:grid-rows-[minmax(0,3fr)_minmax(0,2fr)]">
          <PriceChart token={c.token} />
          <div className="h-[360px] lg:h-auto lg:min-h-0 [&>section]:h-full">
            <TradeTape token={c.token} title="Trades" />
          </div>
        </div>
        <aside className="order-1 space-y-2 lg:order-2">
          <TradePanel token={checksum} symbol={c.symbol} />
          <section className="panel">
            <div className="panel-head">About</div>
            <div className="space-y-3 p-3 text-[12px]">
              {c.description && <p className="whitespace-pre-wrap break-words leading-relaxed text-text/90">{c.description}</p>}
              <dl className="num space-y-1.5">
                <Row label="Creator">
                  <a href={addressUrl(c.creator)} target="_blank" rel="noreferrer" className="hover:text-brand">
                    {short(c.creator)}
                  </a>
                </Row>
                <Row label="Creator bought at launch">
                  {eth(fromWei(c.devBuyEth))} Ξ · {tokens(fromWei(c.devBuyTokens))} ({((fromWei(c.devBuyTokens) / 1e9) * 100).toFixed(1)}%)
                </Row>
                <Row label="Platform fee">{bps(c.platformBps)} per trade</Row>
                <Row label="Anti-sniper">
                  {bps(c.snipeBps)} → 0 over {c.snipeWindow}s
                </Row>
                <Row label="Starting market cap">{eth(c.launchMcapEth, 3)} Ξ</Row>
                <Row label="Supply">1B, fixed</Row>
                <Row label="Contract">
                  <a href={addressUrl(c.token)} target="_blank" rel="noreferrer" className="hover:text-brand">
                    explorer ↗
                  </a>
                </Row>
                <Row label="Launch">
                  <a href={txUrl(c.launchTx)} target="_blank" rel="noreferrer" className="hover:text-brand">
                    transaction ↗
                  </a>
                </Row>
              </dl>
              <p className="text-[11px] leading-relaxed text-muted">
                Taxes are paid in ETH to the creator. The creator can lower them but never raise them. Anyone can launch a coin; check what you buy.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "up" | "down" }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
      <div className={`num text-[14px] ${tone === "up" ? "text-up" : tone === "down" ? "text-down" : ""}`}>{value}</div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
