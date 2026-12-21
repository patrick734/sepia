import { EventEmitter } from "node:events";
import { startApi } from "./api.ts";
import { backfillOpeningBuys, openDb } from "./db.ts";
import { loadEnv } from "./env.ts";
import { startIcons } from "./icons.ts";
import { startMarket } from "./market.ts";
import { startSwaps } from "./swap.ts";
import { follow, makeClient, type Feed } from "./sync.ts";
import { startUsd } from "./usd.ts";

const env = loadEnv();
const db = openDb(env.DB_PATH);
const backfilled = backfillOpeningBuys(db);
if (backfilled) console.log(`stored ${backfilled} opening buys as trades`);
const feed: Feed = new EventEmitter();
feed.setMaxListeners(10_000);
const stop = new AbortController();
const usd = startUsd(env, stop.signal);
const client = makeClient(env);
const server = startApi(env, db, feed, usd, startMarket(env), startSwaps(env, client), startIcons(env));

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    console.log(`${sig}: stopping`);
    stop.abort();
    server.close();
    server.closeAllConnections();
  });
}

console.log(`indexing ${env.LAUNCHPAD} on chain ${env.CHAIN_ID} from block ${env.START_BLOCK}`);
await follow(env, db, client, feed, stop.signal);
db.close();
