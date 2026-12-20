/**
 * Local demo only: fills a forked Ink node (anvil) with a few coins and trades so the site has something to show.
 * Uses anvil's account impersonation, so it refuses to run against anything but a local fork.
 *   RPC_URL=http://127.0.0.1:8547 LAUNCHPAD=0x… ROUTER=0x… [API_URL=http://localhost:8787] tsx scripts/seed-fork.ts
 * With API_URL, some coins get a simple drawn picture and links through the indexer's upload endpoint.
 */
import { deflateSync } from "node:zlib";
import { createPublicClient, createWalletClient, http, parseEther, parseEventLogs, type Address } from "viem";
import { launchpadAbi, routerAbi, tokenAbi } from "../src/abi.ts";

const rpc = process.env.RPC_URL ?? "http://127.0.0.1:8547";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(rpc)) throw new Error("seed-fork only runs against a local fork");
const LAUNCHPAD = process.env.LAUNCHPAD as Address;
const ROUTER = process.env.ROUTER as Address;
if (!LAUNCHPAD || !ROUTER) throw new Error("set LAUNCHPAD and ROUTER");

const pub = createPublicClient({ transport: http(rpc) });
const wallet = createWalletClient({ transport: http(rpc) });
const chain = { id: await pub.getChainId() } as never;
const acct = (i: number) => `0x5e9a${(0xa00 + i).toString(16).padStart(36, "0")}` as Address;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

async function fund(a: Address) {
  await pub.request({ method: "anvil_impersonateAccount" as never, params: [a] as never });
  await pub.request({ method: "anvil_setBalance" as never, params: [a, "0x3635C9ADC5DEA00000"] as never });
}

async function send(from: Address, req: Parameters<typeof wallet.writeContract>[0]) {
  const hash = await wallet.writeContract({ ...req, account: from, chain } as never);
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error(`reverted: ${hash}`);
  return r;
}

const COINS = [
  { name: "Squid Ink", symbol: "SQUID", buy: 200, sell: 300, dev: "0.2", about: "Every squid leaves a trail. This one leaves a chart." },
  { name: "Night Quill", symbol: "QUILL", buy: 0, sell: 0, dev: "0", about: "Zero tax. Written in the dark." },
  { name: "Cuttlefish Club", symbol: "CUTTLE", buy: 500, sell: 500, dev: "0.5", about: "Members only. Membership is a token." },
  { name: "Blot", symbol: "BLOT", buy: 100, sell: 100, dev: "0.05", about: "A drop of ink on a clean page." },
  { name: "Nib Society", symbol: "NIB", buy: 300, sell: 800, dev: "0.1", about: "" },
  { name: "Deep Sepia", symbol: "DEEP", buy: 1000, sell: 1000, dev: "0", about: "Max tax, max conviction." },
  { name: "Tidepool", symbol: "TIDE", buy: 150, sell: 150, dev: "0.08", about: "Comes in, goes out, comes back." },
  { name: "Octo Desk", symbol: "OCTO", buy: 0, sell: 200, dev: "0.3", about: "Eight arms, eight charts." },
  { name: "Wet Paper", symbol: "WET", buy: 100, sell: 300, dev: "0", about: "" },
  { name: "Margin Note", symbol: "NOTE", buy: 50, sell: 50, dev: "0.02", about: "Scribbled on the side of the chain." },
];

// Simple drawn pictures (concentric shapes in two colours) as PNG, no libraries.
function crc32(buf: Buffer) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function png(size: number, px: (x: number, y: number) => [number, number, number]) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) raw.set(px(x, y), y * (size * 3 + 1) + 1 + x * 3);
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const PALETTES: [number, number, number][][] = [
  [[18, 24, 48], [77, 139, 255]],
  [[40, 16, 10], [255, 140, 60]],
  [[10, 32, 24], [60, 220, 140]],
  [[36, 12, 40], [220, 110, 255]],
  [[240, 236, 226], [20, 20, 24]],
  [[10, 10, 12], [245, 200, 80]],
];
function picture(i: number) {
  const [bg, fg] = PALETTES[i % PALETTES.length]!;
  const n = 128;
  return `data:image/png;base64,${png(n, (x, y) => {
    const d = Math.hypot(x - n / 2, y - n / 2);
    const ring = Math.floor(d / (8 + (i % 3) * 4)) % 2 === 0 && d < n * 0.42;
    return ring ? fg! : bg!;
  }).toString("base64")}`;
}
async function upload(i: number, c: { symbol: string }) {
  const api = process.env.API_URL;
  if (!api || i % 3 === 2) return "";
  const res = await fetch(`${api}/uploads`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: picture(i), x: i % 2 ? `@${c.symbol.toLowerCase()}coin` : undefined, website: i % 4 === 0 ? `${c.symbol.toLowerCase()}.example` : undefined }),
  });
  if (!res.ok) throw new Error(`upload failed: ${await res.text()}`);
  return ((await res.json()) as { uri: string }).uri;
}

const tokens: Address[] = [];
for (const [i, c] of COINS.entries()) {
  const creator = acct(i);
  await fund(creator);
  const r = await send(creator, {
    address: LAUNCHPAD,
    abi: launchpadAbi,
    functionName: "launch",
    args: [{ name: c.name, symbol: c.symbol, image: await upload(i, c), description: c.about, buyTaxBps: c.buy, sellTaxBps: c.sell }],
    value: parseEther("0.001") + parseEther(c.dev),
  } as never);
  const [ev] = parseEventLogs({ abi: launchpadAbi, logs: r.logs, eventName: "Launched" });
  tokens.push(ev!.args.token);
  console.log("launched", c.symbol, ev!.args.token);
  await sleep(400);
}

// Skip past the anti-sniper window so demo trades pay normal fees.
await pub.request({ method: "evm_increaseTime" as never, params: [90] as never });
await pub.request({ method: "evm_mine" as never, params: [] as never });

const traders = Array.from({ length: 10 }, (_, i) => acct(20 + i));
for (const t of traders) await fund(t);
const weights = [5, 3, 4, 2, 2, 1, 3, 2, 1, 1];
const pick = () => {
  let x = Math.random() * weights.reduce((a, b) => a + b);
  for (const [i, w] of weights.entries()) if ((x -= w) < 0) return i;
  return 0;
};

const rounds = Number(process.env.TRADES ?? 70);
for (let n = 0; n < rounds; n++) {
  const i = pick();
  const token = tokens[i]!;
  const who = traders[Math.floor(Math.random() * traders.length)]!;
  const bal = (await pub.readContract({ address: token, abi: tokenAbi, functionName: "balanceOf", args: [who] })) as bigint;
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
  if (bal > 0n && Math.random() < 0.35) {
    const amount = (bal * BigInt(Math.floor(rnd(30, 100)))) / 100n;
    await send(who, { address: token, abi: tokenAbi, functionName: "approve", args: [ROUTER, amount] } as never);
    await send(who, { address: ROUTER, abi: routerAbi, functionName: "sell", args: [token, amount, 0n, who, deadline] } as never);
    console.log("sell", COINS[i]!.symbol);
  } else {
    const eth = parseEther(rnd(0.005, i === 0 ? 0.6 : 0.25).toFixed(4));
    await send(who, { address: ROUTER, abi: routerAbi, functionName: "buy", args: [token, 0n, who, deadline], value: eth } as never);
    console.log("buy ", COINS[i]!.symbol);
  }
  await sleep(rnd(150, 600));
}
console.log("done");
