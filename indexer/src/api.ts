import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { getCursor, type CoinRow, type TradeRow } from "./db.ts";
import type { Env } from "./env.ts";
import { candles, mcapEth } from "./price.ts";
import type { Feed } from "./sync.ts";

const DAY = 86_400;
const ADDR = /^0x[0-9a-f]{40}$/;
const SORTS = {
  new: "c.launched_at DESC",
  mcap: "c.last_price DESC",
  volume: "volume_24h DESC",
  active: "c.last_trade_at DESC",
} as const;
const TIMEFRAMES = new Set([60, 300, 900, 3600, 14400, 86400]);

type CoinOut = ReturnType<typeof coinOut>;

function coinOut(r: CoinRow & { volume_24h: number; trades_24h: number; price_24h_ago: number }) {
  return {
    token: r.token,
    creator: r.creator,
    name: r.name,
    symbol: r.symbol,
    image: r.image,
    description: r.description,
    buyTaxBps: r.buy_tax_bps,
    sellTaxBps: r.sell_tax_bps,
    platformBps: r.platform_bps,
    snipeBps: r.snipe_bps,
    snipeWindow: r.snipe_window,
    poolId: r.pool_id,
    launchedAt: r.launched_at,
    launchTx: r.launch_tx,
    devBuyEth: r.dev_buy_eth,
    devBuyTokens: r.dev_buy_tokens,
    price: r.last_price,
    mcapEth: mcapEth(r.last_price),
    launchMcapEth: mcapEth(r.launch_price),
    change24h: r.price_24h_ago > 0 ? r.last_price / r.price_24h_ago - 1 : 0,
    volume24h: r.volume_24h,
    trades24h: r.trades_24h,
    volumeTotal: r.volume_eth,
    trades: r.trades,
    lastTradeAt: r.last_trade_at,
  };
}

function tradeOut(r: TradeRow & { symbol?: string }) {
  return {
    id: r.id,
    token: r.token,
    symbol: r.symbol,
    ts: r.ts,
    tx: r.tx,
    trader: r.trader,
    side: r.is_buy ? "buy" : "sell",
    eth: r.eth,
    ethWei: r.eth_wei,
    tokens: r.tokens,
    platformFee: r.platform_fee,
    creatorFee: r.creator_fee,
    price: r.price,
    mcapEth: mcapEth(r.price),
  };
}

const COIN_SELECT = `SELECT c.*,
  (SELECT COALESCE(SUM(eth), 0) FROM trades t WHERE t.token = c.token AND t.ts >= $since) AS volume_24h,
  (SELECT COUNT(*) FROM trades t WHERE t.token = c.token AND t.ts >= $since) AS trades_24h,
  COALESCE((SELECT price FROM trades t WHERE t.token = c.token AND t.ts < $since ORDER BY t.ts DESC LIMIT 1),
    c.launch_price) AS price_24h_ago
  FROM coins c`;

export function startApi(env: Env, db: DatabaseSync, feed: Feed) {
  const now = () => Math.floor(Date.now() / 1000);

  const routes: [RegExp, (m: RegExpMatchArray, q: URLSearchParams) => unknown][] = [
    [/^\/health$/, () => ({ ok: true, cursor: getCursor(db)?.toString() ?? null })],

    [
      /^\/coins$/,
      (_m, q) => {
        const sort = (q.get("sort") ?? "new") as keyof typeof SORTS;
        if (!(sort in SORTS)) throw new HttpError(400, "sort must be new, mcap, volume or active");
        const where: string[] = [];
        const params: Record<string, string | number> = { $since: now() - DAY, $limit: int(q, "limit", 50, 1, 200), $offset: int(q, "offset", 0, 0, 1e6) };
        const search = q.get("q")?.trim();
        if (search) {
          where.push("(c.name LIKE $q OR c.symbol LIKE $q OR c.token = $exact)");
          params.$q = `%${search.replace(/[%_]/g, "")}%`;
          params.$exact = search.toLowerCase();
        }
        const creator = q.get("creator")?.toLowerCase();
        if (creator) {
          if (!ADDR.test(creator)) throw new HttpError(400, "bad creator address");
          where.push("c.creator = $creator");
          params.$creator = creator;
        }
        const sql = `${COIN_SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
          ORDER BY ${SORTS[sort]} LIMIT $limit OFFSET $offset`;
        return (db.prepare(sql).all(params) as Parameters<typeof coinOut>[0][]).map(coinOut);
      },
    ],

    [
      /^\/coins\/(0x[0-9a-fA-F]{40})$/,
      (m) => {
        const row = db.prepare(`${COIN_SELECT} WHERE c.token = $token`).get({ $since: now() - DAY, $token: m[1]!.toLowerCase() });
        if (!row) throw new HttpError(404, "coin not found");
        return coinOut(row as Parameters<typeof coinOut>[0]);
      },
    ],

    [
      /^\/coins\/(0x[0-9a-fA-F]{40})\/trades$/,
      (m, q) => {
        const rows = db
          .prepare("SELECT * FROM trades WHERE token = $token AND ts <= $before ORDER BY ts DESC, id DESC LIMIT $limit")
          .all({ $token: m[1]!.toLowerCase(), $before: int(q, "before", now() + 60, 0, 1e12), $limit: int(q, "limit", 50, 1, 500) });
        return (rows as TradeRow[]).map(tradeOut);
      },
    ],

    [
      /^\/coins\/(0x[0-9a-fA-F]{40})\/candles$/,
      (m, q) => {
        const tf = int(q, "tf", 60, 60, 86400);
        if (!TIMEFRAMES.has(tf)) throw new HttpError(400, "tf must be 60, 300, 900, 3600, 14400 or 86400");
        const token = m[1]!.toLowerCase();
        const coin = db.prepare("SELECT launch_price, launched_at FROM coins WHERE token = ?").get(token) as
          | { launch_price: number; launched_at: number }
          | undefined;
        if (!coin) throw new HttpError(404, "coin not found");
        const since = now() - tf * int(q, "limit", 500, 1, 2000);
        const prev = db.prepare("SELECT price FROM trades WHERE token = ? AND ts < ? ORDER BY ts DESC LIMIT 1").get(token, since) as
          | { price: number }
          | undefined;
        const rows = db.prepare("SELECT ts, price, eth FROM trades WHERE token = ? AND ts >= ? ORDER BY ts, id").all(token, since) as {
          ts: number;
          price: number;
          eth: number;
        }[];
        return candles(rows, tf, prev?.price ?? coin.launch_price);
      },
    ],

    [
      /^\/trades$/,
      (_m, q) => {
        const rows = db
          .prepare(`SELECT t.*, c.symbol FROM trades t JOIN coins c ON c.token = t.token ORDER BY t.ts DESC, t.id DESC LIMIT $limit`)
          .all({ $limit: int(q, "limit", 50, 1, 200) });
        return (rows as (TradeRow & { symbol: string })[]).map(tradeOut);
      },
    ],

    [
      /^\/traders\/(0x[0-9a-fA-F]{40})\/trades$/,
      (m, q) => {
        const rows = db
          .prepare(`SELECT t.*, c.symbol FROM trades t JOIN coins c ON c.token = t.token WHERE t.trader = $who
            ORDER BY t.ts DESC LIMIT $limit`)
          .all({ $who: m[1]!.toLowerCase(), $limit: int(q, "limit", 50, 1, 200) });
        return (rows as (TradeRow & { symbol: string })[]).map(tradeOut);
      },
    ],
  ];

  const server = createServer((req, res) => {
    cors(env, req, res);
    if (req.method === "OPTIONS") return void res.writeHead(204).end();
    if (req.method !== "GET") return send(res, 405, { error: "GET only" });
    const url = new URL(req.url ?? "/", "http://x");

    if (url.pathname === "/events") return events(req, res, feed, db);

    for (const [re, handler] of routes) {
      const m = url.pathname.match(re);
      if (!m) continue;
      try {
        return send(res, 200, handler(m, url.searchParams));
      } catch (e) {
        if (e instanceof HttpError) return send(res, e.status, { error: e.message });
        console.error("api error:", e);
        return send(res, 500, { error: "internal error" });
      }
    }
    send(res, 404, { error: "not found" });
  });
  server.listen(env.PORT, env.HOST, () => console.log(`api on ${env.HOST}:${env.PORT}`));
  return server;
}

/** Server-sent events: `launch` with the new coin, `trade` with each new trade. */
function events(req: IncomingMessage, res: ServerResponse, feed: Feed, db: DatabaseSync) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  res.write("retry: 3000\n\n");
  const onTrade = (t: Parameters<typeof tradeOut>[0]) => res.write(`event: trade\ndata: ${JSON.stringify(tradeOut(t))}\n\n`);
  const onLaunch = ({ token }: { token: string }) => {
    const row = db.prepare(`${COIN_SELECT} WHERE c.token = $token`).get({ $since: Math.floor(Date.now() / 1000) - DAY, $token: token });
    if (row) res.write(`event: launch\ndata: ${JSON.stringify(coinOut(row as Parameters<typeof coinOut>[0]))}\n\n`);
  };
  const ping = setInterval(() => res.write(": ping\n\n"), 20_000);
  feed.on("trade", onTrade);
  feed.on("launch", onLaunch);
  req.on("close", () => {
    clearInterval(ping);
    feed.off("trade", onTrade);
    feed.off("launch", onLaunch);
  });
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function int(q: URLSearchParams, key: string, dflt: number, min: number, max: number) {
  const raw = q.get(key);
  if (raw === null) return dflt;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${key} must be a whole number from ${min} to ${max}`);
  return n;
}

function cors(env: Env, req: IncomingMessage, res: ServerResponse) {
  const origin = req.headers.origin;
  if (env.CORS_ORIGINS.includes("*")) res.setHeader("Access-Control-Allow-Origin", "*");
  else if (origin && env.CORS_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(body));
}

export type { CoinOut };
