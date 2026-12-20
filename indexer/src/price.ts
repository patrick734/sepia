/** Every Sepia coin has a fixed supply of one billion. */
export const SUPPLY_TOKENS = 1_000_000_000;
const Q96 = 2 ** 96;

/** ETH per whole token from the pool's sqrtPriceX96 (currency0 = ETH, currency1 = token, both 18 decimals). */
export function priceFromSqrt(sqrtPriceX96: bigint): number {
  const r = Number(sqrtPriceX96) / Q96; // sqrt(tokens per ETH)
  return 1 / (r * r);
}

/** ETH per whole token at a pool tick. */
export function priceFromTick(tick: number): number {
  return 1 / Math.pow(1.0001, tick);
}

export const mcapEth = (priceEth: number) => priceEth * SUPPLY_TOKENS;

export const weiToEth = (wei: bigint) => Number(wei) / 1e18;

export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };

/** Buckets trades (oldest first) into candles of `tf` seconds; empty buckets are left out. */
export function candles(trades: { ts: number; price: number; eth: number }[], tf: number, openPrice?: number): Candle[] {
  const out: Candle[] = [];
  let prevClose = openPrice;
  for (const tr of trades) {
    const t = Math.floor(tr.ts / tf) * tf;
    const last = out[out.length - 1];
    if (last && last.t === t) {
      last.h = Math.max(last.h, tr.price);
      last.l = Math.min(last.l, tr.price);
      last.c = tr.price;
      last.v += tr.eth;
    } else {
      const o = prevClose ?? tr.price;
      out.push({ t, o, h: Math.max(o, tr.price), l: Math.min(o, tr.price), c: tr.price, v: tr.eth });
    }
    prevClose = tr.price;
  }
  return out;
}
