import { API_URL } from "./config";

export type Coin = {
  token: `0x${string}`;
  creator: `0x${string}`;
  name: string;
  symbol: string;
  image: string;
  /** Picture uploaded through the launch form, served by the indexer at /img/<hash>. */
  imageHash: string | null;
  links: { x: string | null; telegram: string | null; website: string | null };
  description: string;
  buyTaxBps: number;
  sellTaxBps: number;
  platformBps: number;
  snipeBps: number;
  snipeWindow: number;
  poolId: string;
  launchedAt: number;
  launchTx: string;
  devBuyEth: string;
  devBuyTokens: string;
  price: number;
  mcapEth: number;
  launchMcapEth: number;
  change24h: number;
  volume24h: number;
  volume1h: number;
  trades24h: number;
  volumeTotal: number;
  trades: number;
  lastTradeAt: number;
  /** Market cap (ETH) after each of the last trades, oldest first. */
  spark?: number[];
};

export type Trade = {
  id: string;
  token: `0x${string}`;
  symbol?: string;
  ts: number;
  tx: string;
  trader: `0x${string}`;
  side: "buy" | "sell";
  eth: number;
  ethWei: string;
  tokens: string;
  platformFee: string;
  creatorFee: string;
  price: number;
  mcapEth: number;
};

export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };
export type Sort = "trending" | "new" | "mcap" | "volume" | "active";
export type Range = "24h" | "7d" | "30d" | "all";

export type Totals = {
  volume: number;
  trades: number;
  traders: number;
  launches: number;
  fees: number;
  platformFees: number;
  creatorFees: number;
  buyVolume: number;
  sellVolume: number;
};

export type Stats = {
  range: Range;
  start: number;
  end: number;
  step: number;
  ethUsd: number | null;
  totals: Totals;
  previous: Totals | null;
  series: { t: number; volume: number; trades: number; traders: number; launches: number; fees: number; platformFees: number }[];
  top: { coin: Coin; volume: number; trades: number }[];
};

export type Upload = { id: string; uri: string; image: string | null; x: string | null; telegram: string | null; website: string | null };

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `API ${res.status}`);
  return res.json() as Promise<T>;
}

export const api = {
  coins: (sort: Sort, opts: { q?: string; creator?: string; limit?: number } = {}) => {
    const p = new URLSearchParams({ sort, limit: String(opts.limit ?? 50) });
    if (opts.q) p.set("q", opts.q);
    if (opts.creator) p.set("creator", opts.creator);
    return get<Coin[]>(`/coins?${p}`);
  },
  coin: (token: string) => get<Coin>(`/coins/${token}`),
  coinTrades: (token: string, limit = 60) => get<Trade[]>(`/coins/${token}/trades?limit=${limit}`),
  candles: (token: string, tf: number) => get<Candle[]>(`/coins/${token}/candles?tf=${tf}`),
  trades: (limit = 50) => get<Trade[]>(`/trades?limit=${limit}`),
  stats: (range: Range) => get<Stats>(`/stats?range=${range}`),
  price: () => get<{ usd: number | null; at: number | null }>("/price"),
  upload: async (body: { image?: string; x?: string; telegram?: string; website?: string }) => {
    const res = await fetch(`${API_URL}/uploads`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error ?? `Upload failed (${res.status})`);
    return json as Upload;
  },
  imageUrl: (hash: string) => `${API_URL}/img/${hash}`,
  eventsUrl: () => `${API_URL}/events`,
};
