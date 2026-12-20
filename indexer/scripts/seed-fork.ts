/**
 * Local demo only: fills a forked Ink node (anvil) with a few coins and trades so the site has something to show.
 * Uses anvil's account impersonation, so it refuses to run against anything but a local fork.
 *   RPC_URL=http://127.0.0.1:8547 LAUNCHPAD=0x… ROUTER=0x… tsx scripts/seed-fork.ts
 */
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
];

const tokens: Address[] = [];
for (const [i, c] of COINS.entries()) {
  const creator = acct(i);
  await fund(creator);
  const r = await send(creator, {
    address: LAUNCHPAD,
    abi: launchpadAbi,
    functionName: "launch",
    args: [{ name: c.name, symbol: c.symbol, image: "", description: c.about, buyTaxBps: c.buy, sellTaxBps: c.sell }],
    value: parseEther("0.001") + parseEther(c.dev),
  } as never);
  const [ev] = parseEventLogs({ abi: launchpadAbi, logs: r.logs, eventName: "Launched" });
  tokens.push(ev!.args.token);
  console.log("launched", c.symbol, ev!.args.token);
  await sleep(1200);
}

// Skip past the anti-sniper window so demo trades pay normal fees.
await pub.request({ method: "evm_increaseTime" as never, params: [90] as never });
await pub.request({ method: "evm_mine" as never, params: [] as never });

const traders = Array.from({ length: 10 }, (_, i) => acct(20 + i));
for (const t of traders) await fund(t);
const weights = [5, 3, 4, 2, 2, 1];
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
