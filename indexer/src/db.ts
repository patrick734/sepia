import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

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
