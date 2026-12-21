import type { PublicClient } from "viem";
import { launchpadAbi } from "./abi.ts";
import type { Env } from "./env.ts";
import { HttpError } from "./http-error.ts";

/** How 0x names native ETH. */
export const NATIVE = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";

const ADDR = /^0x[0-9a-fA-F]{40}$/;
const WEI = /^[1-9][0-9]{0,77}$/;

export type SwapRequest = { side: "buy" | "sell"; token: string; amount: string; taker: string | null; slippageBps: number };

export function readSwapRequest(q: URLSearchParams, needTaker: boolean): SwapRequest {
  const side = q.get("side");
  if (side !== "buy" && side !== "sell") throw new HttpError(400, "side must be buy or sell");
  const token = q.get("token") ?? "";
  if (!ADDR.test(token)) throw new HttpError(400, "bad token address");
  const amount = q.get("amount") ?? "";
  if (!WEI.test(amount)) throw new HttpError(400, "amount must be a whole number of the smallest unit, above 0");
  const taker = q.get("taker");
  if (taker !== null && !ADDR.test(taker)) throw new HttpError(400, "bad taker address");
  if (needTaker && !taker) throw new HttpError(400, "taker is needed for a quote");
  const slippageBps = Number(q.get("slippageBps") ?? 100);
  if (!Number.isInteger(slippageBps) || slippageBps < 10 || slippageBps > 5000) throw new HttpError(400, "slippageBps must be 10 to 5000");
  return { side, token: token.toLowerCase(), amount, taker: taker?.toLowerCase() ?? null, slippageBps };
}

/**
 * Terminal swaps through the 0x Swap API (AllowanceHolder flow). The API key stays on the server and every
 * swap carries the protocol fee in ETH: taken from the ETH paid on a buy and from the ETH received on a sell.
 * Answers that would send a swap or an approval anywhere but 0x's AllowanceHolder are refused.
 */
export function startSwaps(env: Env, client: PublicClient | null, fetcher: typeof fetch = fetch) {
  let recipient: string | null = env.SWAP_FEE_RECIPIENT || null;

  if (env.ZEROX_API_KEY && !recipient && client) {
    const read = () =>
      client
        .readContract({ address: env.LAUNCHPAD, abi: launchpadAbi, functionName: "treasury" })
        .then((a) => {
          recipient = (a as string).toLowerCase();
          console.log(`terminal swap fee ${env.SWAP_FEE_BPS / 100}% goes to the treasury ${recipient}`);
        })
        .catch((e) => {
          console.warn("reading the treasury for the swap fee failed, retrying:", e instanceof Error ? e.message : e);
          setTimeout(read, 30_000).unref();
        });
    void read();
  }

  const enabled = () => env.ZEROX_API_KEY !== "" && recipient !== null;

  async function ask(kind: "price" | "quote", r: SwapRequest) {
    if (!enabled()) throw new HttpError(404, "trading in the terminal is off on this site");
    const buy = r.side === "buy";
    const p = new URLSearchParams({
      chainId: String(env.CHAIN_ID),
      sellToken: buy ? NATIVE : r.token,
      buyToken: buy ? r.token : NATIVE,
      sellAmount: r.amount,
      slippageBps: String(r.slippageBps),
    });
    if (r.taker) p.set("taker", r.taker);
    if (env.SWAP_FEE_BPS > 0) {
      p.set("swapFeeRecipient", recipient!);
      p.set("swapFeeBps", String(env.SWAP_FEE_BPS));
      p.set("swapFeeToken", NATIVE);
    }

    let res: Response;
    try {
      res = await fetcher(`${env.ZEROX_API_URL}/swap/allowance-holder/${kind}?${p}`, {
        headers: { "0x-api-key": env.ZEROX_API_KEY, "0x-version": "v2", Accept: "application/json" },
        signal: AbortSignal.timeout(12_000),
      });
    } catch (e) {
      console.warn(`0x ${kind} failed:`, e instanceof Error ? e.message : e);
      throw new HttpError(502, "The swap service did not answer. Try again.");
    }
    const j: any = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = j?.data?.details?.[0]?.reason ?? j?.message ?? `HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403) console.error(`0x refused the API key (HTTP ${res.status}): check ZEROX_API_KEY`);
      throw new HttpError(res.status === 429 ? 429 : res.status >= 500 ? 502 : 400, `No route: ${msg}`);
    }
    return shape(kind, r, j);
  }

  function shape(kind: "price" | "quote", r: SwapRequest, j: any) {
    if (j?.liquidityAvailable === false) return { liquidityAvailable: false as const };
    const holder = env.ZEROX_ALLOWANCE_HOLDER;
    const spender: string | null = j?.issues?.allowance?.spender?.toLowerCase() ?? null;
    if (spender && spender !== holder) {
      console.error(`0x asked for an approval to ${spender}, not ${holder}; set ZEROX_ALLOWANCE_HOLDER if 0x moved it`);
      throw new HttpError(502, "The swap service answered with an unexpected contract, so this swap was stopped.");
    }
    let tx: { to: string; data: string; value: string; gas: string | null } | undefined;
    if (kind === "quote") {
      const t = j?.transaction ?? {};
      const to = String(t.to ?? "").toLowerCase();
      const value = BigInt(t.value ?? 0);
      const expected = r.side === "buy" ? BigInt(r.amount) : 0n;
      if (to !== holder || value !== expected || typeof t.data !== "string" || !t.data.startsWith("0x")) {
        console.error(`0x quote failed checks: to ${to}, value ${value} (expected ${expected})`);
        throw new HttpError(502, "The swap service answered with an unexpected transaction, so this swap was stopped.");
      }
      tx = { to, data: t.data, value: value.toString(), gas: t.gas ? String(t.gas) : null };
    }
    const fee = j?.fees?.integratorFee;
    if (env.SWAP_FEE_BPS > 0 && !fee) console.warn("0x answer has no integrator fee; check SWAP_FEE_* settings");
    const sources = new Map<string, number>();
    for (const f of j?.route?.fills ?? []) sources.set(String(f.source), (sources.get(String(f.source)) ?? 0) + Number(f.proportionBps ?? 0));
    return {
      liquidityAvailable: true as const,
      sellAmount: String(j.sellAmount),
      buyAmount: String(j.buyAmount),
      minBuyAmount: String(j.minBuyAmount ?? j.buyAmount),
      feeBps: env.SWAP_FEE_BPS,
      feeWei: fee?.amount ? String(fee.amount) : null,
      otherFee: j?.fees?.zeroExFee?.amount ? { amount: String(j.fees.zeroExFee.amount), token: String(j.fees.zeroExFee.token).toLowerCase() } : null,
      sources: [...sources].map(([source, bps]) => ({ source, bps })).sort((a, b) => b.bps - a.bps),
      approve: spender ? { spender, allowance: String(j.issues.allowance.actual ?? "0") } : null,
      tx,
    };
  }

  return {
    config: () => ({ trading: enabled(), feeBps: env.SWAP_FEE_BPS }),
    price: (r: SwapRequest) => ask("price", r),
    quote: (r: SwapRequest) => ask("quote", r),
  };
}

export type Swaps = ReturnType<typeof startSwaps>;
