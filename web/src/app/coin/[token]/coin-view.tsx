"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { getAddress } from "viem";
import { Change } from "@/components/change";
import { CoinAvatar } from "@/components/coin-avatar";
import { Footer } from "@/components/footer";
import { CheckIcon, CopyIcon, GlobeIcon, SendIcon, XLogo } from "@/components/icons";
import { PriceChart } from "@/components/price-chart";
import { TradePanel } from "@/components/trade-panel";
import { TradeTape } from "@/components/trade-tape";
import { api } from "@/lib/api";
import { addressUrl, txUrl } from "@/lib/config";
import { ago, bps, creatorFee, eth, fromWei, money, short, tokens } from "@/lib/format";
import { useNow } from "@/lib/use-feed";
import { useEthUsd } from "@/lib/use-usd";

export function CoinView({ token }: { token: `0x${string}` }) {
  const now = useNow();
  const usd = useEthUsd();
  const [copied, setCopied] = useState(false);
  const { data: c, error, isLoading } = useQuery({
    queryKey: ["coin", token],
    queryFn: () => api.coin(token),
    // A coin you just launched can take a few seconds to be indexed: keep asking quickly until it shows up.
    refetchInterval: (q) => (q.state.data ? 15_000 : 2_000),
    retry: false,
  });
  const [waited] = useState(() => Date.now());
  const notFound = (error as Error | null)?.message === "coin not found";

  if (isLoading || (notFound && Date.now() - waited < 30_000))
    return (
      <div className="card flex h-40 items-center justify-center text-muted">
        <span className="animate-pulse">{notFound ? "Waiting for the new coin to be indexed…" : "Loading…"}</span>
      </div>
    );
  if (error || !c)
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="font-semibold">
          {notFound ? "No coin from this launchpad at that address (or it hasn’t been indexed yet)." : `Can’t load this coin: ${(error as Error)?.message}`}
        </p>
        <Link href="/" className="btn btn-brand mt-4">
          Back to launches
        </Link>
      </div>
    );

  const snipeLeft = c.snipeWindow - (now - c.launchedAt);
  const checksum = getAddress(c.token);
  const copy = () => {
    navigator.clipboard.writeText(checksum);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-5">
      <section className="card p-5">
        <div className="flex flex-wrap items-start gap-4">
          <CoinAvatar token={c.token} image={c.image} hash={c.imageHash} size={64} rounded="rounded-2xl" />
          <div className="min-w-0 flex-1">
            <h1 className="flex flex-wrap items-baseline gap-x-2 text-[22px] leading-tight font-bold sm:text-[26px]">
              {c.name} <span className="text-[15px] font-medium text-muted">{c.symbol}</span>
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-muted">
              <button className="num inline-flex items-center gap-1 rounded-full bg-panel-2 px-2 py-0.5 hover:text-text" onClick={copy} title="Copy contract address">
                {short(checksum)} {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
              </button>
              <span>
                by{" "}
                <a href={addressUrl(c.creator)} target="_blank" rel="noreferrer" className="num hover:text-text">
                  {short(c.creator)}
                </a>
              </span>
              <span>· {ago(c.launchedAt, now)} ago</span>
              {c.links.x && <Social href={c.links.x} label="X" Icon={XLogo} />}
              {c.links.telegram && <Social href={c.links.telegram} label="Telegram" Icon={SendIcon} />}
              {c.links.website && <Social href={c.links.website} label="Website" Icon={GlobeIcon} />}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="chip" title="Share of each trade paid to the creator, in ETH">
              creator fee {creatorFee(c.buyTaxBps, c.sellTaxBps)}
            </span>
            <span className="chip border-up/40 text-up" title="The pool's liquidity can never be removed">
              liquidity locked
            </span>
            {snipeLeft > 0 && (
              <span className="chip border-warn/40 text-warn" title="Extra fee on buys right after launch, falling to zero">
                anti-sniper {Math.ceil(snipeLeft)}s
              </span>
            )}
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-4">
          <Stat label="Market cap" value={money(c.mcapEth, usd)} extra={<Change value={c.change24h} className="text-[12px]" />} />
          <Stat label="24h volume" value={money(c.volume24h, usd)} />
          <Stat label="Trades" value={String(c.trades)} />
          <Stat label="All-time volume" value={money(c.volumeTotal, usd)} />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="order-2 min-w-0 space-y-5 lg:order-1">
          <div className="h-[420px]">
            <PriceChart token={c.token} />
          </div>
          <div className="h-[440px] [&>section]:h-full">
            <TradeTape token={c.token} title="Trades" />
          </div>
        </div>
        <aside className="order-1 space-y-5 lg:order-2">
          <TradePanel token={checksum} symbol={c.symbol} />
          <section className="card p-5">
            <h2 className="card-title">About</h2>
            {c.description && <p className="mt-3 text-[13px] leading-relaxed break-words whitespace-pre-wrap">{c.description}</p>}
            <dl className="num mt-4 space-y-2 text-[12px]">
              <Row label="Creator bought at launch">
                {eth(fromWei(c.devBuyEth))} ETH · {tokens(fromWei(c.devBuyTokens))} ({((fromWei(c.devBuyTokens) / 1e9) * 100).toFixed(1)}%)
              </Row>
              <Row label="Platform fee">{bps(c.platformBps)} per trade</Row>
              <Row label="Anti-sniper">
                {bps(c.snipeBps)} → 0 over {c.snipeWindow}s
              </Row>
              <Row label="Opened at">{money(c.launchMcapEth, usd)}</Row>
              <Row label="Supply">1B, fixed</Row>
              <Row label="Contract">
                <a href={addressUrl(c.token)} target="_blank" rel="noreferrer" className="hover:underline">
                  explorer ↗
                </a>
              </Row>
              <Row label="Launch">
                <a href={txUrl(c.launchTx)} target="_blank" rel="noreferrer" className="hover:underline">
                  transaction ↗
                </a>
              </Row>
            </dl>
            <p className="mt-4 text-[11px] leading-relaxed text-muted">
              The creator fee is paid in ETH to the creator, who can lower it but never raise it. Anyone can launch a coin; check what you buy.
            </p>
          </section>
        </aside>
      </div>
      <Footer />
    </div>
  );
}

function Social({ href, label, Icon }: { href: string; label: string; Icon: (p: { size?: number }) => React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer nofollow" className="grid size-6 place-items-center rounded-full bg-panel-2 hover:text-text" title={label} aria-label={label}>
      <Icon size={12} />
    </a>
  );
}

function Stat({ label, value, extra }: { label: string; value: string; extra?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-[12px] text-muted">
        {label} {extra}
      </div>
      <div className="num mt-0.5 text-[18px] font-bold">{value}</div>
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
