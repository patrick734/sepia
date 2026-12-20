"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { chain, SITE_NAME } from "@/lib/config";
import { CheckIcon, CoinsIcon, LockIcon, ShieldIcon } from "./icons";
import { Logo, Wordmark } from "./logo";

/** Bump the version when the Terms change in a way people should agree to again. */
const KEY = "welcome-accepted-v1";
/** Pages people need to read before agreeing, so the welcome stays out of their way there. */
const READING = ["/terms", "/privacy", "/docs"];

const TILES = [
  { Icon: CoinsIcon, value: "1 tx", label: "coin, pool and liquidity" },
  { Icon: LockIcon, value: "Locked", label: "liquidity, for good" },
  { Icon: ShieldIcon, value: "Up to 10%", label: "creator fee, paid in ETH" },
];

/** Decorative glass bubbles in the header: [left %, top %, size px, drift x, drift y, delay s]. */
const BUBBLES: [number, number, number, number, number, number][] = [
  [12, 30, 26, 8, -12, 0],
  [80, 22, 18, -6, -9, 1.2],
  [70, 62, 34, -10, -6, 2.1],
  [22, 70, 14, 6, -8, 0.6],
  [90, 58, 10, -4, -10, 1.7],
];

export function Welcome() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(KEY) === "1";
    } catch {}
    setOpen(!seen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || READING.some((p) => path.startsWith(p))) return null;

  const enter = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
    setOpen(false);
  };

  return (
    <div
      className="welcome-backdrop fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-md sm:items-center sm:p-4"
      role="dialog"
      aria-modal
      aria-labelledby="welcome-title"
    >
      <div className="welcome-card max-h-[94dvh] w-full max-w-[500px] overflow-y-auto rounded-t-3xl border border-line bg-panel shadow-2xl sm:rounded-3xl">
        <div className="welcome-hero relative h-[196px] overflow-hidden">
          <div className="welcome-grid absolute inset-0" />
          {BUBBLES.map(([x, y, s, dx, dy, d], i) => (
            <span
              key={i}
              className="welcome-bubble"
              style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, animationDelay: `${d}s`, ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px` }}
            />
          ))}
          <div className="absolute inset-0 grid place-items-center">
            <div className="relative grid place-items-center">
              <div className="welcome-glow absolute size-40 rounded-full" />
              <div className="welcome-float relative">
                <Logo size={92} />
              </div>
            </div>
          </div>
          <div className="absolute inset-x-0 bottom-4 flex justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel/80 px-3 py-1 text-[11px] font-medium backdrop-blur">
              <span className="size-1.5 rounded-full bg-up" />
              Live on {chain.name}
            </span>
          </div>
        </div>

        <div className="px-6 pt-5 pb-6 sm:px-7">
          <h2 id="welcome-title" className="text-center text-[26px] leading-tight font-bold tracking-tight">
            Welcome to <Wordmark />
          </h2>
          <p className="mx-auto mt-2 max-w-[360px] text-center text-[14px] leading-relaxed text-muted">
            Launch a coin on {chain.name} in one transaction, and trade it in its own Uniswap pool from the first second.
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2">
            {TILES.map(({ Icon, value, label }) => (
              <div key={value} className="rounded-2xl border border-line bg-panel-2 px-3 py-3 text-center">
                <span className="mx-auto grid size-8 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-brand">
                  <Icon size={16} />
                </span>
                <div className="mt-2 text-[15px] font-bold tracking-tight">{value}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-muted">{label}</div>
              </div>
            ))}
          </div>

          <button
            type="button"
            role="checkbox"
            aria-checked={agreed}
            onClick={() => setAgreed((a) => !a)}
            className={`mt-5 flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${agreed ? "border-brand bg-[color-mix(in_srgb,var(--brand)_8%,transparent)]" : "border-line hover:border-[color-mix(in_srgb,var(--brand)_50%,var(--line))]"}`}
          >
            <span className={`grid size-5 shrink-0 place-items-center rounded-md border transition ${agreed ? "border-brand bg-brand text-brand-ink" : "border-line bg-panel-2"}`}>
              {agreed && <CheckIcon size={13} />}
            </span>
            <span className="text-[13px] leading-snug">
              I&apos;m 18 or older and agree to the{" "}
              <Link href="/terms" onClick={(e) => e.stopPropagation()} className="font-medium text-brand hover:underline">
                Terms
              </Link>{" "}
              and{" "}
              <Link href="/privacy" onClick={(e) => e.stopPropagation()} className="font-medium text-brand hover:underline">
                Privacy policy
              </Link>
              .
            </span>
          </button>

          <button type="button" onClick={enter} disabled={!agreed} className="btn btn-brand mt-3 h-12 w-full text-[15px] disabled:cursor-not-allowed disabled:opacity-40">
            Enter {SITE_NAME}
          </button>

          <div className="mt-4 flex flex-col items-center gap-1.5 text-center text-[12px] text-muted sm:flex-row sm:justify-between sm:text-left">
            <span>Coins are launched by users, not by {SITE_NAME}.</span>
            <Link href="/docs" className="font-medium whitespace-nowrap hover:text-text">
              How it works →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
