import assert from "node:assert/strict";
import { test } from "node:test";
import { loadEnv } from "../src/env.ts";
import { HttpError } from "../src/http-error.ts";
import { readCandles, readPools, startMarket } from "../src/market.ts";
import { NATIVE, readSwapRequest, startSwaps } from "../src/swap.ts";

const WETH = "0x4200000000000000000000000000000000000006";
const COIN = "0x1111111111111111111111111111111111111111";
const HOLDER = "0x0000000000001ff3684f28c67538d4d072c22734";
const TAKER = "0x2222222222222222222222222222222222222222";
const FEE_TO = "0x3333333333333333333333333333333333333333";

const env = (extra: Record<string, string> = {}) =>
  loadEnv({ RPC_URL: "http://x", LAUNCHPAD: "0x9f4F9CB67a9145e028de9ab9b4aE170fCfafe8CC", START_BLOCK: "1", ...extra });

const poolsJson = {
  data: [
    {
      id: "ink_0xabc",
      type: "pool",
      attributes: {
        address: "0xABCDEFabcdefABCDEFabcdefABCDEFabcdefABCD",
        name: "BLOT / WETH 1%",
        base_token_price_usd: "0.0000123",
        base_token_price_native_currency: "0.000000004",
        fdv_usd: "12300",
        market_cap_usd: null,
        reserve_in_usd: "5400.5",
        pool_created_at: "2026-12-20T10:00:00Z",
        price_change_percentage: { m5: "1.5", h1: "-3", h6: "10", h24: "250" },
        volume_usd: { m5: "10", h1: "200", h6: "900", h24: "4000" },
        transactions: { h24: { buys: 40, sells: 12 } },
      },
      relationships: {
        base_token: { data: { id: `ink_${COIN}`, type: "token" } },
        quote_token: { data: { id: `ink_${WETH}`, type: "token" } },
        dex: { data: { id: "uniswap-v4-ink", type: "dex" } },
      },
    },
    {
      id: "ink_0xdef",
      type: "pool",
      attributes: { address: "0x000000000000000000000000000000000000dEaD", name: "WETH / ZED" },
      relationships: {
        base_token: { data: { id: `ink_${WETH}`, type: "token" } },
        quote_token: { data: { id: "ink_0x4444444444444444444444444444444444444444", type: "token" } },
        dex: { data: { id: "velodrome", type: "dex" } },
      },
    },
  ],
  included: [
    { id: `ink_${COIN}`, type: "token", attributes: { address: COIN, name: "Blot", symbol: "BLOT", image_url: "https://assets.example/blot.png" } },
    { id: `ink_${WETH}`, type: "token", attributes: { address: WETH, name: "Wrapped Ether", symbol: "WETH", image_url: "missing.png" } },
    { id: "uniswap-v4-ink", type: "dex", attributes: { name: "Uniswap V4 (Ink)" } },
  ],
};

test("pools are read with their tokens, DEX and figures", () => {
  const [p, q] = readPools(poolsJson, WETH);
  assert.equal(p!.address, "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd");
  assert.equal(p!.dex, "Uniswap V4 (Ink)");
  assert.equal(p!.base.symbol, "BLOT");
  assert.equal(p!.base.image, "https://assets.example/blot.png");
  assert.equal(p!.quote.image, null, "placeholder and non-https pictures are dropped");
  assert.equal(p!.coin.address, COIN);
  assert.equal(p!.priceUsd, 0.0000123);
  assert.equal(p!.mcapUsd, null);
  assert.equal(p!.change.h24, 2.5);
  assert.deepEqual(p!.txns24h, { buys: 40, sells: 12 });
  assert.equal(p!.createdAt, Date.parse("2026-12-20T10:00:00Z") / 1000);
  assert.equal(q!.coin.address, "0x4444444444444444444444444444444444444444", "a pair based on WETH trades its other token");
  assert.equal(q!.dex, "velodrome", "unknown DEX falls back to its id");
});

test("candles come back oldest first", () => {
  const c = readCandles({ data: { attributes: { ohlcv_list: [[200, 2, 3, 1, 2.5, 10], [100, 1, 2, 0.5, 2, 5], [300, "x", 1, 1, 1, 1]] } } });
  assert.deepEqual(c.map((x) => x.t), [100, 200]);
});

test("market answers are cached and served stale when the API fails", async () => {
  let calls = 0;
  let fail = false;
  const fetcher = (async () => {
    calls++;
    if (fail) throw new Error("down");
    return new Response(JSON.stringify(poolsJson));
  }) as typeof fetch;
  const m = startMarket(env({ MARKET_CALLS_PER_MIN: "2" }), fetcher);
  assert.equal((await m.list("trending", 1)).length, 2);
  await m.list("trending", 1);
  assert.equal(calls, 1, "second read is cached");
  await assert.rejects(m.list("new", 1).then(() => m.list("top", 1)), (e: HttpError) => e.status === 503, "over the per-minute limit");
  fail = true;
  const m2 = startMarket(env(), fetcher);
  await assert.rejects(m2.list("trending", 1), (e: HttpError) => e.status === 502);
});

test("swap requests are checked", () => {
  const q = (o: Record<string, string>) => new URLSearchParams(o);
  assert.deepEqual(readSwapRequest(q({ side: "buy", token: COIN, amount: "1000" }), false), { side: "buy", token: COIN, amount: "1000", taker: null, slippageBps: 100 });
  assert.throws(() => readSwapRequest(q({ side: "buy", token: COIN, amount: "0" }), false), HttpError);
  assert.throws(() => readSwapRequest(q({ side: "buy", token: COIN, amount: "1.5" }), false), HttpError);
  assert.throws(() => readSwapRequest(q({ side: "short", token: COIN, amount: "1" }), false), HttpError);
  assert.throws(() => readSwapRequest(q({ side: "sell", token: COIN, amount: "1" }), true), HttpError, "quotes need a taker");
});

function zeroX(answer: (url: URL) => unknown) {
  const seen: URL[] = [];
  const fetcher = (async (u: string | URL, init?: RequestInit) => {
    const url = new URL(String(u));
    seen.push(url);
    assert.equal((init?.headers as Record<string, string>)["0x-api-key"], "k");
    return new Response(JSON.stringify(answer(url)));
  }) as typeof fetch;
  return { seen, swaps: startSwaps(env({ ZEROX_API_KEY: "k", SWAP_FEE_RECIPIENT: FEE_TO, SWAP_FEE_BPS: "100" }), null, fetcher) };
}

const quoteAnswer = (to: string, value: string, spender: string | null = null) => ({
  liquidityAvailable: true,
  sellAmount: "1000",
  buyAmount: "5000",
  minBuyAmount: "4950",
  fees: { integratorFee: { amount: "10", token: NATIVE }, zeroExFee: null },
  route: { fills: [{ source: "Velodrome_V2", proportionBps: "6000" }, { source: "Uniswap_V4", proportionBps: "4000" }] },
  issues: { allowance: spender ? { spender, actual: "0" } : null },
  transaction: { to, data: "0xdeadbeef", value, gas: "200000" },
});

test("every swap carries the protocol fee in ETH", async () => {
  const { seen, swaps } = zeroX(() => quoteAnswer(HOLDER, "1000"));
  const r = await swaps.quote({ side: "buy", token: COIN, amount: "1000", taker: TAKER, slippageBps: 100 });
  const p = seen[0]!.searchParams;
  assert.equal(seen[0]!.pathname, "/swap/allowance-holder/quote");
  assert.equal(p.get("sellToken"), NATIVE);
  assert.equal(p.get("buyToken"), COIN);
  assert.equal(p.get("swapFeeRecipient"), FEE_TO);
  assert.equal(p.get("swapFeeBps"), "100");
  assert.equal(p.get("swapFeeToken"), NATIVE);
  assert.equal(p.get("chainId"), "57073");
  assert.ok(r.liquidityAvailable && r.tx);
  assert.equal(r.feeWei, "10");
  assert.deepEqual(r.sources.map((s) => s.source), ["Velodrome_V2", "Uniswap_V4"]);

  const sell = zeroX(() => quoteAnswer(HOLDER, "0", HOLDER));
  const s = await sell.swaps.quote({ side: "sell", token: COIN, amount: "1000", taker: TAKER, slippageBps: 100 });
  assert.equal(sell.seen[0]!.searchParams.get("buyToken"), NATIVE);
  assert.equal(sell.seen[0]!.searchParams.get("swapFeeToken"), NATIVE);
  assert.ok(s.liquidityAvailable && s.approve?.spender === HOLDER);
});

test("answers pointing anywhere but the AllowanceHolder are refused", async () => {
  const bad = "0x5555555555555555555555555555555555555555";
  const req = { side: "buy" as const, token: COIN, amount: "1000", taker: TAKER, slippageBps: 100 };
  await assert.rejects(zeroX(() => quoteAnswer(bad, "1000")).swaps.quote(req), (e: HttpError) => e.status === 502);
  await assert.rejects(zeroX(() => quoteAnswer(HOLDER, "999999")).swaps.quote(req), (e: HttpError) => e.status === 502, "wrong ETH value");
  await assert.rejects(zeroX(() => quoteAnswer(HOLDER, "0", bad)).swaps.quote({ ...req, side: "sell" }), (e: HttpError) => e.status === 502, "wrong spender");
});

test("trading is off without a 0x key", async () => {
  const s = startSwaps(env(), null);
  assert.equal(s.config().trading, false);
  await assert.rejects(s.price({ side: "buy", token: COIN, amount: "1", taker: null, slippageBps: 100 }), (e: HttpError) => e.status === 404);
});

test("a pair quoted as ETH / COIN shows the coin's side", () => {
  const json = {
    data: [
      {
        id: "ink_x",
        attributes: {
          address: "0x00000000000000000000000000000000000000aa",
          base_token_price_usd: "1500",
          quote_token_price_usd: "0.002",
          quote_token_price_native_currency: "0.0000013",
          fdv_usd: "185000000000",
          price_change_percentage: { h24: "100" },
        },
        relationships: {
          base_token: { data: { id: "ink_0x0000000000000000000000000000000000000000" } },
          quote_token: { data: { id: `ink_${COIN}` } },
          dex: { data: { id: "uniswap-v4-ink" } },
        },
      },
    ],
    included: [{ id: `ink_${COIN}`, type: "token", attributes: { address: COIN, symbol: "BEAST", name: "Beast", image_url: "https://img.example/beast.png" } }],
  };
  const [p] = readPools(json, WETH);
  assert.equal(p!.flipped, true);
  assert.equal(p!.coin.symbol, "BEAST");
  assert.equal(p!.coin.image, "https://img.example/beast.png");
  assert.equal(p!.against.address, "0x0000000000000000000000000000000000000000");
  assert.equal(p!.priceUsd, 0.002, "the coin's price, not ETH's");
  assert.equal(p!.fdvUsd, null, "GeckoTerminal's FDV is ETH's here");
  assert.ok(Math.abs(p!.change.h24! - -0.5) < 1e-12, "ETH doubling against the coin is the coin halving");
});

test("missing pictures come from the explorer on a later read", async () => {
  const { startIcons } = await import("../src/icons.ts");
  const asked: string[] = [];
  const fetcher = (async (u: string | URL) => {
    asked.push(String(u));
    if (String(u).endsWith(COIN)) return new Response(JSON.stringify({ icon_url: "https://img.example/c.png" }));
    return new Response(JSON.stringify({ icon_url: "javascript:alert(1)" }));
  }) as typeof fetch;
  const icons = startIcons(env(), fetcher);
  assert.equal(icons.get(COIN), null, "first read starts the lookup");
  assert.equal(icons.get("0x9999999999999999999999999999999999999999"), null);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(icons.get(COIN), "https://img.example/c.png");
  assert.equal(icons.get("0x9999999999999999999999999999999999999999"), null, "only https or ipfs pictures");
  assert.equal(asked.length, 2, "answers are remembered");
  assert.equal(startIcons(env({ EXPLORER_API_URL: "" }), fetcher).get(COIN), null);
});

test("pool trades are read from the coin's side", async () => {
  const { readTrades } = await import("../src/market.ts");
  const tx = (n: number) => "0x" + String(n).padStart(64, "0");
  const json = {
    data: [
      { attributes: { tx_hash: tx(1), block_timestamp: "2026-12-21T07:00:00Z", tx_from_address: TAKER, from_token_address: "0x0000000000000000000000000000000000000000", to_token_address: COIN, from_token_amount: "0.01", to_token_amount: "5000", price_to_in_usd: "0.003", price_from_in_usd: "1500", volume_in_usd: "15" } },
      { attributes: { tx_hash: tx(2), block_timestamp: "2026-12-21T07:05:00Z", tx_from_address: TAKER, from_token_address: COIN, to_token_address: WETH, from_token_amount: "2000", to_token_amount: "0.004", price_from_in_usd: "0.0029", price_to_in_usd: "1500", volume_in_usd: "6", is_anomalous: true } },
      { attributes: { tx_hash: "bad", block_timestamp: "2026-12-21T07:06:00Z", tx_from_address: TAKER } },
    ],
  };
  const t = readTrades(json, COIN);
  assert.equal(t.length, 2, "malformed rows are dropped");
  assert.equal(t[0]!.side, "sell", "newest first");
  assert.equal(t[0]!.amount, 2000);
  assert.equal(t[0]!.priceUsd, 0.0029);
  assert.equal(t[0]!.odd, true);
  assert.equal(t[1]!.side, "buy");
  assert.equal(t[1]!.amount, 5000);
  assert.equal(t[1]!.usd, 15);
});
