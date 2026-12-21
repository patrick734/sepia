import type { Env } from "./env.ts";
import { HttpError } from "./http-error.ts";

/**
 * Every pool trading on the chain, from GeckoTerminal's public API. Answers are cached and requests are kept
 * under MARKET_CALLS_PER_MIN for the whole site; when the limit is reached or the API fails, the last answer
 * is served instead.
 */

export const LISTS = {
  trending: { path: "trending_pools", ttl: 45_000 },
  new: { path: "new_pools", ttl: 30_000 },
  top: { path: "pools?sort=h24_volume_usd_desc", ttl: 60_000 },
} as const;
export type List = keyof typeof LISTS;

/** Candle size in seconds → GeckoTerminal timeframe and aggregate. */
export const TIMEFRAMES: Record<number, [string, number]> = {
  60: ["minute", 1],
  300: ["minute", 5],
  900: ["minute", 15],
  3600: ["hour", 1],
  14400: ["hour", 4],
  86400: ["day", 1],
};

const INCLUDE = "include=base_token,quote_token,dex";
const MAX_CACHE = 600;

type Token = { address: string; name: string; symbol: string; image: string | null };
export type PoolOut = ReturnType<typeof poolOut>;

const num = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Only https or ipfs pictures, and not GeckoTerminal's "missing" placeholder. */
export const image = (v: unknown) => (typeof v === "string" && /^(https|ipfs):\/\/[^\s"'<>]+$/.test(v) && !/missing\.png/i.test(v) ? v : null);

function token(rel: any, included: Map<string, any>): Token {
  const id: string = rel?.data?.id ?? "";
  const a = included.get(id)?.attributes ?? {};
  return {
    address: String(a.address ?? id.split("_").pop() ?? "").toLowerCase(),
    name: String(a.name ?? ""),
    symbol: String(a.symbol ?? ""),
    image: image(a.image_url),
  };
}

function poolOut(p: any, included: Map<string, any>, weth: string) {
  const a = p?.attributes ?? {};
  const base = token(p?.relationships?.base_token, included);
  const quote = token(p?.relationships?.quote_token, included);
  const dex = included.get(p?.relationships?.dex?.data?.id ?? "")?.attributes?.name ?? p?.relationships?.dex?.data?.id ?? "";
  const tx24 = a.transactions?.h24 ?? {};
  const change = a.price_change_percentage ?? {};
  const vol = a.volume_usd ?? {};
  // A pair quoted the other way round (ETH / COIN): everything shown is about the coin, so take the quote side.
  const flipped = isEth(base.address, weth) && !isEth(quote.address, weth);
  const side = (v: unknown) => (flipped ? null : num(v));
  const move = (v: unknown) => {
    const c = pctOf(v);
    return c === null || !flipped ? c : c <= -1 ? null : 1 / (1 + c) - 1;
  };
  return {
    address: String(a.address ?? "").toLowerCase(),
    name: String(a.name ?? `${base.symbol} / ${quote.symbol}`),
    dex: String(dex),
    base,
    quote,
    /** The token the terminal shows, buys and sells: the base, unless the base is ETH. */
    coin: flipped ? quote : base,
    /** The other side of the pair. */
    against: flipped ? base : quote,
    flipped,
    priceUsd: num(flipped ? a.quote_token_price_usd : a.base_token_price_usd),
    priceEth: num(flipped ? a.quote_token_price_native_currency : a.base_token_price_native_currency),
    // GeckoTerminal only gives these for the base token
    fdvUsd: side(a.fdv_usd),
    mcapUsd: side(a.market_cap_usd),
    liquidityUsd: num(a.reserve_in_usd),
    change: { m5: move(change.m5), h1: move(change.h1), h6: move(change.h6), h24: move(change.h24) },
    volume: { m5: num(vol.m5), h1: num(vol.h1), h6: num(vol.h6), h24: num(vol.h24) },
    txns24h: { buys: num(tx24.buys) ?? 0, sells: num(tx24.sells) ?? 0 },
    createdAt: a.pool_created_at ? Math.floor(Date.parse(a.pool_created_at) / 1000) || null : null,
  };
}

/** GeckoTerminal gives percentages ("12.5"); the site uses fractions (0.125). */
const pctOf = (v: unknown) => {
  const n = num(v);
  return n === null ? null : n / 100;
};

/** Wrapped ETH, or native ETH as Uniswap v4 pools name it. */
const isEth = (a: string, weth: string) => a === weth || a === "0x0000000000000000000000000000000000000000";

/** JSON:API answer → pools, with their tokens and DEX filled in from `included`. */
export function readPools(json: any, weth: string): PoolOut[] {
  const included = new Map<string, any>((json?.included ?? []).map((i: any) => [i.id, i]));
  const data = json?.data;
  const list = Array.isArray(data) ? data : data ? [data] : [];
  return list.map((p: any) => poolOut(p, included, weth)).filter((p) => p.address);
}

export function readCandles(json: any) {
  const rows: unknown[][] = json?.data?.attributes?.ohlcv_list ?? [];
  return rows
    .map((r) => ({ t: Number(r[0]), o: Number(r[1]), h: Number(r[2]), l: Number(r[3]), c: Number(r[4]), v: Number(r[5]) }))
    .filter((c) => [c.t, c.o, c.h, c.l, c.c].every(Number.isFinite))
    .sort((x, y) => x.t - y.t);
}

/** Recent trades of a pool, newest first, each seen from the coin's side (a buy is the coin being bought). */
export function readTrades(json: any, coin: string) {
  const rows: any[] = Array.isArray(json?.data) ? json.data : [];
  return rows
    .map((r) => {
      const a = r?.attributes ?? {};
      const bought = String(a.to_token_address ?? "").toLowerCase() === coin;
      return {
        tx: String(a.tx_hash ?? ""),
        ts: Math.floor(Date.parse(a.block_timestamp) / 1000),
        side: bought ? ("buy" as const) : ("sell" as const),
        usd: num(a.volume_in_usd),
        amount: num(bought ? a.to_token_amount : a.from_token_amount),
        priceUsd: num(bought ? a.price_to_in_usd : a.price_from_in_usd),
        trader: String(a.tx_from_address ?? "").toLowerCase(),
        odd: a.is_anomalous === true,
      };
    })
    .filter((t) => /^0x[0-9a-f]{64}$/i.test(t.tx) && Number.isFinite(t.ts) && /^0x[0-9a-f]{40}$/.test(t.trader))
    .sort((x, y) => y.ts - x.ts);
}

class Busy extends Error {}

export const POOL_ID = /^0x(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

export function startMarket(env: Env, fetcher: typeof fetch = fetch) {
  const enabled = env.MARKET_API_URL !== "" && env.MARKET_NETWORK !== "";
  const net = `/networks/${env.MARKET_NETWORK}`;
  const cache = new Map<string, { at: number; data: unknown }>();
  const inflight = new Map<string, Promise<unknown>>();
  let calls: number[] = [];

  async function load<T>(path: string, ttl: number, read: (json: unknown) => T): Promise<T> {
    if (!enabled) throw new HttpError(404, "the terminal is off on this site");
    const hit = cache.get(path);
    const now = Date.now();
    if (hit && now - hit.at < ttl) return hit.data as T;
    const running = inflight.get(path);
    if (running) return running as Promise<T>;
    calls = calls.filter((t) => now - t < 60_000);
    if (calls.length >= env.MARKET_CALLS_PER_MIN) {
      if (hit) return hit.data as T;
      throw new HttpError(503, "Market data is busy. Try again in a few seconds.");
    }
    calls.push(now);

    const p = (async () => {
      try {
        const res = await fetcher(`${env.MARKET_API_URL}${path}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
        if (res.status === 404) throw new HttpError(404, "not found");
        if (res.status === 429) throw new Busy();
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = read(await res.json());
        cache.delete(path);
        cache.set(path, { at: Date.now(), data });
        while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
        return data;
      } catch (e) {
        if (e instanceof HttpError) throw e;
        if (!(e instanceof Busy)) console.warn(`market data ${path} failed:`, e instanceof Error ? e.message : e);
        if (hit) return hit.data as T;
        throw e instanceof Busy ? new HttpError(503, "Market data is busy. Try again in a few seconds.") : new HttpError(502, "Market data is unavailable right now.");
      } finally {
        inflight.delete(path);
      }
    })();
    inflight.set(path, p);
    return p;
  }

  const pools = (json: unknown) => readPools(json, env.WETH);

  return {
    enabled,
    list: (list: List, page: number) => {
      const l = LISTS[list];
      return load(`${net}/${l.path}${l.path.includes("?") ? "&" : "?"}${INCLUDE}&page=${page}`, l.ttl, pools);
    },
    search: (q: string) => load(`/search/pools?query=${encodeURIComponent(q)}&network=${env.MARKET_NETWORK}&${INCLUDE}`, 60_000, pools),
    pool: async (id: string) => {
      const [p] = await load(`${net}/pools/${id}?${INCLUDE}`, 20_000, pools);
      if (!p) throw new HttpError(404, "pool not found");
      return p;
    },
    trades: (id: string, coin: string) => load(`${net}/pools/${id}/trades`, 15_000, (j) => readTrades(j, coin)),
    /** Pools trading a token, busiest first. */
    tokenPools: (address: string) => load(`${net}/tokens/${address}/pools?${INCLUDE}&page=1`, 60_000, pools),
    /** Candles for one side of the pair, in dollars. */
    candles: (id: string, tf: number, side: "base" | "quote") => {
      const [frame, aggregate] = TIMEFRAMES[tf]!;
      return load(`${net}/pools/${id}/ohlcv/${frame}?aggregate=${aggregate}&limit=300&currency=usd&token=${side}`, tf < 3600 ? 30_000 : 120_000, readCandles);
    },
  };
}

export type Market = ReturnType<typeof startMarket>;
