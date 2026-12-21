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

export type MarketToken = { address: `0x${string}`; name: string; symbol: string; image: string | null };
type Frames = { m5: number | null; h1: number | null; h6: number | null; h24: number | null };

/** A pool trading on the chain, from any DEX (terminal). */
export type Pool = {
  address: string;
  name: string;
  dex: string;
  base: MarketToken;
  quote: MarketToken;
  /** The coin this pair is about, which the terminal shows, buys and sells. */
  coin: MarketToken;
  /** The other side of the pair (ETH, USDC, …). */
  against: MarketToken;
  /** Quoted as ETH / COIN: charts use the quote side. */
  flipped: boolean;
  /** The coin's picture: the one uploaded here for coins launched here, otherwise from market data or the explorer. */
  picture: { image: string | null; hash: string | null };
  priceUsd: number | null;
  priceEth: number | null;
  fdvUsd: number | null;
  mcapUsd: number | null;
  liquidityUsd: number | null;
  change: Frames;
  volume: Frames;
  txns24h: { buys: number; sells: number };
  createdAt: number | null;
  /** Launched on this site: trade it through the launchpad. */
  launchpad: boolean;
};
/** A recent trade in a market pool, from the coin's side. */
export type PoolTrade = { tx: string; ts: number; side: "buy" | "sell"; usd: number | null; amount: number | null; priceUsd: number | null; trader: string; odd: boolean };
export type PoolList = "trending" | "new" | "top";
export type TerminalInfo = { market: boolean; network: string; trading: boolean; feeBps: number };

export type SwapSide = "buy" | "sell";
export type SwapAnswer =
  | { liquidityAvailable: false }
  | {
      liquidityAvailable: true;
      sellAmount: string;
      buyAmount: string;
      minBuyAmount: string;
      feeBps: number;
      feeWei: string | null;
      otherFee: { amount: string; token: string } | null;
      sources: { source: string; bps: number }[];
      approve: { spender: `0x${string}`; allowance: string } | null;
      tx?: { to: `0x${string}`; data: `0x${string}`; value: string; gas: string | null };
    };
export type SwapAsk = { side: SwapSide; token: string; amount: bigint; taker?: string; slippageBps: number };

const swapQuery = (a: SwapAsk) => {
  const p = new URLSearchParams({ side: a.side, token: a.token, amount: a.amount.toString(), slippageBps: String(a.slippageBps) });
  if (a.taker) p.set("taker", a.taker);
  return p;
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
  terminal: () => get<TerminalInfo>("/terminal"),
  pools: (list: PoolList, page = 1) => get<Pool[]>(`/market/pools?list=${list}&page=${page}`),
  searchPools: (q: string) => get<Pool[]>(`/market/search?q=${encodeURIComponent(q)}`),
  pool: (id: string) => get<Pool>(`/market/pools/${id}`),
  tokenPools: (token: string) => get<Pool[]>(`/market/tokens/${token}/pools`),
  poolTrades: (id: string) => get<PoolTrade[]>(`/market/pools/${id}/trades`),
  poolCandles: (id: string, tf: number, side: "base" | "quote") => get<Candle[]>(`/market/pools/${id}/candles?tf=${tf}&token=${side}`),
  swapPrice: (a: SwapAsk) => get<SwapAnswer>(`/swap/price?${swapQuery(a)}`),
  swapQuote: (a: SwapAsk) => get<SwapAnswer>(`/swap/quote?${swapQuery(a)}`),
  imageUrl: (hash: string) => `${API_URL}/img/${hash}`,
  eventsUrl: () => `${API_URL}/events`,
};
