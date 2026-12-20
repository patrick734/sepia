const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });

/** ETH amounts: more digits when small, never scientific notation. */
export function eth(n: number, digits = 4): string {
  if (!Number.isFinite(n)) return "–";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1000) return compact.format(n);
  if (abs >= 1) return n.toFixed(Math.min(digits, 3));
  if (abs >= 0.0001) return n.toFixed(digits);
  return "<0.0001";
}

export const tokens = (n: number) => (Number.isFinite(n) ? compact.format(n) : "–");

export function pct(n: number): string {
  if (!Number.isFinite(n)) return "–";
  const v = n * 100;
  return `${v > 0 ? "+" : ""}${Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)}%`;
}

export const bps = (b: number) => `${(b / 100).toFixed(b % 100 === 0 ? 0 : b % 10 === 0 ? 1 : 2)}%`;

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function ago(ts: number, now = Date.now() / 1000): string {
  const s = Math.max(0, Math.floor(now - ts));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export const fromWei = (wei: string | bigint) => Number(BigInt(wei)) / 1e18;

const usdCompact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });
const usdSmall = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

/** Dollars when the ETH price is known ($1.2M, $840.50), otherwise ETH. */
export function money(ethAmount: number, ethUsd: number | null | undefined): string {
  if (!Number.isFinite(ethAmount)) return "–";
  if (!ethUsd) return `${eth(ethAmount, ethAmount >= 1 ? 2 : 4)} ETH`;
  const v = ethAmount * ethUsd;
  if (v !== 0 && Math.abs(v) < 0.01) return "<$0.01";
  return Math.abs(v) >= 1000 ? usdCompact.format(v) : usdSmall.format(v);
}

export const compactNum = (n: number) => (Number.isFinite(n) ? compact.format(n) : "–");

/** The creator fee in one figure; both sides are shown only for a coin launched with different buy and sell rates. */
export const creatorFee = (buyBps: number, sellBps: number) => (buyBps === sellBps ? bps(buyBps) : `${bps(buyBps)} buy · ${bps(sellBps)} sell`);
