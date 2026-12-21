import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { getCursor, type CoinRow, type TradeRow } from "./db.ts";
import type { Env } from "./env.ts";
import { HttpError } from "./http-error.ts";
import type { Icons } from "./icons.ts";
import { LISTS, POOL_ID, TIMEFRAMES as MARKET_TFS, type List, type Market, type PoolOut } from "./market.ts";
import { candles, mcapEth } from "./price.ts";
import { readSwapRequest, type Swaps } from "./swap.ts";
import type { Feed } from "./sync.ts";
import { getImage, pruneUploads, rateLimiter, saveUpload, UploadError, type UploadIn } from "./uploads.ts";
import type { UsdPrice } from "./usd.ts";

const HOUR = 3_600;
const DAY = 86_400;
const ADDR = /^0x[0-9a-f]{40}$/;
const SORTS = {
  trending: "volume_1h DESC, volume_24h DESC, c.last_trade_at DESC",
  new: "c.launched_at DESC",
  mcap: "c.last_price DESC",
  volume: "volume_24h DESC, c.volume_eth DESC",
  active: "c.last_trade_at DESC",
} as const;
const TIMEFRAMES = new Set([60, 300, 900, 3600, 14400, 86400]);
const SPARK_POINTS = 48;
const MAX_BODY = 1_500_000;

type Row = CoinRow & {
  volume_24h: number;
  volume_1h: number;
  trades_24h: number;
  price_24h_ago: number;
  u_image: string | null;
  u_x: string | null;
  u_telegram: string | null;
  u_website: string | null;
};

type CoinOut = ReturnType<typeof coinOut>;

function coinOut(r: Row, spark?: number[]) {
  return {
    token: r.token,
    creator: r.creator,
    name: r.name,
    symbol: r.symbol,
    image: r.image,
    imageHash: r.u_image,
    links: { x: r.u_x, telegram: r.u_telegram, website: r.u_website },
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
    volume1h: r.volume_1h,
    trades24h: r.trades_24h,
    volumeTotal: r.volume_eth,
    trades: r.trades,
    lastTradeAt: r.last_trade_at,
    spark,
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

/** Coins with their 24h/1h figures and uploaded picture and links. `$hidden` is a JSON array of hidden tokens. */
const COIN_SELECT = `SELECT c.*,
  u.image AS u_image, u.x AS u_x, u.telegram AS u_telegram, u.website AS u_website,
  (SELECT COALESCE(SUM(eth), 0) FROM trades t WHERE t.token = c.token AND t.ts >= $since) AS volume_24h,
  (SELECT COALESCE(SUM(eth), 0) FROM trades t WHERE t.token = c.token AND t.ts >= $hour) AS volume_1h,
  (SELECT COUNT(*) FROM trades t WHERE t.token = c.token AND t.ts >= $since) AS trades_24h,
  COALESCE((SELECT price FROM trades t WHERE t.token = c.token AND t.ts < $since ORDER BY t.ts DESC LIMIT 1),
    c.launch_price) AS price_24h_ago
  FROM coins c LEFT JOIN uploads u ON c.image LIKE 'sepia:%' AND u.id = substr(c.image, 7)
  WHERE c.token NOT IN (SELECT value FROM json_each($hidden))`;

/** Trades newest first in chain order: block, then log index within the block. */
const CHAIN_ORDER_DESC = "block DESC, CAST(substr(id, 68) AS INTEGER) DESC";

const RANGES = { "24h": DAY, "7d": 7 * DAY, "30d": 30 * DAY, all: 0 } as const;

export function startApi(env: Env, db: DatabaseSync, feed: Feed, usd: () => UsdPrice, market: Market, swaps: Swaps, icons: Icons) {
  const now = () => Math.floor(Date.now() / 1000);
  const hidden = JSON.stringify(env.HIDE_TOKENS);
  const coinParams = () => ({ $since: now() - DAY, $hour: now() - HOUR, $hidden: hidden });
  const sparkStmt = db.prepare(`SELECT price FROM trades WHERE token = ? ORDER BY ${CHAIN_ORDER_DESC} LIMIT ${SPARK_POINTS}`);
  const allowUpload = rateLimiter(env.UPLOADS_PER_HOUR);
  const allowSwap = rateLimiter(env.SWAPS_PER_HOUR);
  const ourCoins = db.prepare(`SELECT c.token, c.image, u.image AS hash FROM coins c
    LEFT JOIN uploads u ON c.image LIKE 'sepia:%' AND u.id = substr(c.image, 7)
    WHERE c.token IN (SELECT value FROM json_each(?))`);

  /**
   * Market pools without hidden coins. Each gets the coin's picture: for coins launched here the one their
   * creator gave at launch, otherwise GeckoTerminal's, then the explorer's.
   */
  const marketOut = (pools: PoolOut[]) => {
    const kept = pools.filter((p) => !env.HIDE_TOKENS.includes(p.coin.address));
    const rows = ourCoins.all(JSON.stringify(kept.map((p) => p.coin.address))) as { token: string; image: string; hash: string | null }[];
    const ours = new Map(rows.map((r) => [r.token, r]));
    return kept.map((p) => {
      const own = ours.get(p.coin.address);
      const picture = own ? { image: own.image, hash: own.hash } : { image: p.coin.image ?? icons.get(p.coin.address), hash: null };
      return { ...p, launchpad: !!own, picture };
    });
  };
  const poolId = (raw: string) => {
    const id = raw.toLowerCase();
    if (!POOL_ID.test(id)) throw new HttpError(400, "bad pool address");
    return id;
  };

  /** Market cap after each of the coin's last trades, oldest first, starting from launch when there are few. */
  const spark = (r: Row) => {
    const prices = (sparkStmt.all(r.token) as { price: number }[]).map((p) => p.price).reverse();
    if (prices.length < SPARK_POINTS) prices.unshift(r.launch_price);
    if (prices.length === 1) prices.push(r.last_price);
    return prices.map((p) => Number(mcapEth(p).toPrecision(6)));
  };

  const coinsByToken = (tokens: string[]) => {
    if (!tokens.length) return new Map<string, CoinOut>();
    const rows = db.prepare(`${COIN_SELECT} AND c.token IN (SELECT value FROM json_each($tokens))`).all({ ...coinParams(), $tokens: JSON.stringify(tokens) }) as Row[];
    return new Map(rows.map((r) => [r.token, coinOut(r)]));
  };

  const routes: [RegExp, (m: RegExpMatchArray, q: URLSearchParams, req: IncomingMessage) => unknown][] = [
    [/^\/health$/, () => ({ ok: true, cursor: getCursor(db)?.toString() ?? null, ethUsd: usd()?.usd ?? null })],

    [/^\/price$/, () => usd() ?? { usd: null, at: null }],

    [/^\/terminal$/, () => ({ market: market.enabled, network: env.MARKET_NETWORK, ...swaps.config() })],

    [
      /^\/market\/pools$/,
      async (_m, q) => {
        const list = (q.get("list") ?? "trending") as List;
        if (!(list in LISTS)) throw new HttpError(400, `list must be ${Object.keys(LISTS).join(", ")}`);
        return marketOut(await market.list(list, int(q, "page", 1, 1, 10)));
      },
    ],

    [
      /^\/market\/search$/,
      async (_m, q) => {
        const query = (q.get("q") ?? "").trim().slice(0, 80);
        if (query.length < 2) return [];
        return marketOut(await market.search(query));
      },
    ],

    [/^\/market\/pools\/(0x[0-9a-fA-F]+)$/, async (m) => {
      const [p] = marketOut([await market.pool(poolId(m[1]!))]);
      if (!p) throw new HttpError(404, "pool not found");
      return p;
    }],

    [
      /^\/market\/pools\/(0x[0-9a-fA-F]+)\/trades$/,
      async (m) => {
        const id = poolId(m[1]!);
        const pool = await market.pool(id);
        if (env.HIDE_TOKENS.includes(pool.coin.address)) throw new HttpError(404, "pool not found");
        return market.trades(id, pool.coin.address);
      },
    ],

    [/^\/market\/tokens\/(0x[0-9a-fA-F]{40})\/pools$/, async (m) => marketOut(await market.tokenPools(m[1]!.toLowerCase()))],

    [
      /^\/market\/pools\/(0x[0-9a-fA-F]+)\/candles$/,
      (m, q) => {
        const tf = int(q, "tf", 300, 60, 86400);
        if (!(tf in MARKET_TFS)) throw new HttpError(400, "tf must be 60, 300, 900, 3600, 14400 or 86400");
        const side = q.get("token") ?? "base";
        if (side !== "base" && side !== "quote") throw new HttpError(400, "token must be base or quote");
        return market.candles(poolId(m[1]!), tf, side);
      },
    ],

    [
      /^\/swap\/(price|quote)$/,
      (m, q, req) => {
        if (!allowSwap(visitor(req))) throw new HttpError(429, "Too many swap requests from you this hour. Try again later.");
        const r = readSwapRequest(q, m[1] === "quote");
        return m[1] === "quote" ? swaps.quote(r) : swaps.price(r);
      },
    ],

    [
      /^\/coins$/,
      (_m, q) => {
        const sort = (q.get("sort") ?? "new") as keyof typeof SORTS;
        if (!(sort in SORTS)) throw new HttpError(400, `sort must be ${Object.keys(SORTS).join(", ")}`);
        const where: string[] = [];
        const params: Record<string, string | number> = { ...coinParams(), $limit: int(q, "limit", 50, 1, 200), $offset: int(q, "offset", 0, 0, 1e6) };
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
        const sql = `${COIN_SELECT} ${where.map((w) => `AND ${w}`).join(" ")} ORDER BY ${SORTS[sort]} LIMIT $limit OFFSET $offset`;
        const withSpark = q.get("spark") !== "0";
        return (db.prepare(sql).all(params) as Row[]).map((r) => coinOut(r, withSpark ? spark(r) : undefined));
      },
    ],

    [
      /^\/coins\/(0x[0-9a-fA-F]{40})$/,
      (m) => {
        const row = db.prepare(`${COIN_SELECT} AND c.token = $token`).get({ ...coinParams(), $token: m[1]!.toLowerCase() }) as Row | undefined;
        if (!row) throw new HttpError(404, "coin not found");
        return coinOut(row, spark(row));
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
          .prepare(`SELECT t.*, c.symbol FROM trades t JOIN coins c ON c.token = t.token
            WHERE t.token NOT IN (SELECT value FROM json_each($hidden)) ORDER BY t.ts DESC, t.id DESC LIMIT $limit`)
          .all({ $limit: int(q, "limit", 50, 1, 200), $hidden: hidden });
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

    [
      /^\/stats$/,
      (_m, q) => {
        const range = (q.get("range") ?? "7d") as keyof typeof RANGES;
        if (!(range in RANGES)) throw new HttpError(400, "range must be 24h, 7d, 30d or all");
        return stats(db, range, now(), hidden, coinsByToken, usd);
      },
    ],
  ];

  const server = createServer((req, res) => {
    cors(env, req, res);
    if (req.method === "OPTIONS") return void res.writeHead(204).end();
    const url = new URL(req.url ?? "/", "http://x");

    if (url.pathname === "/uploads") {
      if (req.method !== "POST") return send(res, 405, { error: "POST only" });
      if (!allowUpload(visitor(req))) return send(res, 429, { error: "Too many uploads from you this hour. Try again later." });
      return void readJson(req, MAX_BODY)
        .then((body) => send(res, 200, saveUpload(db, body as UploadIn, now())))
        .catch((e) => {
          if (e instanceof UploadError || e instanceof HttpError) return send(res, e instanceof HttpError ? e.status : 400, { error: e.message });
          console.error("upload error:", e);
          send(res, 500, { error: "internal error" });
        });
    }
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "GET only" });
    if (url.pathname === "/events") return events(req, res, feed, db, coinParams);

    const img = url.pathname.match(/^\/img\/([0-9a-f]{64})$/);
    if (img) {
      const found = getImage(db, img[1]!);
      if (!found) return send(res, 404, { error: "no such image" });
      res.writeHead(200, {
        "Content-Type": found.mime,
        "Content-Length": found.bytes.byteLength,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "cross-origin",
      });
      return void res.end(req.method === "HEAD" ? undefined : found.bytes);
    }

    for (const [re, handler] of routes) {
      const m = url.pathname.match(re);
      if (!m) continue;
      return void Promise.resolve()
        .then(() => handler(m, url.searchParams, req))
        .then((body) => send(res, 200, body))
        .catch((e) => {
          if (e instanceof HttpError) return send(res, e.status, { error: e.message });
          console.error("api error:", e);
          send(res, 500, { error: "internal error" });
        });
    }
    send(res, 404, { error: "not found" });
  });
  server.listen(env.PORT, env.HOST, () => console.log(`api on ${env.HOST}:${env.PORT}`));

  const prune = () => {
    try {
      pruneUploads(db, now());
    } catch (e) {
      console.error("prune error:", e);
    }
  };
  prune();
  setInterval(prune, HOUR * 1000).unref();
  return server;
}

/** Totals, a bucketed series, and the busiest coins for one period. */
function stats(
  db: DatabaseSync,
  range: keyof typeof RANGES,
  now: number,
  hidden: string,
  coinsByToken: (t: string[]) => Map<string, CoinOut>,
  usd: () => UsdPrice,
) {
  let step: number;
  let end: number;
  let start: number;
  if (range === "24h") {
    step = HOUR;
    end = Math.floor(now / HOUR) * HOUR + HOUR;
    start = end - DAY;
  } else {
    step = DAY;
    end = Math.floor(now / DAY) * DAY + DAY;
    if (range === "all") {
      const first = (db.prepare("SELECT MIN(launched_at) AS t FROM coins").get() as { t: number | null }).t ?? now;
      start = Math.min(Math.floor(first / DAY) * DAY, end - 7 * DAY);
      if ((end - start) / DAY > 120) {
        step = 7 * DAY;
        start = end - Math.ceil((end - start) / step) * step;
      }
    } else start = end - RANGES[range];
  }

  const totals = (from: number, to: number) => {
    const t = db
      .prepare(`SELECT COALESCE(SUM(eth), 0) AS volume, COUNT(*) AS trades, COUNT(DISTINCT trader) AS traders,
        COALESCE(SUM(CAST(platform_fee AS REAL)), 0) / 1e18 AS platformFees,
        COALESCE(SUM(CAST(creator_fee AS REAL)), 0) / 1e18 AS creatorFees,
        COALESCE(SUM(CASE WHEN is_buy = 1 THEN eth END), 0) AS buyVolume,
        COALESCE(SUM(CASE WHEN is_buy = 0 THEN eth END), 0) AS sellVolume
        FROM trades WHERE ts >= ? AND ts < ?`)
      .get(from, to) as Record<string, number>;
    const launches = (db.prepare("SELECT COUNT(*) AS n FROM coins WHERE launched_at >= ? AND launched_at < ?").get(from, to) as { n: number }).n;
    return { ...t, launches, fees: t.platformFees! + t.creatorFees! } as {
      volume: number;
      trades: number;
      traders: number;
      platformFees: number;
      creatorFees: number;
      buyVolume: number;
      sellVolume: number;
      launches: number;
      fees: number;
    };
  };

  const n = Math.round((end - start) / step);
  const series = Array.from({ length: n }, (_, i) => ({ t: start + i * step, volume: 0, trades: 0, traders: 0, launches: 0, fees: 0, platformFees: 0 }));
  const tradeBuckets = db
    .prepare(`SELECT CAST((ts - $start) / $step AS INTEGER) AS b, SUM(eth) AS volume, COUNT(*) AS trades, COUNT(DISTINCT trader) AS traders,
      (SUM(CAST(platform_fee AS REAL)) + SUM(CAST(creator_fee AS REAL))) / 1e18 AS fees, SUM(CAST(platform_fee AS REAL)) / 1e18 AS platformFees
      FROM trades WHERE ts >= $start AND ts < $end GROUP BY b`)
    .all({ $start: start, $end: end, $step: step }) as { b: number; volume: number; trades: number; traders: number; fees: number; platformFees: number }[];
  for (const r of tradeBuckets) if (series[r.b]) Object.assign(series[r.b]!, { volume: r.volume, trades: r.trades, traders: r.traders, fees: r.fees, platformFees: r.platformFees });
  const launchBuckets = db
    .prepare("SELECT CAST((launched_at - $start) / $step AS INTEGER) AS b, COUNT(*) AS n FROM coins WHERE launched_at >= $start AND launched_at < $end GROUP BY b")
    .all({ $start: start, $end: end, $step: step }) as { b: number; n: number }[];
  for (const r of launchBuckets) if (series[r.b]) series[r.b]!.launches = r.n;

  const topRows = db
    .prepare(`SELECT token, SUM(eth) AS volume, COUNT(*) AS trades FROM trades
      WHERE ts >= ? AND ts < ? AND token NOT IN (SELECT value FROM json_each(?))
      GROUP BY token ORDER BY volume DESC LIMIT 10`)
    .all(start, end, hidden) as { token: string; volume: number; trades: number }[];
  const coins = coinsByToken(topRows.map((r) => r.token));

  return {
    range,
    start,
    end,
    step,
    ethUsd: usd()?.usd ?? null,
    totals: totals(start, end),
    previous: range === "all" ? null : totals(start - (end - start), start),
    series,
    top: topRows.filter((r) => coins.has(r.token)).map((r) => ({ coin: coins.get(r.token)!, volume: r.volume, trades: r.trades })),
  };
}

/** Server-sent events: `launch` with the new coin, `trade` with each new trade. */
function events(req: IncomingMessage, res: ServerResponse, feed: Feed, db: DatabaseSync, coinParams: () => Record<string, string | number>) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  res.write("retry: 3000\n\n");
  const onTrade = (t: Parameters<typeof tradeOut>[0]) => res.write(`event: trade\ndata: ${JSON.stringify(tradeOut(t))}\n\n`);
  const onLaunch = ({ token }: { token: string }) => {
    const row = db.prepare(`${COIN_SELECT} AND c.token = $token`).get({ ...coinParams(), $token: token }) as Row | undefined;
    if (row) res.write(`event: launch\ndata: ${JSON.stringify(coinOut(row, [mcapEth(row.launch_price), mcapEth(row.last_price)]))}\n\n`);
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

function int(q: URLSearchParams, key: string, dflt: number, min: number, max: number) {
  const raw = q.get(key);
  if (raw === null) return dflt;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${key} must be a whole number from ${min} to ${max}`);
  return n;
}

/** The visitor's IP: from the reverse proxy's X-Forwarded-For when the request comes from this machine. */
function visitor(req: IncomingMessage): string {
  const direct = req.socket.remoteAddress ?? "?";
  const local = direct === "127.0.0.1" || direct === "::1" || direct === "::ffff:127.0.0.1";
  const fwd = req.headers["x-forwarded-for"];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(",")[0]?.trim();
  return local && first ? first : direct;
}

function readJson(req: IncomingMessage, limit: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (!(req.headers["content-type"] ?? "").startsWith("application/json")) return reject(new HttpError(415, "send JSON"));
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new HttpError(413, "upload too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new HttpError(400, "bad JSON"));
      }
    });
    req.on("error", reject);
  });
}

function cors(env: Env, req: IncomingMessage, res: ServerResponse) {
  const origin = req.headers.origin;
  if (env.CORS_ORIGINS.includes("*")) res.setHeader("Access-Control-Allow-Origin", "*");
  else if (origin && env.CORS_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
}

function send(res: ServerResponse, status: number, body: unknown) {
  if (res.headersSent) return;
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(body));
}

export type { CoinOut };
