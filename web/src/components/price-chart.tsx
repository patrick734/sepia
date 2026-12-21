"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { SUPPLY } from "@/lib/config";
import { eth, money } from "@/lib/format";
import { useEthUsd } from "@/lib/use-usd";
import { CandleChart } from "./candle-chart";

/** Market-cap candles from the indexer, in dollars when the ETH price is known and in ETH otherwise. */
export function PriceChart({ token }: { token: string }) {
  const [tf, setTf] = useState(60);
  const usd = useEthUsd();
  const { data } = useQuery({ queryKey: ["candles", token, tf], queryFn: () => api.candles(token, tf), refetchInterval: 30_000 });
  const candles = useMemo(() => {
    const k = SUPPLY * (usd ?? 1);
    return data?.map((c) => ({ ...c, o: c.o * k, h: c.h * k, l: c.l * k, c: c.c * k }));
  }, [data, usd]);
  return (
    <CandleChart
      title={`Market cap${usd ? "" : " (ETH)"}`}
      candles={candles}
      tf={tf}
      onTf={setTf}
      format={(p) => (usd ? money(p / usd, usd) : eth(p, 3))}
      empty="No trades in this range yet."
    />
  );
}
