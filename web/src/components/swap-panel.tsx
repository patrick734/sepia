"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BaseError, erc20Abi, formatUnits, parseUnits, type Address } from "viem";
import { useAccount, useBalance, usePublicClient, useReadContract, useSendTransaction, useWriteContract } from "wagmi";
import { api, type SwapAnswer, type SwapSide } from "@/lib/api";
import { chain, txUrl } from "@/lib/config";
import { bps, eth, tokens } from "@/lib/format";
import { useEthUsd } from "@/lib/use-usd";
import { ConnectButton } from "./connect-button";

const SLIPPAGES = [100, 300, 500, 1000];

function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function parse(s: string, decimals: number): bigint | null {
  try {
    const v = parseUnits(s.trim(), decimals);
    return v > 0n ? v : null;
  } catch {
    return null;
  }
}

const sourceName = (s: string) => s.replace(/_/g, " ");

/**
 * Buys and sells any coin on the chain with ETH through the site's swap route (0x). The protocol fee is
 * part of the quote and paid in ETH; the wallet shows the whole transaction before anything is sent.
 */
export function SwapPanel({ token, symbol, feeBps }: { token: Address; symbol: string; feeBps: number }) {
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: chain.id });
  const { writeContractAsync } = useWriteContract();
  const { sendTransactionAsync } = useSendTransaction();
  const ethUsd = useEthUsd();
  const [side, setSide] = useState<SwapSide>("buy");
  const [input, setInput] = useState("");
  const [slip, setSlip] = useState(300);
  const [status, setStatus] = useState<{
    kind: "busy" | "ok" | "err";
    text: string;
    hash?: string;
  } | null>(null);
  const isBuy = side === "buy";

  const decimals = useReadContract({
    address: token,
    abi: erc20Abi,
    functionName: "decimals",
  });
  const dec = decimals.data ?? 18;
  // The side travels with the typed amount, so switching sides never prices the old amount on the new side.
  const typed = useDebounced(`${side}|${input}`);
  const [typedSide, typedInput = ""] = typed.split("|");
  const amount = typedSide === side ? parse(typedInput, isBuy ? 18 : dec) : null;
  const ethBal = useBalance({
    address,
    query: { enabled: !!address, refetchInterval: 10_000 },
  });
  const tokBal = useReadContract({
    address: token,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [address!],
    query: { enabled: !!address, refetchInterval: 10_000 },
  });

  const price = useQuery({
    queryKey: ["swap-price", token, side, amount?.toString(), slip, address],
    enabled: !!amount && decimals.isSuccess,
    refetchInterval: 12_000,
    retry: false,
    queryFn: () =>
      api.swapPrice({
        side,
        token,
        amount: amount!,
        taker: address,
        slippageBps: slip,
      }),
  });

  const p = price.data?.liquidityAvailable ? price.data : null;
  const outDec = isBuy ? dec : 18;
  const out = p ? Number(formatUnits(BigInt(p.buyAmount), outDec)) : undefined;
  const min = p ? Number(formatUnits(BigInt(p.minBuyAmount), outDec)) : undefined;
  const feeEth = p?.feeWei ? Number(formatUnits(BigInt(p.feeWei), 18)) : null;
  const balance = isBuy ? ethBal.data?.value : tokBal.data;
  const tooMuch = amount !== null && balance !== undefined && amount > balance;
  const fmtOut = (n: number) => (isBuy ? `${tokens(n)} ${symbol}` : `${eth(n)} ETH`);

  async function submit() {
    if (!address || !client || !amount) return;
    const ask = { side, token, amount, taker: address, slippageBps: slip };
    try {
      setStatus({ kind: "busy", text: "Getting the best route…" });
      let q: SwapAnswer = await api.swapQuote(ask);
      if (!q.liquidityAvailable) throw new Error("No route for this amount right now.");
      if (!isBuy && q.approve && BigInt(q.approve.allowance) < amount) {
        setStatus({ kind: "busy", text: `Approve ${symbol} for this swap…` });
        const h = await writeContractAsync({
          address: token,
          abi: erc20Abi,
          functionName: "approve",
          args: [q.approve.spender, amount],
        });
        await client.waitForTransactionReceipt({ hash: h });
        q = await api.swapQuote(ask);
        if (!q.liquidityAvailable) throw new Error("No route for this amount right now.");
      }
      if (!q.tx) throw new Error("The swap route didn’t come back. Try again.");
      setStatus({ kind: "busy", text: "Confirm in your wallet…" });
      const hash = await sendTransactionAsync({
        to: q.tx.to,
        data: q.tx.data,
        value: BigInt(q.tx.value),
        chainId: chain.id,
      });
      setStatus({ kind: "busy", text: `Waiting for ${chain.name}…`, hash });
      const r = await client.waitForTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error("The swap reverted (price moved past your slippage?). Nothing was traded.");
      setStatus({
        kind: "ok",
        text: isBuy ? `Bought ${symbol}` : `Sold ${symbol}`,
        hash,
      });
      setInput("");
      ethBal.refetch();
      tokBal.refetch();
    } catch (e) {
      setStatus({
        kind: "err",
        text: e instanceof BaseError ? e.shortMessage : (e as Error).message,
      });
    }
  }

  const presets = isBuy ? ["0.01", "0.05", "0.1", "0.5"] : ["25", "50", "75", "100"];
  const noRoute = price.data && !price.data.liquidityAvailable;

  return (
    <section className="card">
      <div className="grid grid-cols-2 gap-1 p-3 pb-2">
        {(["buy", "sell"] as SwapSide[]).map((s) => (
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
              <button className="num hover:text-text" onClick={() => setInput(formatUnits(balance, isBuy ? 18 : dec))}>
                bal {isBuy ? eth(Number(formatUnits(balance, 18))) : tokens(Number(formatUnits(balance, dec)))}
              </button>
            )}
          </div>
          <input
            className="field num h-12 text-[18px] font-semibold"
            inputMode="decimal"
            placeholder="0.0"
            value={input}
            onChange={(e) => setInput(e.target.value.replace(",", "."))}
          />
          <div className="mt-1.5 grid grid-cols-4 gap-1">
            {presets.map((v) => (
              <button
                key={v}
                className="btn btn-soft num h-8 rounded-lg px-0 text-[12px]"
                onClick={() => {
                  if (isBuy) setInput(v);
                  else if (tokBal.data !== undefined) setInput(formatUnits((tokBal.data * BigInt(v)) / 100n, dec));
                }}
              >
                {isBuy ? v : `${v}%`}
              </button>
            ))}
          </div>
        </div>

        <dl className="num space-y-1.5 rounded-xl bg-panel-2 p-3 text-[12px]">
          <div className="flex justify-between">
            <dt className="text-muted">You get (about)</dt>
            <dd>{price.isFetching && out === undefined ? "…" : out !== undefined ? fmtOut(out) : "–"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">At least</dt>
            <dd>{min !== undefined ? fmtOut(min) : "–"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Protocol fee</dt>
            <dd className="text-right">
              {bps(feeBps)}
              {feeEth !== null && (
                <span className="text-muted">
                  {" "}
                  · {eth(feeEth, 6)} ETH
                  {ethUsd ? ` ($${(feeEth * ethUsd).toFixed(2)})` : ""}
                </span>
              )}
            </dd>
          </div>
          {p && p.sources.length > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Route</dt>
              <dd className="truncate text-right">
                {p.sources.map((s) => `${sourceName(s.source)}${p.sources.length > 1 ? ` ${Math.round(s.bps / 100)}%` : ""}`).join(" · ")}
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between">
            <dt className="text-muted">Max slippage</dt>
            <dd className="flex gap-0.5">
              {SLIPPAGES.map((s) => (
                <button
                  key={s}
                  className={`h-5 rounded-md px-1.5 text-[11px] ${slip === s ? "bg-panel-3 text-text" : "text-muted hover:text-text"}`}
                  onClick={() => setSlip(s)}
                >
                  {s / 100}%
                </button>
              ))}
            </dd>
          </div>
        </dl>

        {noRoute && <p className="text-[12px] text-down">No route for this amount right now.</p>}
        {price.error && <p className="text-[12px] text-down">{(price.error as Error).message}</p>}

        {!address || chainId !== chain.id ? (
          <div className="[&_button]:w-full [&>div]:w-full">
            <ConnectButton compact />
          </div>
        ) : (
          <button
            className={`btn h-11 w-full ${isBuy ? "btn-up" : "btn-down"}`}
            disabled={!amount || tooMuch || !p || status?.kind === "busy"}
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
        <p className="text-[11px] leading-relaxed text-muted">
          Swaps are routed across {chain.name} DEXes by 0x. Some coins charge their own transfer tax on top; the amount you get already counts it when the route
          can see it.
        </p>
      </div>
    </section>
  );
}
