"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BaseError, keccak256, parseEther, parseEventLogs, stringToHex } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { CoinAvatar } from "@/components/coin-avatar";
import { ConnectButton } from "@/components/connect-button";
import { launchpadAbi } from "@/lib/abi";
import { chain, LAUNCHPAD, SUPPLY, txUrl } from "@/lib/config";
import { bps, eth } from "@/lib/format";
import { imageSrc } from "@/lib/image";

const MAX_TAX = 10;

export function CreateForm() {
  const router = useRouter();
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: chain.id });
  const { writeContractAsync } = useWriteContract();
  const { data: cfg } = useReadContract({ address: LAUNCHPAD, abi: launchpadAbi, functionName: "config" });

  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [image, setImage] = useState("");
  const [description, setDescription] = useState("");
  const [buyTax, setBuyTax] = useState(2);
  const [sellTax, setSellTax] = useState(2);
  const [devBuy, setDevBuy] = useState("");
  const [status, setStatus] = useState<{ kind: "busy" | "err"; text: string; hash?: string } | null>(null);

  const [startTick, platformBps, snipeBps, snipeWindow, launchFee, maxDevBuy, paused] = cfg ?? [];
  let devWei = 0n;
  let devError = "";
  try {
    devWei = devBuy.trim() ? parseEther(devBuy.trim() as `${number}`) : 0n;
  } catch {
    devError = "Not a number";
  }
  if (maxDevBuy !== undefined && devWei > maxDevBuy) devError = `At most ${eth(Number(maxDevBuy) / 1e18)} ETH`;

  const problems = [
    !name.trim() && "Add a name",
    name.length > 32 && "Name: 32 characters at most",
    !symbol.trim() && "Add a ticker",
    symbol.length > 12 && "Ticker: 12 characters at most",
    image && !imageSrc(image) && "Image must be an https:// or ipfs:// link",
    description.length > 600 && "Description: 600 characters at most",
    devError,
    paused && "Launches are paused right now",
  ].filter(Boolean) as string[];

  const startMcap = startTick !== undefined ? SUPPLY / Math.pow(1.0001, startTick) : undefined;

  async function launch() {
    if (!client || launchFee === undefined || problems.length) return;
    try {
      setStatus({ kind: "busy", text: "Confirm in your wallet…" });
      const hash = await writeContractAsync({
        address: LAUNCHPAD,
        abi: launchpadAbi,
        functionName: "launch",
        args: [{ name: name.trim(), symbol: symbol.trim().toUpperCase(), image: image.trim(), description: description.trim(), buyTaxBps: Math.round(buyTax * 100), sellTaxBps: Math.round(sellTax * 100) }],
        value: launchFee + devWei,
      });
      setStatus({ kind: "busy", text: "Launching on Ink…", hash });
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("Transaction reverted");
      const [ev] = parseEventLogs({ abi: launchpadAbi, logs: receipt.logs, eventName: "Launched" });
      if (!ev) throw new Error("Launched, but the coin address wasn’t found in the receipt");
      router.push(`/coin/${ev.args.token.toLowerCase()}`);
    } catch (e) {
      setStatus({ kind: "err", text: e instanceof BaseError ? e.shortMessage : (e as Error).message });
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-2 p-2 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="panel">
        <div className="panel-head">Launch a coin</div>
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Name</span>
            <input className="field" maxLength={32} value={name} onChange={(e) => setName(e.target.value)} placeholder="Squid Ink" />
          </label>
          <label className="block">
            <span className="label">Ticker</span>
            <input className="field num uppercase" maxLength={12} value={symbol} onChange={(e) => setSymbol(e.target.value.replace(/\s/g, ""))} placeholder="SQUID" />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Image link (optional)</span>
            <input className="field" value={image} onChange={(e) => setImage(e.target.value)} placeholder="ipfs://… or https://…" />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Description (optional)</span>
            <textarea className="field min-h-24" maxLength={600} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is it, and where can people find you?" />
          </label>

          <TaxSlider label="Buy tax" value={buyTax} onChange={setBuyTax} />
          <TaxSlider label="Sell tax" value={sellTax} onChange={setSellTax} />
          <p className="text-[12px] leading-relaxed text-muted sm:col-span-2">
            Taxes are taken in ETH on every trade and paid to you. You can lower them later, never raise them. Lower taxes usually mean more trading.
          </p>

          <label className="block sm:col-span-2">
            <span className="label">Buy some yourself at launch (optional, ETH)</span>
            <input className="field num" inputMode="decimal" value={devBuy} onChange={(e) => setDevBuy(e.target.value.replace(",", "."))} placeholder="0" />
            <span className="mt-1 block text-[11px] text-muted">
              Happens in the same transaction, before anyone else can buy. No tax or anti-sniper fee on it, just the platform fee.
              {maxDevBuy !== undefined && ` Up to ${eth(Number(maxDevBuy) / 1e18)} ETH.`}
            </span>
          </label>
        </div>
      </section>

      <aside className="space-y-2">
        <section className="panel">
          <div className="panel-head">Preview</div>
          <div className="flex items-center gap-3 p-3">
            <CoinAvatar token={keccak256(stringToHex(`${name}|${symbol}`)).slice(0, 42)} image={image} size={48} />
            <div className="min-w-0">
              <div className="truncate font-semibold">{symbol.toUpperCase() || "TICKER"}</div>
              <div className="truncate text-muted">{name || "Coin name"}</div>
              <div className="num text-[11px] text-muted">
                tax {bps(buyTax * 100)}/{bps(sellTax * 100)}
              </div>
            </div>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">How it launches</div>
          <dl className="num space-y-1.5 p-3 text-[12px]">
            <Row label="Supply">1,000,000,000</Row>
            <Row label="Goes into">Uniswap v4 pool, locked</Row>
            <Row label="Starting market cap">{startMcap !== undefined ? `${eth(startMcap, 2)} ETH` : "…"}</Row>
            <Row label="Platform fee">{platformBps !== undefined ? `${bps(platformBps)} per trade` : "…"}</Row>
            <Row label="Anti-sniper">{snipeBps !== undefined ? `${bps(snipeBps)} → 0 in ${snipeWindow}s` : "…"}</Row>
            <Row label="Launch fee">{launchFee !== undefined ? `${eth(Number(launchFee) / 1e18)} ETH` : "…"}</Row>
            <Row label="You send">{launchFee !== undefined ? `${eth(Number(launchFee + devWei) / 1e18)} ETH + gas` : "…"}</Row>
          </dl>
          <div className="space-y-2 border-t border-line p-3">
            {problems.length > 0 && <p className="text-[12px] text-muted">{problems[0]}</p>}
            {!address || chainId !== chain.id ? (
              <div className="[&_button]:w-full [&>div]:w-full">
                <ConnectButton />
              </div>
            ) : (
              <button className="btn btn-brand h-10 w-full" disabled={problems.length > 0 || status?.kind === "busy" || !cfg} onClick={launch}>
                {status?.kind === "busy" ? "Working…" : "Launch coin"}
              </button>
            )}
            {status && (
              <p className={`text-[12px] ${status.kind === "err" ? "text-down" : "text-muted"}`}>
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
      </aside>
    </div>
  );
}

function TaxSlider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="label flex justify-between">
        {label} <span className="num text-text">{value}%</span>
      </span>
      <input type="range" min={0} max={MAX_TAX} step={0.5} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--color-brand)]" />
    </label>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
