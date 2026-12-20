"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BaseError, formatEther, parseEther, type Address } from "viem";
import { useAccount, useBalance, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { launchpadAbi, quoterAbi, routerAbi, tokenAbi } from "@/lib/abi";
import { chain, LAUNCHPAD, poolKey, QUOTER, ROUTER, txUrl } from "@/lib/config";
import { bps, eth, tokens } from "@/lib/format";
import { ConnectButton } from "./connect-button";

type Side = "buy" | "sell";
const SLIPPAGES = [100, 300, 500, 1000];

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function parseAmount(s: string): bigint | null {
  try {
    const v = parseEther(s.trim() as `${number}`);
    return v > 0n ? v : null;
  } catch {
    return null;
  }
}

export function TradePanel({ token, symbol }: { token: Address; symbol: string }) {
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: chain.id });
  const { writeContractAsync } = useWriteContract();
  const [side, setSide] = useState<Side>("buy");
  const [input, setInput] = useState("");
  const [slip, setSlip] = useState(500);
  const [status, setStatus] = useState<{ kind: "busy" | "ok" | "err"; text: string; hash?: string } | null>(null);
  const amount = useDebounced(parseAmount(input));
  const isBuy = side === "buy";

  const ethBal = useBalance({ address, query: { enabled: !!address, refetchInterval: 8_000 } });
  const tokBal = useReadContract({ address: token, abi: tokenAbi, functionName: "balanceOf", args: [address!], query: { enabled: !!address, refetchInterval: 8_000 } });
  const allowance = useReadContract({ address: token, abi: tokenAbi, functionName: "allowance", args: [address!, ROUTER], query: { enabled: !!address } });
  const fees = useReadContract({ address: LAUNCHPAD, abi: launchpadAbi, functionName: "currentFees", args: [token, isBuy], query: { refetchInterval: 2_000 } });

  const quote = useQuery({
    queryKey: ["quote", token, side, amount?.toString()],
    enabled: !!client && !!amount,
    refetchInterval: 6_000,
    queryFn: async () => {
      const { result } = await client!.simulateContract({
        address: QUOTER,
        abi: quoterAbi,
        functionName: "quoteExactInputSingle",
        args: [{ poolKey: poolKey(token), zeroForOne: isBuy, exactAmount: amount!, hookData: "0x" }],
      });
      return result[0];
    },
  });

  const [platform, creator, snipe] = fees.data ?? [0n, 0n, 0n];
  const totalFee = Number(platform + creator + snipe);
  const out = quote.data;
  const minOut = out !== undefined ? (out * BigInt(10_000 - slip)) / 10_000n : undefined;
  const balance = isBuy ? ethBal.data?.value : tokBal.data;
  const tooMuch = amount !== null && balance !== undefined && amount > balance;

  async function submit() {
    if (!address || !client || !amount || minOut === undefined) return;
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
    try {
      if (!isBuy && (allowance.data ?? 0n) < amount) {
        setStatus({ kind: "busy", text: `Approve ${symbol} for selling…` });
        const h = await writeContractAsync({ address: token, abi: tokenAbi, functionName: "approve", args: [ROUTER, amount] });
        await client.waitForTransactionReceipt({ hash: h });
        await allowance.refetch();
      }
      setStatus({ kind: "busy", text: "Confirm in your wallet…" });
      const hash = isBuy
        ? await writeContractAsync({ address: ROUTER, abi: routerAbi, functionName: "buy", args: [token, minOut, address, deadline], value: amount })
        : await writeContractAsync({ address: ROUTER, abi: routerAbi, functionName: "sell", args: [token, amount, minOut, address, deadline] });
      setStatus({ kind: "busy", text: "Waiting for Ink…", hash });
      const r = await client.waitForTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error("Transaction reverted");
      setStatus({ kind: "ok", text: isBuy ? `Bought ${symbol}` : `Sold ${symbol}`, hash });
      setInput("");
      ethBal.refetch();
      tokBal.refetch();
    } catch (e) {
      setStatus({ kind: "err", text: e instanceof BaseError ? e.shortMessage : (e as Error).message });
    }
  }

  const presets = isBuy ? ["0.01", "0.05", "0.1", "0.5"] : ["25", "50", "75", "100"];

  return (
    <section className="card">
      <div className="grid grid-cols-2 gap-1 p-3 pb-2">
        {(["buy", "sell"] as Side[]).map((s) => (
          <button
            key={s}
            className={`btn h-10 capitalize ${side === s ? (s === "buy" ? "btn-up" : "btn-down") : "btn-soft text-muted"}`}
            onClick={() => (setSide(s), setInput(""), setStatus(null))}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="space-y-3 px-4 pb-4">
        <div>
          <div className="mb-1 flex justify-between text-[11px] text-muted">
            <span>{isBuy ? "You pay (ETH)" : `You sell (${symbol})`}</span>
            {balance !== undefined && (
              <button className="num hover:text-text" onClick={() => setInput(formatEther(balance))}>
                bal {isBuy ? eth(Number(balance) / 1e18) : tokens(Number(balance) / 1e18)}
              </button>
            )}
          </div>
          <input className="field num h-12 text-[18px] font-semibold" inputMode="decimal" placeholder="0.0" value={input} onChange={(e) => setInput(e.target.value.replace(",", "."))} />
          <div className="mt-1.5 grid grid-cols-4 gap-1">
            {presets.map((p) => (
              <button
                key={p}
                className="btn btn-soft num h-8 rounded-lg px-0 text-[12px]"
                onClick={() => {
                  if (isBuy) setInput(p);
                  else if (tokBal.data !== undefined) setInput(formatEther((tokBal.data * BigInt(p)) / 100n));
                }}
              >
                {isBuy ? p : `${p}%`}
              </button>
            ))}
          </div>
        </div>

        <dl className="num space-y-1.5 rounded-xl bg-panel-2 p-3 text-[12px]">
          <div className="flex justify-between">
            <dt className="text-muted">You get (about)</dt>
            <dd>{quote.isFetching && !out ? "…" : out !== undefined ? `${isBuy ? tokens(Number(out) / 1e18) : eth(Number(out) / 1e18)} ${isBuy ? symbol : "ETH"}` : "–"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">At least</dt>
            <dd>{minOut !== undefined ? `${isBuy ? tokens(Number(minOut) / 1e18) : eth(Number(minOut) / 1e18)}` : "–"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">Fees now</dt>
            <dd className={snipe > 0n ? "text-warn" : ""}>
              {bps(totalFee)}
              <span className="text-muted">
                {" "}
                ({bps(Number(creator))} creator · {bps(Number(platform))} platform{snipe > 0n ? ` · ${bps(Number(snipe))} anti-sniper` : ""})
              </span>
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted">Max slippage</dt>
            <dd className="flex gap-0.5">
              {SLIPPAGES.map((s) => (
                <button key={s} className={`h-5 rounded-md px-1.5 text-[11px] ${slip === s ? "bg-panel-3 text-text" : "text-muted hover:text-text"}`} onClick={() => setSlip(s)}>
                  {s / 100}%
                </button>
              ))}
            </dd>
          </div>
        </dl>

        {quote.error && <p className="text-[12px] text-down">No quote: {(quote.error as BaseError).shortMessage ?? (quote.error as Error).message}</p>}

        {!address ? (
          <div className="[&_button]:w-full [&>div]:w-full">
            <ConnectButton compact />
          </div>
        ) : chainId !== chain.id ? (
          <div className="[&_button]:w-full [&>div]:w-full">
            <ConnectButton compact />
          </div>
        ) : (
          <button
            className={`btn h-11 w-full ${isBuy ? "btn-up" : "btn-down"}`}
            disabled={!amount || tooMuch || minOut === undefined || status?.kind === "busy"}
            onClick={submit}
          >
            {tooMuch ? "Not enough balance" : status?.kind === "busy" ? "Working…" : isBuy ? `Buy ${symbol}` : `Sell ${symbol}`}
          </button>
        )}

        {status && (
          <p className={`text-[12px] ${status.kind === "err" ? "text-down" : status.kind === "ok" ? "text-up" : "text-muted"}`}>
            {status.text}{" "}
            {status.hash && (
              <a href={txUrl(status.hash)} target="_blank" rel="noreferrer" className="underline">
                view
              </a>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
