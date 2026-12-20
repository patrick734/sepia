import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { priceAfterOpeningBuy, weiToEth } from "./price.ts";

export type CoinRow = {
  token: string;
  creator: string;
  name: string;
  symbol: string;
  image: string;
  description: string;
  buy_tax_bps: number;
  sell_tax_bps: number;
  platform_bps: number;
  snipe_bps: number;
  snipe_window: number;
  start_tick: number;
  pool_id: string;
  launched_block: number;
  launched_at: number;
  launch_tx: string;
  dev_buy_eth: string;
  dev_buy_tokens: string;
  last_price: number;
  launch_price: number;
  volume_eth: number;
  trades: number;
  last_trade_at: number;
};

export type TradeRow = {
  id: string;
  token: string;
  block: number;
  ts: number;
  tx: string;
  trader: string;
  is_buy: number;
  eth: number;
  eth_wei: string;
  tokens: string;
  platform_fee: string;
  creator_fee: string;
  price: number;
};

export function openDb(path: string): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS coins (
      token TEXT PRIMARY KEY, creator TEXT NOT NULL, name TEXT NOT NULL, symbol TEXT NOT NULL,
      image TEXT NOT NULL, description TEXT NOT NULL,
      buy_tax_bps INTEGER NOT NULL, sell_tax_bps INTEGER NOT NULL, platform_bps INTEGER NOT NULL,
      snipe_bps INTEGER NOT NULL, snipe_window INTEGER NOT NULL, start_tick INTEGER NOT NULL,
      pool_id TEXT NOT NULL, launched_block INTEGER NOT NULL, launched_at INTEGER NOT NULL, launch_tx TEXT NOT NULL,
      dev_buy_eth TEXT NOT NULL, dev_buy_tokens TEXT NOT NULL,
      last_price REAL NOT NULL, launch_price REAL NOT NULL,
      volume_eth REAL NOT NULL DEFAULT 0, trades INTEGER NOT NULL DEFAULT 0, last_trade_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS coins_launched ON coins (launched_at DESC);
    CREATE INDEX IF NOT EXISTS coins_creator ON coins (creator);
    CREATE TABLE IF NOT EXISTS trades (
      id TEXT PRIMARY KEY, token TEXT NOT NULL, block INTEGER NOT NULL, ts INTEGER NOT NULL, tx TEXT NOT NULL,
      trader TEXT NOT NULL, is_buy INTEGER NOT NULL, eth REAL NOT NULL, eth_wei TEXT NOT NULL, tokens TEXT NOT NULL,
      platform_fee TEXT NOT NULL, creator_fee TEXT NOT NULL, price REAL NOT NULL
    );
    CREATE INDEX IF NOT EXISTS trades_token_ts ON trades (token, ts);
    CREATE INDEX IF NOT EXISTS trades_ts ON trades (ts DESC);
    CREATE INDEX IF NOT EXISTS trades_trader ON trades (trader);
    CREATE TABLE IF NOT EXISTS images (hash TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes BLOB NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS uploads (
      id TEXT PRIMARY KEY, image TEXT, x TEXT, telegram TEXT, website TEXT, created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS coins_image ON coins (image);
  `);
  return db;
}

/** The creator's opening buy happens inside the launch transaction, which emits no Trade event for it, so it is
 *  stored as the coin's first trade, with the id `<launch tx>:open`. */
export function openingBuyRow(c: {
  token: string; creator: string; launched_block: number; launched_at: number; launch_tx: string;
  dev_buy_eth: string; dev_buy_tokens: string; platform_bps: number; start_tick: number;
}): TradeRow | null {
  const wei = BigInt(c.dev_buy_eth);
  if (wei === 0n) return null;
  return {
    id: `${c.launch_tx}:open`,
    token: c.token,
    block: c.launched_block,
    ts: c.launched_at,
    tx: c.launch_tx,
    trader: c.creator,
    is_buy: 1,
    eth: weiToEth(wei),
    eth_wei: wei.toString(),
    tokens: c.dev_buy_tokens,
    platform_fee: ((wei * BigInt(c.platform_bps)) / 10_000n).toString(),
    creator_fee: "0",
    price: priceAfterOpeningBuy(c.start_tick, BigInt(c.dev_buy_tokens)),
  };
}

/** Stores a trade and updates its coin's totals. Returns false if the trade was already stored.
 *  Trades arrive in chain order, so each sets the coin's price; an opening buy stored late (`late`) only sets it
 *  while the coin has no other trades. */
export function saveTrade(db: DatabaseSync, row: TradeRow, late = false): boolean {
  const r = db
    .prepare(`INSERT OR IGNORE INTO trades VALUES (
      $id, $token, $block, $ts, $tx, $trader, $isBuy, $eth, $ethWei, $tokens, $pf, $cf, $price)`)
    .run({
      $id: row.id, $token: row.token, $block: row.block, $ts: row.ts, $tx: row.tx, $trader: row.trader,
      $isBuy: row.is_buy, $eth: row.eth, $ethWei: row.eth_wei, $tokens: row.tokens, $pf: row.platform_fee,
      $cf: row.creator_fee, $price: row.price,
    });
  if (!r.changes) return false;
  db.prepare(`UPDATE coins SET volume_eth = volume_eth + $eth, trades = trades + 1,
      last_price = CASE WHEN $late = 0 OR trades = 0 THEN $price ELSE last_price END,
      last_trade_at = MAX(last_trade_at, $ts) WHERE token = $token`).run({ $eth: row.eth, $ts: row.ts, $price: row.price, $token: row.token, $late: late ? 1 : 0 });
  return true;
}

/** Adds the opening buy as a trade for coins indexed before opening buys were stored as trades. */
export function backfillOpeningBuys(db: DatabaseSync): number {
  const rows = db
    .prepare(`SELECT * FROM coins WHERE dev_buy_eth != '0'
      AND NOT EXISTS (SELECT 1 FROM trades t WHERE t.id = coins.launch_tx || ':open')`)
    .all() as unknown as Parameters<typeof openingBuyRow>[0][];
  let n = 0;
  tx(db, () => {
    for (const c of rows) {
      const row = openingBuyRow(c);
      if (row && saveTrade(db, row, true)) n++;
    }
  });
  return n;
}

export function getCursor(db: DatabaseSync): bigint | undefined {
  const row = db.prepare("SELECT value FROM meta WHERE key = 'cursor'").get() as { value: string } | undefined;
  return row ? BigInt(row.value) : undefined;
}

export function setCursor(db: DatabaseSync, block: bigint) {
  db.prepare("INSERT INTO meta (key, value) VALUES ('cursor', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(
    block.toString(),
  );
}

/** Runs `fn` in one transaction so a batch of blocks is stored all together or not at all. */
export function tx<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
