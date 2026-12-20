"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { CoinAvatar } from "@/components/coin-avatar";
import { Footer } from "@/components/footer";
import { api, type Range, type Stats, type Totals } from "@/lib/api";
import { compactNum, money, pct } from "@/lib/format";
import { useEthUsd } from "@/lib/use-usd";

const RANGES: { key: Range; label: string }[] = [
  { key: "24h", label: "24h" },
  { key: "7d", label: "7d" },
  { key: "30d", label: "30d" },
  { key: "all", label: "All" },
];

type Metric = "volume" | "trades" | "traders" | "launches" | "fees";
const METRICS: { key: Metric; label: string; money: boolean }[] = [
  { key: "volume", label: "Volume", money: true },
  { key: "trades", label: "Trades", money: false },
  { key: "traders", label: "Traders", money: false },
  { key: "launches", label: "Launches", money: false },
  { key: "fees", label: "Fees", money: true },
];
const RANGE_WORDS: Record<Range, string> = { "24h": "last 24 hours", "7d": "last 7 days", "30d": "last 30 days", all: "all time" };

export function Analytics() {
  const [range, setRange] = useState<Range>("7d");
  const [metric, setMetric] = useState<Metric>("volume");
  const { data, error } = useQuery({ queryKey: ["stats", range], queryFn: () => api.stats(range), refetchInterval: 30_000, placeholderData: (p) => p });
  const usd = useEthUsd() ?? data?.ethUsd ?? null;
  const m = METRICS.find((x) => x.key === metric)!;
  const fmt = (v: number, isMoney: boolean) => (isMoney ? money(v, usd) : compactNum(v));
  const t = data?.totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] leading-none font-bold sm:text-[32px]">Analytics</h1>
        <div className="seg">
          {RANGES.map((r) => (
            <button key={r.key} className={`seg-btn ${range === r.key ? "seg-on" : ""}`} onClick={() => setRange(r.key)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="card p-5 text-down">Can’t reach the indexer: {(error as Error).message}</p>}

      <div className="grid grid-cols-2 gap-y-5 border-b border-line pb-6 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi label="Volume" value={t ? money(t.volume, usd) : "…"} change={delta(data, "volume")} />
        <Kpi label="Traders" value={t ? compactNum(t.traders) : "…"} change={delta(data, "traders")} />
        <Kpi label="Launches" value={t ? compactNum(t.launches) : "…"} change={delta(data, "launches")} />
        <Kpi label="Fees paid" value={t ? money(t.fees, usd) : "…"} change={delta(data, "fees")} />
        <Kpi label="Platform revenue" value={t ? money(t.platformFees, usd) : "…"} change={delta(data, "platformFees")} />
      </div>

      <section className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="num text-[26px] font-bold leading-tight">{t ? fmt(t[metric], m.money) : "…"}</div>
            <div className="text-[12px] text-muted">
              {m.label}, {RANGE_WORDS[range]}
            </div>
          </div>
          <div className="no-scrollbar seg max-w-full overflow-x-auto">
            {METRICS.map((x) => (
              <button key={x.key} className={`seg-btn shrink-0 ${metric === x.key ? "seg-on" : ""}`} onClick={() => setMetric(x.key)}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        {data && <Bars stats={data} metric={metric} fmt={(v) => fmt(v, m.money)} />}
        {!data && <div className="mt-6 h-[260px] animate-pulse rounded-xl bg-panel-2" />}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <section className="card p-5">
          <h2 className="card-title">Trading, {RANGE_WORDS[range]}</h2>
          <div className="mt-4 grid grid-cols-3 divide-x divide-line">
            <Small label="Trades" value={t ? compactNum(t.trades) : "…"} />
            <Small label="Launches" value={t ? compactNum(t.launches) : "…"} />
            <Small label="Average trade" value={t ? (t.trades ? money(t.volume / t.trades, usd) : "–") : "…"} />
          </div>
          {t && (
            <>
              <Split
                title="Buys and sells, by volume"
                parts={[
                  { label: "Buys", value: t.buyVolume, color: "var(--up)" },
                  { label: "Sells", value: t.sellVolume, color: "var(--down)" },
                ]}
                fmt={(v) => money(v, usd)}
              />
              <Split
                title="Where the fees went"
                parts={[
                  { label: "Creators", value: t.creatorFees, color: "var(--brand)" },
                  { label: "Platform", value: t.platformFees, color: "var(--bar-2)" },
                ]}
                fmt={(v) => money(v, usd)}
              />
            </>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="card-head">
            <h2 className="card-title">Top coins, {RANGE_WORDS[range]}</h2>
          </div>
          <table className="w-full text-[13px]">
            <thead className="text-[11px] text-muted">
              <tr className="border-y border-line">
                <th className="w-10 py-2.5 pl-5 text-left font-medium">#</th>
                <th className="py-2.5 text-left font-medium">Coin</th>
                <th className="py-2.5 text-right font-medium">Volume</th>
                <th className="py-2.5 pr-5 text-right font-medium">Trades</th>
              </tr>
            </thead>
            <tbody>
              {data?.top.map(({ coin, volume, trades }, i) => (
                <tr key={coin.token} className="border-b border-line/70 last:border-0 hover:bg-panel-2">
                  <td className="py-2.5 pl-5">
                    <span className="num grid size-6 place-items-center rounded-full bg-panel-2 text-[11px] text-muted">{i + 1}</span>
                  </td>
                  <td className="py-2.5">
                    <Link href={`/coin/${coin.token}`} className="flex items-center gap-2.5">
                      <CoinAvatar token={coin.token} image={coin.image} hash={coin.imageHash} size={28} rounded="rounded-full" />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{coin.symbol}</span>
                        <span className="block max-w-[160px] truncate text-[11px] text-muted">{coin.name}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="num py-2.5 text-right">{money(volume, usd)}</td>
                  <td className="num py-2.5 pr-5 text-right text-muted">{compactNum(trades)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data?.top.length === 0 && <p className="px-5 py-8 text-center text-muted">No trades in this period yet.</p>}
        </section>
      </div>
      <Footer />
    </div>
  );
}

function delta(s: Stats | undefined, key: keyof Totals): number | null {
  if (!s?.previous) return null;
  const prev = s.previous[key];
  return prev > 0 ? s.totals[key] / prev - 1 : null;
}

function Kpi({ label, value, change }: { label: string; value: string; change: number | null }) {
  return (
    <div className="pr-4 lg:border-r lg:border-line lg:pl-5 lg:first:pl-0 lg:last:border-0">
      <div className="num text-[22px] font-bold sm:text-[26px]">{value}</div>
      <div className="mt-0.5 flex gap-1.5 text-[12px] text-muted">
        {label}
        {change !== null && <span className={change >= 0 ? "up" : "down"}>{pct(change)}</span>}
      </div>
    </div>
  );
}

function Small({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-4 first:pl-0">
      <div className="num text-[18px] font-bold">{value}</div>
      <div className="text-[12px] text-muted">{label}</div>
    </div>
  );
}

function Split({ title, parts, fmt }: { title: string; parts: { label: string; value: number; color: string }[]; fmt: (v: number) => string }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  return (
    <div className="mt-6">
      <div className="mb-2 text-[12px] text-muted">{title}</div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-panel-2">
        {total > 0 && parts.map((p) => <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[12px]">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: p.color }} />
            <span className="text-muted">{p.label}</span>
            <span className="num ml-auto pr-2">
              {fmt(p.value)} <span className="text-faint">({total > 0 ? Math.round((p.value / total) * 100) : 0}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One bar per hour or day; the current (latest) bucket in the accent colour. */
function Bars({ stats, metric, fmt }: { stats: Stats; metric: Metric; fmt: (v: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = stats.series.map((s) => s[metric]);
  const max = Math.max(...vals, 0);
  const top = max > 0 ? niceCeil(max) : 1;
  const label = (t: number) =>
    new Date(t * 1000).toLocaleString("en-US", stats.step < 86400 ? { hour: "numeric" } : { month: "short", day: "numeric", timeZone: "UTC" });
  const shown = hover ?? vals.length - 1;
  const n = vals.length;
  return (
    <div className="mt-6">
      <div className="mb-2 h-4 text-[12px] text-muted">
        {label(stats.series[shown]!.t)}: <span className="num text-text">{fmt(vals[shown]!)}</span>
      </div>
      <div className="relative flex h-[240px] gap-2">
        <div className="relative flex min-w-0 flex-1 items-end gap-[3px] sm:gap-1.5" onMouseLeave={() => setHover(null)}>
          {[0.5, 1].map((f) => (
            <div key={f} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: `${f * 100}%` }} />
          ))}
          {vals.map((v, i) => (
            <div key={i} className="group relative flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
              <div
                className="w-full rounded-t-md transition-[height] duration-300"
                style={{
                  height: `${Math.max((v / top) * 100, v > 0 ? 1.5 : 0.6)}%`,
                  background: i === n - 1 ? "var(--brand)" : "linear-gradient(to bottom, var(--bar), var(--bar-2))",
                  opacity: hover === null || hover === i ? 1 : 0.45,
                }}
              />
            </div>
          ))}
        </div>
        <div className="num flex w-14 flex-col justify-between text-right text-[10px] text-faint">
          <span>{fmt(top)}</span>
          <span>{fmt(top / 2)}</span>
          <span />
        </div>
      </div>
      <div className="num mt-2 flex justify-between pr-16 text-[10px] text-faint">
        <span>{label(stats.series[0]!.t)}</span>
        <span>{label(stats.series[Math.floor(n / 2)]!.t)}</span>
        <span>{label(stats.series[n - 1]!.t)}</span>
      </div>
    </div>
  );
}

function niceCeil(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
