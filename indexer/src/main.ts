import { EventEmitter } from "node:events";
import { startApi } from "./api.ts";
import { openDb } from "./db.ts";
import { loadEnv } from "./env.ts";
import { follow, makeClient, type Feed } from "./sync.ts";

const env = loadEnv();
const db = openDb(env.DB_PATH);
const feed: Feed = new EventEmitter();
feed.setMaxListeners(10_000);
const server = startApi(env, db, feed);
const stop = new AbortController();

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    console.log(`${sig}: stopping`);
    stop.abort();
    server.close();
    server.closeAllConnections();
  });
}

console.log(`indexing ${env.LAUNCHPAD} on chain ${env.CHAIN_ID} from block ${env.START_BLOCK}`);
await follow(env, db, makeClient(env), feed, stop.signal);
db.close();
