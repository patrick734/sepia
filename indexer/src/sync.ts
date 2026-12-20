import { EventEmitter } from "node:events";
import type { DatabaseSync } from "node:sqlite";
import { createPublicClient, fallback, http, parseEventLogs, type Log, type PublicClient } from "viem";
import { launchpadAbi } from "./abi.ts";
import { getCursor, openingBuyRow, saveTrade, setCursor, tx, type TradeRow } from "./db.ts";
import type { Env } from "./env.ts";
import { priceFromSqrt, priceFromTick, weiToEth } from "./price.ts";

export type Feed = EventEmitter<{ trade: [TradeRow & { symbol: string }]; launch: [{ token: string }] }>;

const CAP_RESET_MS = 15 * 60_000;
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
  // Blocks per log request. A refusal halves it and caps it below the refused size for a while, so an RPC with a
  // smaller limit is not asked again every round; a one-off refusal is forgotten after CAP_RESET_MS.
  let batch = env.BATCH_BLOCKS;
  let cap = env.BATCH_BLOCKS;
  let cappedAt = 0;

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
          cap = batch;
          cappedAt = Date.now();
          console.warn(`log request refused, trying ${batch} blocks at a time:`, short(e));
          continue;
        }
        throw e;
      }
      await store(db, client, logs, to, feed);
      if (cap < env.BATCH_BLOCKS && Date.now() - cappedAt > CAP_RESET_MS) cap = env.BATCH_BLOCKS;
      if (batch < cap) batch = batch * 2n < cap ? batch * 2n : cap;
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
        if (r.changes) {
          newCoins.push(token);
          const open = openingBuyRow({
            token,
            creator: a.creator.toLowerCase(),
            launched_block: Number(l.blockNumber),
            launched_at: ts,
            launch_tx: l.transactionHash,
            dev_buy_eth: a.devBuyEth.toString(),
            dev_buy_tokens: a.devBuyTokens.toString(),
            platform_bps: a.platformBps,
            start_tick: a.startTick,
          });
          if (open && saveTrade(db, open)) newTrades.push({ ...open, symbol: a.symbol });
        }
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
        if (saveTrade(db, row)) {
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
