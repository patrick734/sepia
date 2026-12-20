import { test } from "node:test";
import assert from "node:assert/strict";
import { candles, mcapEth, priceFromSqrt, priceFromTick } from "../src/price.ts";

test("tick 203000 is about a 1.5 ETH market cap", () => {
  const m = mcapEth(priceFromTick(203_000));
  assert.ok(m > 1.5 && m < 1.56, String(m));
});

test("sqrt price and tick agree", () => {
  // sqrtPriceX96 at tick 203000, from TickMath on the fork
  const sqrt = BigInt(Math.round(Math.sqrt(Math.pow(1.0001, 203_000)) * 2 ** 96));
  const a = priceFromSqrt(sqrt);
  const b = priceFromTick(203_000);
  assert.ok(Math.abs(a / b - 1) < 1e-9);
});

test("candles bucket trades and open at the previous close", () => {
  const c = candles(
    [
      { ts: 60, price: 2, eth: 1 },
      { ts: 90, price: 3, eth: 1 },
      { ts: 130, price: 1, eth: 2 },
    ],
    60,
    1.5,
  );
  assert.deepEqual(c, [
    { t: 60, o: 1.5, h: 3, l: 1.5, c: 3, v: 2 },
    { t: 120, o: 3, h: 3, l: 1, c: 1, v: 2 },
  ]);
});
