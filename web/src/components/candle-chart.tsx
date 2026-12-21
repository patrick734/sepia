"use client";

import { CandlestickSeries, ColorType, createChart, HistogramSeries, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef } from "react";
import type { Candle } from "@/lib/api";
import { useTheme } from "@/lib/theme";

export const TFS = [
  { tf: 60, label: "1m" },
  { tf: 300, label: "5m" },
  { tf: 900, label: "15m" },
  { tf: 3600, label: "1h" },
  { tf: 14400, label: "4h" },
  { tf: 86400, label: "1d" },
];

/** Candles with volume bars under them, in a card with timeframe buttons. Values are drawn as given. */
export function CandleChart({
  title,
  candles,
  tf,
  onTf,
  format,
  empty,
}: {
  title: string;
  candles: Candle[] | undefined;
  tf: number;
  onTf: (tf: number) => void;
  format: (value: number) => string;
  empty: string;
}) {
  const { theme } = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const fmt = useRef(format);
  fmt.current = format;

  useEffect(() => {
    if (!box.current || !candles) return;
    const css = getComputedStyle(document.documentElement);
    const color = (v: string) => css.getPropertyValue(v).trim();
    const chart = createChart(box.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: color("--muted"),
        fontFamily: "var(--font-geist-mono)",
        fontSize: 11,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: color("--line") },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: tf < 300,
      },
      crosshair: {
        horzLine: { color: color("--line-2") },
        vertLine: { color: color("--line-2") },
      },
      localization: { priceFormatter: (p: number) => fmt.current(p) },
    });
    const up = color("--up");
    const down = color("--down");
    const series = chart.addSeries(CandlestickSeries, {
      upColor: up,
      downColor: down,
      borderVisible: false,
      wickUpColor: up,
      wickDownColor: down,
      priceFormat: {
        type: "custom",
        minMove: 1e-12,
        formatter: (p: number) => fmt.current(p),
      },
    });
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "vol",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    series.setData(
      candles.map((c) => ({
        time: c.t as UTCTimestamp,
        open: c.o,
        high: c.h,
        low: c.l,
        close: c.c,
      })),
    );
    volume.setData(
      candles.map((c) => ({
        time: c.t as UTCTimestamp,
        value: c.v,
        color: c.c >= c.o ? `${up}55` : `${down}55`,
      })),
    );
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [candles, tf, theme]);

  return (
    <section className="card flex h-full min-h-[380px] flex-col p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="card-title">{title}</h2>
        <div className="seg">
          {TFS.map((t) => (
            <button key={t.tf} className={`seg-btn px-2.5 ${tf === t.tf ? "seg-on" : ""}`} onClick={() => onTf(t.tf)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={box} className="absolute inset-0" />
        {candles?.length === 0 && <p className="absolute inset-0 grid place-items-center text-muted">{empty}</p>}
      </div>
    </section>
  );
}
