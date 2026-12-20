import type { Env } from "./env.ts";

export type UsdPrice = { usd: number; at: number } | null;

const SOURCES = {
  coinbase: {
    url: "https://api.coinbase.com/v2/prices/ETH-USD/spot",
    read: (j: any) => Number(j?.data?.amount),
  },
  kraken: {
    url: "https://api.kraken.com/0/public/Ticker?pair=ETHUSD",
    read: (j: any) => Number((Object.values(j?.result ?? {})[0] as any)?.c?.[0]),
  },
} as const;

/**
 * Keeps the ETH/USD spot price fresh (once a minute). It is only used to show dollar values next to
 * ETH amounts; nothing on chain depends on it. Returns a getter; null until the first answer.
 */
export function startUsd(env: Env, signal: AbortSignal): () => UsdPrice {
  let latest: UsdPrice = null;
  if (env.ETH_USD === "off") return () => null;
  const src = SOURCES[env.ETH_USD];

  const tick = async () => {
    try {
      const res = await fetch(src.url, { signal: AbortSignal.timeout(8000), headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const usd = src.read(await res.json());
      if (!Number.isFinite(usd) || usd < 10 || usd > 1e6) throw new Error(`odd price ${usd}`);
      latest = { usd, at: Math.floor(Date.now() / 1000) };
    } catch (e) {
      console.warn(`ETH/USD from ${env.ETH_USD} failed:`, e instanceof Error ? e.message : e);
    }
  };
  void tick();
  const t = setInterval(tick, 60_000);
  t.unref();
  signal.addEventListener("abort", () => clearInterval(t), { once: true });
  // A price older than 15 minutes is treated as unknown rather than shown stale.
  return () => (latest && Date.now() / 1000 - latest.at < 900 ? latest : null);
}
