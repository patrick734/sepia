import { API_URL } from "./config";

export type Coin = {
  token: `0x${string}`;
  creator: `0x${string}`;
  name: string;
  symbol: string;
  image: string;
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
  trades24h: number;
  volumeTotal: number;
  trades: number;
  lastTradeAt: number;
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
export type Sort = "new" | "mcap" | "volume" | "active";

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
  eventsUrl: () => `${API_URL}/events`,
};
