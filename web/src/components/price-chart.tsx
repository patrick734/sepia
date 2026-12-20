"use client";

import { useQuery } from "@tanstack/react-query";
import { CandlestickSeries, ColorType, createChart, HistogramSeries, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { SUPPLY } from "@/lib/config";
import { eth, money } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { useEthUsd } from "@/lib/use-usd";

const TFS = [
  { tf: 60, label: "1m" },
  { tf: 300, label: "5m" },
  { tf: 900, label: "15m" },
  { tf: 3600, label: "1h" },
  { tf: 14400, label: "4h" },
  { tf: 86400, label: "1d" },
];

/** Market-cap candles (ETH), from the indexer. */
export function PriceChart({ token }: { token: string }) {
  const [tf, setTf] = useState(60);
  const { theme } = useTheme();
  const usd = useEthUsd();
  const toUnit = (ethMcap: number) => (usd ? ethMcap * usd : ethMcap);
  const box = useRef<HTMLDivElement>(null);
  const { data } = useQuery({ queryKey: ["candles", token, tf], queryFn: () => api.candles(token, tf), refetchInterval: 30_000 });

  useEffect(() => {
    if (!box.current || !data) return;
    const css = getComputedStyle(document.documentElement);
    const color = (v: string) => css.getPropertyValue(v).trim();
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: color("--muted"), fontFamily: "var(--font-geist-mono)", fontSize: 11 },
      grid: { vertLines: { visible: false }, horzLines: { color: color("--line") } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: tf < 300 },
      crosshair: { horzLine: { color: color("--line-2") }, vertLine: { color: color("--line-2") } },
      localization: { priceFormatter: (p: number) => (usd ? money(p / usd, usd) : `${eth(p, 3)} ETH`) },
    });
    const up = color("--up");
    const down = color("--down");
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: up,
      downColor: down,
      borderVisible: false,
      wickUpColor: up,
      wickDownColor: down,
      priceFormat: { type: "custom", minMove: 1e-6, formatter: (p: number) => (usd ? money(p / usd, usd) : eth(p, 3)) },
    });
    const volume = chart.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    candles.setData(data.map((c) => ({ time: c.t as UTCTimestamp, open: toUnit(c.o * SUPPLY), high: toUnit(c.h * SUPPLY), low: toUnit(c.l * SUPPLY), close: toUnit(c.c * SUPPLY) })));
    volume.setData(data.map((c) => ({ time: c.t as UTCTimestamp, value: c.v, color: c.c >= c.o ? `${up}55` : `${down}55` })));
    chart.timeScale().fitContent();
    return () => chart.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, tf, theme, usd]);

  return (
    <section className="card flex h-full min-h-[380px] flex-col p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="card-title">Market cap{usd ? "" : " (ETH)"}</h2>
        <div className="seg">
          {TFS.map((t) => (
            <button key={t.tf} className={`seg-btn px-2.5 ${tf === t.tf ? "seg-on" : ""}`} onClick={() => setTf(t.tf)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={box} className="absolute inset-0" />
        {data?.length === 0 && <p className="absolute inset-0 grid place-items-center text-muted">No trades in this range yet.</p>}
      </div>
    </section>
  );
}
