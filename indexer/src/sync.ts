import { EventEmitter } from "node:events";
import type { DatabaseSync } from "node:sqlite";
import { createPublicClient, fallback, http, parseEventLogs, type Log, type PublicClient } from "viem";
import { launchpadAbi } from "./abi.ts";
import { getCursor, setCursor, tx, type TradeRow } from "./db.ts";
import type { Env } from "./env.ts";
import { priceFromSqrt, priceFromTick, weiToEth } from "./price.ts";

export type Feed = EventEmitter<{ trade: [TradeRow & { symbol: string }]; launch: [{ token: string }] }>;

const EVENTS = ["Launched", "Trade", "TaxesLowered", "CreatorChanged"] as const;

export function makeClient(env: Env): PublicClient {
  return createPublicClient({
    transport: fallback(env.RPC_URL.map((u) => http(u, { batch: true, retryCount: 2 }))),
  }) as PublicClient;
}

/** Follows the chain and stores Sepia events. Never stops on its own; errors are logged and retried. */
export async function follow(env: Env, db: DatabaseSync, client: PublicClient, feed: Feed, signal: AbortSignal) {
  const chainId = await client.getChainId();
  if (chainId !== env.CHAIN_ID) throw new Error(`RPC is on chain ${chainId}, expected ${env.CHAIN_ID}`);
  let batch = env.BATCH_BLOCKS;

  while (!signal.aborted) {
    try {
      const cursor = getCursor(db) ?? env.START_BLOCK - 1n;
      const head = (await client.getBlockNumber()) - env.CONFIRMATIONS;
      if (head <= cursor) {
        await sleep(env.POLL_MS, signal);
        continue;
      }
      const to = cursor + batch < head ? cursor + batch : head;
      let logs: Log[];
      try {
        logs = await client.getLogs({ address: env.LAUNCHPAD, fromBlock: cursor + 1n, toBlock: to });
      } catch (e) {
        if (batch > 1n) {
          batch = batch / 2n;
          console.warn(`log request refused, trying ${batch} blocks at a time:`, short(e));
          continue;
        }
        throw e;
      }
      await store(db, client, logs, to, feed);
      if (to === head) await sleep(env.POLL_MS, signal);
    } catch (e) {
      if (signal.aborted) break;
      console.error("sync error, retrying:", short(e));
      await sleep(Math.max(env.POLL_MS, 3000), signal);
    }
  }
}

export async function store(db: DatabaseSync, client: PublicClient, raw: Log[], to: bigint, feed?: Feed) {
  const logs = parseEventLogs({ abi: launchpadAbi, logs: raw }).filter((l) =>
    (EVENTS as readonly string[]).includes(l.eventName),
  );

  // Block times and trade senders, fetched once per block / transaction.
  const blocks = [...new Set(logs.map((l) => l.blockNumber))];
  const times = new Map<bigint, number>();
  await Promise.all(
    blocks.map(async (b) => times.set(b, Number((await client.getBlock({ blockNumber: b })).timestamp))),
  );
  const tradeTxs = [...new Set(logs.filter((l) => l.eventName === "Trade").map((l) => l.transactionHash))];
  const from = new Map<string, string>();
  await Promise.all(
    tradeTxs.map(async (h) => from.set(h, (await client.getTransaction({ hash: h })).from.toLowerCase())),
  );

  const newTrades: (TradeRow & { symbol: string })[] = [];
  const newCoins: string[] = [];

  tx(db, () => {
    const insertCoin = db.prepare(`INSERT OR IGNORE INTO coins VALUES (
      $token, $creator, $name, $symbol, $image, $description, $buy, $sell, $platform, $snipe, $window, $tick,
      $pool, $block, $ts, $tx, $devEth, $devTokens, $price, $price, 0, 0, $ts)`);
    const insertTrade = db.prepare(`INSERT OR IGNORE INTO trades VALUES (
      $id, $token, $block, $ts, $tx, $trader, $isBuy, $eth, $ethWei, $tokens, $pf, $cf, $price)`);
    const bump = db.prepare(`UPDATE coins SET last_price = $price, volume_eth = volume_eth + $eth,
      trades = trades + 1, last_trade_at = $ts WHERE token = $token`);
    const taxes = db.prepare("UPDATE coins SET buy_tax_bps = $buy, sell_tax_bps = $sell WHERE token = $token");
    const creator = db.prepare("UPDATE coins SET creator = $to WHERE token = $token");
    const symbolOf = db.prepare("SELECT symbol FROM coins WHERE token = ?");

    for (const l of logs) {
      const ts = times.get(l.blockNumber)!;
      if (l.eventName === "Launched") {
        const a = l.args;
        const token = a.token.toLowerCase();
        const r = insertCoin.run({
          $token: token,
          $creator: a.creator.toLowerCase(),
          $name: a.name,
          $symbol: a.symbol,
          $image: a.image,
          $description: a.description,
          $buy: a.buyTaxBps,
          $sell: a.sellTaxBps,
          $platform: a.platformBps,
          $snipe: a.snipeBps,
          $window: a.snipeWindow,
          $tick: a.startTick,
          $pool: a.poolId,
          $block: Number(l.blockNumber),
          $ts: ts,
          $tx: l.transactionHash,
          $devEth: a.devBuyEth.toString(),
          $devTokens: a.devBuyTokens.toString(),
          $price: priceFromTick(a.startTick),
        });
        if (r.changes) newCoins.push(token);
      } else if (l.eventName === "Trade") {
        const a = l.args;
        const token = a.token.toLowerCase();
        const row: TradeRow = {
          id: `${l.transactionHash}:${l.logIndex}`,
          token,
          block: Number(l.blockNumber),
          ts,
          tx: l.transactionHash,
          trader: from.get(l.transactionHash)!,
          is_buy: a.isBuy ? 1 : 0,
          eth: weiToEth(a.ethAmount),
          eth_wei: a.ethAmount.toString(),
          tokens: a.tokenAmount.toString(),
          platform_fee: a.platformFee.toString(),
          creator_fee: a.creatorFee.toString(),
          price: priceFromSqrt(a.sqrtPriceX96),
        };
        const r = insertTrade.run({
          $id: row.id,
          $token: token,
          $block: row.block,
          $ts: ts,
          $tx: row.tx,
          $trader: row.trader,
          $isBuy: row.is_buy,
          $eth: row.eth,
          $ethWei: row.eth_wei,
          $tokens: row.tokens,
          $pf: row.platform_fee,
          $cf: row.creator_fee,
          $price: row.price,
        });
        if (r.changes) {
          bump.run({ $price: row.price, $eth: row.eth, $ts: ts, $token: token });
          const s = symbolOf.get(token) as { symbol: string } | undefined;
          newTrades.push({ ...row, symbol: s?.symbol ?? "?" });
        }
      } else if (l.eventName === "TaxesLowered") {
        taxes.run({ $buy: l.args.buyTaxBps, $sell: l.args.sellTaxBps, $token: l.args.token.toLowerCase() });
      } else if (l.eventName === "CreatorChanged") {
        creator.run({ $to: l.args.to.toLowerCase(), $token: l.args.token.toLowerCase() });
      }
    }
    setCursor(db, to);
  });

  for (const token of newCoins) feed?.emit("launch", { token });
  for (const t of newTrades) feed?.emit("trade", t);
  return { coins: newCoins.length, trades: newTrades.length };
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), resolve()), { once: true });
  });
}

const short = (e: unknown) => (e instanceof Error ? e.message.split("\n")[0] : String(e));
