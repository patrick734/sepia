"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { BaseError, keccak256, parseEther, parseEventLogs, stringToHex } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { CoinAvatar } from "@/components/coin-avatar";
import { ConnectButton } from "@/components/connect-button";
import { Footer } from "@/components/footer";
import { CheckIcon, CloseIcon, GlobeIcon, ImageIcon, SendIcon, XLogo } from "@/components/icons";
import { launchpadAbi } from "@/lib/abi";
import { api } from "@/lib/api";
import { chain, LAUNCHPAD, SITE_NAME, SUPPLY, txUrl } from "@/lib/config";
import { bps, eth, money } from "@/lib/format";
import { squareImage } from "@/lib/image";
import { useEthUsd } from "@/lib/use-usd";

const MAX_TAX = 10;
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
  const [buyTax, setBuyTax] = useState(2);
  const [sellTax, setSellTax] = useState(2);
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

  const identityProblems = [
    !name.trim() && "Give it a name",
    !symbol.trim() && "Give it a ticker",
    imageErr,
    website.trim() && !/^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(website.trim()) && "Website: not a web address",
  ].filter(Boolean) as string[];
  const problems = [...identityProblems, devError, paused && "Launches are paused right now"].filter(Boolean) as string[];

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
            buyTaxBps: Math.round(buyTax * 100),
            sellTaxBps: Math.round(sellTax * 100),
          },
        ],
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
    <div>
      <h1 className="text-[28px] leading-tight font-bold sm:text-[36px]">Launch a coin on {SITE_NAME}.</h1>
      <p className="mt-2 max-w-xl text-muted">
        Two steps on Ink. Give it a name and a face, set its taxes, and its Uniswap pool opens the moment you sign. The liquidity is locked for good.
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
              <h2 className="text-[18px] font-bold">Set its taxes.</h2>
              <p className="-mt-3 text-[13px] text-muted">
                Taxes are taken in ETH on every trade and paid to you. You can lower them later, never raise them. Lower taxes usually mean more trading.
              </p>
              <div className="grid gap-5 sm:grid-cols-2">
                <TaxSlider label="Buy tax" value={buyTax} onChange={setBuyTax} />
                <TaxSlider label="Sell tax" value={sellTax} onChange={setSellTax} />
              </div>

              <Field label="Buy some yourself at launch (optional, ETH)">
                <input className="field num" inputMode="decimal" value={devBuy} onChange={(e) => setDevBuy(e.target.value.replace(",", "."))} placeholder="0" />
                <span className="mt-1.5 block text-[12px] text-muted">
                  Happens in the same transaction, before anyone else can buy. No tax or anti-sniper fee on it, only the platform fee.
                  {maxDevBuy !== undefined && ` Up to ${eth(Number(maxDevBuy) / 1e18)} ETH.`}
                </span>
              </Field>

              <dl className="num space-y-2 rounded-2xl bg-panel-2 p-4 text-[13px]">
                <Row label="Goes into">Uniswap v4 pool, liquidity locked</Row>
                <Row label="Opens at">{startMcap !== undefined ? `${money(startMcap, usd)} market cap` : "…"}</Row>
                <Row label="Platform fee">{platformBps !== undefined ? `${bps(platformBps)} per trade` : "…"}</Row>
                <Row label="Anti-sniper">{snipeBps !== undefined ? `${bps(snipeBps)} on buys, falling to 0 over ${snipeWindow}s` : "…"}</Row>
                <Row label="You send">{launchFee !== undefined ? `${eth(Number(launchFee + devWei) / 1e18)} ETH + gas` : "…"}</Row>
              </dl>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button className="btn btn-ghost h-10" onClick={() => setStep(1)} disabled={status?.kind === "busy"}>
                  Back
                </button>
                {!address || chainId !== chain.id ? (
                  <ConnectButton compact />
                ) : (
                  <button className="btn btn-brand h-10 min-w-40" disabled={problems.length > 0 || status?.kind === "busy" || !cfg} onClick={launch}>
                    {status?.kind === "busy" ? "Working…" : "Launch coin"}
                  </button>
                )}
              </div>
              {problems.length > 0 && <p className="text-right text-[12px] text-muted">{problems[0]}</p>}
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
              <Mini label="Creator tax">
                {bps(buyTax * 100)} buy · {bps(sellTax * 100)} sell
              </Mini>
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

function TaxSlider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block rounded-2xl border border-line p-4">
      <span className="flex items-baseline justify-between">
        <span className="text-[12px] font-medium text-muted">{label}</span>
        <span className="num text-[20px] font-bold">{value}%</span>
      </span>
      <input type="range" min={0} max={MAX_TAX} step={0.5} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-2 w-full accent-[var(--brand)]" />
      <span className="num flex justify-between text-[10px] text-faint">
        <span>0%</span>
        <span>{MAX_TAX}%</span>
      </span>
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

function Mini({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="num mt-0.5 font-medium">{children}</dd>
    </div>
  );
}
