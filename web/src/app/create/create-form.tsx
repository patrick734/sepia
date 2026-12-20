"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { BaseError, getAddress, isAddress, keccak256, parseEther, parseEventLogs, stringToHex } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { CoinAvatar } from "@/components/coin-avatar";
import { ConnectButton } from "@/components/connect-button";
import { Footer } from "@/components/footer";
import { ChevronLeft, CheckIcon, CloseIcon, GlobeIcon, ImageIcon, SendIcon, XLogo } from "@/components/icons";
import { launchpadAbi } from "@/lib/abi";
import { api } from "@/lib/api";
import { chain, LAUNCHPAD, SITE_NAME, SUPPLY, txUrl } from "@/lib/config";
import { bps, eth, money } from "@/lib/format";
import { squareImage } from "@/lib/image";
import { useEthUsd } from "@/lib/use-usd";

const MAX_FEE = 10;
const LIMITS = { name: 32, symbol: 12, description: 600 };

type Status = { kind: "busy" | "err"; text: string; hash?: string } | null;

export function CreateForm() {
  const router = useRouter();
  const usd = useEthUsd();
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: chain.id });
  const { writeContractAsync } = useWriteContract();
  const { data: cfg } = useReadContract({ address: LAUNCHPAD, abi: launchpadAbi, functionName: "config" });

  const [step, setStep] = useState<1 | 2>(1);
  const [image, setImage] = useState<string | null>(null);
  const [imageErr, setImageErr] = useState("");
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [description, setDescription] = useState("");
  const [x, setX] = useState("");
  const [telegram, setTelegram] = useState("");
  const [website, setWebsite] = useState("");
  const [fee, setFee] = useState("0");
  const [feeWallet, setFeeWallet] = useState("");
  const [devBuy, setDevBuy] = useState("");
  const [status, setStatus] = useState<Status>(null);
  const uploaded = useRef<{ key: string; uri: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const [startTick, platformBps, snipeBps, snipeWindow, launchFee, maxDevBuy, paused] = cfg ?? [];
  let devWei = 0n;
  let devError = "";
  try {
    devWei = devBuy.trim() ? parseEther(devBuy.trim() as `${number}`) : 0n;
  } catch {
    devError = "Creator buy: not a number";
  }
  if (maxDevBuy !== undefined && devWei > maxDevBuy) devError = `Creator buy: at most ${eth(Number(maxDevBuy) / 1e18)} ETH`;

  const feePct = fee.trim() === "" ? 0 : Number(fee);
  const feeBps = Math.round(feePct * 100);
  const feeError =
    !Number.isFinite(feePct) || feePct < 0 || feePct > MAX_FEE
      ? `Creator fee: 0 to ${MAX_FEE}%`
      : Math.abs(feePct * 100 - feeBps) > 1e-9
        ? "Creator fee: at most two decimals"
        : "";
  const wallet = feeWallet.trim();
  const walletError = wallet && !isAddress(wallet) ? "Creator fee wallet: not a 0x address" : "";
  const otherWallet = wallet && !walletError && address && getAddress(wallet) !== getAddress(address) ? getAddress(wallet) : null;

  const identityProblems = [
    !name.trim() && "Give it a name",
    !symbol.trim() && "Give it a ticker",
    imageErr,
    website.trim() && !/^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(website.trim()) && "Website: not a web address",
  ].filter(Boolean) as string[];
  const problems = [...identityProblems, feeError, walletError, devError, paused && "Launches are paused right now"].filter(Boolean) as string[];

  const startMcap = startTick !== undefined ? SUPPLY / Math.pow(1.0001, startTick) : undefined;
  const seed = keccak256(stringToHex(`${name}|${symbol}`)).slice(0, 42);

  async function pickImage(f: File | undefined) {
    if (!f) return;
    setImageErr("");
    try {
      setImage(await squareImage(f));
    } catch (e) {
      setImageErr((e as Error).message);
    }
  }

  /** Uploads the picture and links once, then reuses the result if the launch is retried. */
  async function metadataUri(): Promise<string> {
    const body = { image: image ?? undefined, x: x.trim() || undefined, telegram: telegram.trim() || undefined, website: website.trim() || undefined };
    if (!body.image && !body.x && !body.telegram && !body.website) return "";
    const key = JSON.stringify(body);
    if (uploaded.current?.key === key) return uploaded.current.uri;
    setStatus({ kind: "busy", text: image ? "Uploading the picture…" : "Saving the links…" });
    const res = await api.upload(body);
    uploaded.current = { key, uri: res.uri };
    return res.uri;
  }

  async function launch() {
    if (!client || launchFee === undefined || problems.length) return;
    try {
      const uri = await metadataUri();
      setStatus({ kind: "busy", text: "Confirm in your wallet…" });
      const hash = await writeContractAsync({
        address: LAUNCHPAD,
        abi: launchpadAbi,
        functionName: "launch",
        args: [
          {
            name: name.trim(),
            symbol: symbol.trim().toUpperCase(),
            image: uri,
            description: description.trim(),
            buyTaxBps: feeBps,
            sellTaxBps: feeBps,
          },
        ],
        value: launchFee + devWei,
      });
      setStatus({ kind: "busy", text: "Launching on Ink…", hash });
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("Transaction reverted");
      const [ev] = parseEventLogs({ abi: launchpadAbi, logs: receipt.logs, eventName: "Launched" });
      if (!ev) throw new Error("Launched, but the coin address wasn’t found in the receipt");
      const coin = ev.args.token;
      if (otherWallet) {
        try {
          setStatus({ kind: "busy", text: "Launched. Now confirm the second transaction to send creator fees to your fee wallet…" });
          const h2 = await writeContractAsync({ address: LAUNCHPAD, abi: launchpadAbi, functionName: "setCreator", args: [coin, otherWallet] });
          setStatus({ kind: "busy", text: "Setting the fee wallet…", hash: h2 });
          const r2 = await client.waitForTransactionReceipt({ hash: h2 });
          if (r2.status !== "success") throw new Error("reverted");
        } catch {
          setStatus({
            kind: "err",
            text: "Your coin is live, but the fee wallet wasn’t changed, so creator fees go to the wallet you launched with. Opening the coin…",
          });
          await new Promise((r) => setTimeout(r, 3500));
        }
      }
      router.push(`/coin/${coin.toLowerCase()}`);
    } catch (e) {
      setStatus({ kind: "err", text: e instanceof BaseError ? e.shortMessage : (e as Error).message });
    }
  }

  return (
    <div>
      <h1 className="text-[28px] leading-tight font-bold sm:text-[36px]">Launch a coin on {SITE_NAME}.</h1>
      <p className="mt-2 max-w-xl text-muted">
        Two steps on Ink. Give it a name and a face, set its creator fee, and its Uniswap pool opens the moment you sign.
      </p>

      <div className="mt-8 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card p-5 sm:p-6">
          <Steps step={step} onStep={(s) => (s === 1 || identityProblems.length === 0) && setStep(s)} />

          {step === 1 ? (
            <div className="mt-5 space-y-5">
              <h2 className="text-[18px] font-bold">Give it a name and a face.</h2>

              <div>
                <span className="label">Picture</span>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => (e.preventDefault(), pickImage(e.dataTransfer.files[0]))}
                    className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-dashed border-line-2 bg-panel-2 text-muted hover:border-brand/60"
                    aria-label="Choose a picture"
                  >
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <ImageIcon size={22} />
                    )}
                  </button>
                  <div className="space-y-2">
                    <p className="text-[12px] text-muted">Square works best. PNG, JPEG, WebP or GIF.</p>
                    <div className="flex gap-2">
                      <button type="button" className="btn btn-ghost h-8 px-3" onClick={() => fileInput.current?.click()}>
                        {image ? "Change picture" : "Choose picture"}
                      </button>
                      {image && (
                        <button type="button" className="btn btn-soft h-8 px-2.5" onClick={() => setImage(null)} aria-label="Remove picture">
                          <CloseIcon size={13} />
                        </button>
                      )}
                    </div>
                    {imageErr && <p className="text-[12px] text-down">{imageErr}</p>}
                  </div>
                  <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => (pickImage(e.target.files?.[0]), (e.target.value = ""))} />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name" count={name.length} max={LIMITS.name}>
                  <input className="field" maxLength={LIMITS.name} value={name} onChange={(e) => setName(e.target.value)} placeholder="Squid Ink" />
                </Field>
                <Field label="Ticker" count={symbol.length} max={LIMITS.symbol}>
                  <input className="field num uppercase" maxLength={LIMITS.symbol} value={symbol} onChange={(e) => setSymbol(e.target.value.replace(/\s/g, ""))} placeholder="SQUID" />
                </Field>
              </div>

              <Field label="Description" count={description.length} max={LIMITS.description}>
                <textarea className="field min-h-24 resize-y" maxLength={LIMITS.description} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is it, in a sentence or two." />
              </Field>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="X">
                  <input className="field" value={x} onChange={(e) => setX(e.target.value)} placeholder="@handle or post link" />
                </Field>
                <Field label="Telegram">
                  <input className="field" value={telegram} onChange={(e) => setTelegram(e.target.value)} placeholder="username or t.me link" />
                </Field>
                <Field label="Website">
                  <input className="field" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
                </Field>
              </div>

              <div className="flex items-center justify-end gap-3 pt-1">
                {identityProblems.length > 0 && (name || symbol) && <span className="text-[12px] text-muted">{identityProblems[0]}</span>}
                <button className="btn btn-brand h-10 min-w-36" disabled={identityProblems.length > 0} onClick={() => setStep(2)}>
                  Continue
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <h2 className="text-[18px] font-bold">Choose what it trades against.</h2>

              <div>
                <span className="label">Paired with</span>
                <div className="flex h-12 items-center gap-2.5 rounded-xl border border-line bg-panel-2 px-3.5">
                  <EthMark />
                  <span className="font-semibold">ETH</span>
                  <span className="text-muted">Ether</span>
                </div>
                <p className="mt-1.5 text-[12px] text-muted">Buyers pay in ETH in the coin’s Uniswap pool.</p>
              </div>

              <Field label="Creator fee wallet">
                <input className="field num h-12" value={feeWallet} onChange={(e) => setFeeWallet(e.target.value.trim())} placeholder={address ?? "0x"} spellCheck={false} />
                <span className="mt-1.5 block text-[12px] text-muted">
                  {otherWallet ? "Fees go to this wallet. Setting it takes a second signature right after the launch." : "Defaults to your wallet."}
                </span>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Creator fee">
                  <span className="relative block">
                    <input className="field num h-12 pr-9" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value.replace(",", "."))} placeholder="0" />
                    <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted">%</span>
                  </span>
                  <span className={`mt-1.5 block text-[12px] ${feeError ? "text-down" : "text-muted"}`}>{feeError || `Up to ${MAX_FEE.toFixed(1)}% of each trade, paid to you in ETH.`}</span>
                </Field>
                <Field label="Opening buy">
                  <span className="relative block">
                    <input className="field num h-12 pr-12" inputMode="decimal" value={devBuy} onChange={(e) => setDevBuy(e.target.value.replace(",", "."))} placeholder="0" />
                    <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted">ETH</span>
                  </span>
                  <span className={`mt-1.5 block text-[12px] ${devError ? "text-down" : "text-muted"}`}>
                    {devError || `Optional. Buys first, in the same transaction as the launch${maxDevBuy !== undefined ? `, up to ${eth(Number(maxDevBuy) / 1e18)} ETH` : ""}.`}
                  </span>
                </Field>
              </div>

              <p className="text-[12px] leading-relaxed text-muted">
                {launchFee !== undefined ? `Launch fee ${eth(Number(launchFee) / 1e18)} ETH. ` : ""}
                {startMcap !== undefined ? `Your coin opens in its Uniswap pool at about ${money(startMcap, usd)} market cap, with the liquidity locked for good. ` : ""}
                {snipeBps !== undefined && snipeBps > 0 ? `Buys pay an anti-snipe fee for the first ${snipeWindow} seconds, starting at ${bps(snipeBps)} and falling to zero. ` : ""}
                {platformBps !== undefined ? `Every trade also pays a ${bps(platformBps)} platform fee. ` : ""}
                You can lower your creator fee later, never raise it.
              </p>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                <button className="btn h-11 px-3 text-muted hover:text-text" onClick={() => setStep(1)} disabled={status?.kind === "busy"}>
                  <ChevronLeft size={14} /> Back
                </button>
                {!address || chainId !== chain.id ? (
                  <ConnectButton compact />
                ) : (
                  <button className="btn btn-brand h-11 min-w-48" disabled={problems.length > 0 || status?.kind === "busy" || !cfg} onClick={launch}>
                    {status?.kind === "busy" ? "Working…" : `Launch · ${launchFee !== undefined ? eth(Number(launchFee + devWei) / 1e18) : "…"} ETH`}
                  </button>
                )}
              </div>
              {problems.length > 0 && !feeError && !devError && <p className="text-right text-[12px] text-muted">{problems[0]}</p>}
              {status && (
                <p className={`text-right text-[12px] ${status.kind === "err" ? "text-down" : "text-muted"}`}>
                  {status.text}{" "}
                  {status.hash && (
                    <a href={txUrl(status.hash)} target="_blank" rel="noreferrer" className="underline">
                      view
                    </a>
                  )}
                </p>
              )}
            </div>
          )}
        </section>

        <aside className="lg:sticky lg:top-10">
          <div className="mb-2 px-1 text-[12px] text-muted">On the board</div>
          <div className="card p-5">
            <div className="flex items-start gap-3">
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="" className="size-12 rounded-xl object-cover" />
              ) : (
                <CoinAvatar token={seed} size={48} />
              )}
              <div className="min-w-0">
                <div className="truncate text-[16px] font-bold">{name || "Your coin"}</div>
                <div className="mt-0.5 flex items-center gap-2 text-[12px] text-muted">
                  {symbol.toUpperCase() || "TICKER"}
                  <span className="chip">ETH pair</span>
                </div>
              </div>
            </div>
            <p className="mt-4 line-clamp-4 text-[13px] break-words text-muted">{description || "A line or two about the coin goes here."}</p>
            {(x || telegram || website) && (
              <div className="mt-3 flex gap-2 text-muted">
                {x && <XLogo size={15} />}
                {telegram && <SendIcon size={15} />}
                {website && <GlobeIcon size={15} />}
              </div>
            )}
            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-[12px]">
              <Mini label="Supply">1,000,000,000</Mini>
              <Mini label="Opens at">{startMcap !== undefined ? money(startMcap, usd) : "…"}</Mini>
              <Mini label="Creator fee">{feeError ? "–" : bps(feeBps)}</Mini>
              <Mini label="Launch fee">{launchFee !== undefined ? `${eth(Number(launchFee) / 1e18)} ETH` : "…"}</Mini>
            </dl>
          </div>
        </aside>
      </div>
      <Footer />
    </div>
  );
}

function Steps({ step, onStep }: { step: 1 | 2; onStep: (s: 1 | 2) => void }) {
  return (
    <div className="flex items-center gap-2 text-[12px]">
      {(["Identity", "Economics"] as const).map((label, i) => {
        const n = (i + 1) as 1 | 2;
        const done = step > n;
        return (
          <button key={label} className={`flex items-center gap-1.5 ${step === n ? "font-semibold text-text" : "text-muted"}`} onClick={() => onStep(n)}>
            {i > 0 && <span className="mr-1 h-px w-5 bg-line-2" />}
            <span className={`grid size-5 place-items-center rounded-full border text-[11px] ${step === n ? "border-text bg-text text-bg" : done ? "border-up text-up" : "border-line-2"}`}>
              {done ? <CheckIcon size={11} /> : n}
            </span>
            {label}
          </button>
        );
      })}
    </div>
  );
}

function Field({ label, count, max, children }: { label: string; count?: number; max?: number; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {max !== undefined && (
        <span className={`num mt-1 block text-[11px] ${count! >= max ? "text-warn" : "text-faint"}`}>
          {count}/{max}
        </span>
      )}
    </label>
  );
}

function EthMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="16" fill="#627eea" />
      <path d="M16 5v8.1l6.9 3.1L16 5Z" fill="#fff" fillOpacity=".6" />
      <path d="M16 5 9.1 16.2l6.9-3.1V5Z" fill="#fff" />
      <path d="M16 21.5v5.5l6.9-9.6-6.9 4.1Z" fill="#fff" fillOpacity=".6" />
      <path d="M16 27v-5.5l-6.9-4.1L16 27Z" fill="#fff" />
      <path d="m16 20.2 6.9-4-6.9-3.1v7.1Z" fill="#fff" fillOpacity=".2" />
      <path d="m9.1 16.2 6.9 4v-7.1l-6.9 3.1Z" fill="#fff" fillOpacity=".6" />
    </svg>
  );
}

function Mini({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="num mt-0.5 font-medium">{children}</dd>
    </div>
  );
}
