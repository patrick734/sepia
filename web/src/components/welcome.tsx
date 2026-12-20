"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { chain, SITE_NAME } from "@/lib/config";
import { CoinsIcon, LockIcon, ShieldIcon } from "./icons";
import { Logo, Wordmark } from "./logo";

/** Bump the version when the Terms change in a way people should agree to again. */
const KEY = "welcome-accepted-v1";
/** Pages people need to read before agreeing, so the welcome stays out of their way there. */
const READING = ["/terms", "/privacy", "/docs"];

const POINTS = [
  { Icon: CoinsIcon, title: "One transaction to launch", text: `Your coin, its Uniswap v4 pool and its liquidity are created together on ${chain.name}.` },
  { Icon: LockIcon, title: "Liquidity locked for good", text: "The launchpad contract holds every pool's liquidity and nobody can pull it." },
  { Icon: ShieldIcon, title: "Fees that only go down", text: "Creators earn up to 10% of each trade in ETH, and can lower it but never raise it." },
];

export function Welcome() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const checkId = useId();

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(KEY) === "1";
    } catch {}
    setOpen(!seen);
  }, []);

  if (!open || READING.some((p) => path.startsWith(p))) return null;

  const enter = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
    setOpen(false);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center" role="dialog" aria-modal aria-labelledby="welcome-title">
      <div className="card pop-in max-h-[92dvh] w-full max-w-[440px] overflow-y-auto p-6">
        <div className="flex items-center gap-3">
          <Logo size={44} />
          <div>
            <h2 id="welcome-title" className="text-[20px] leading-tight font-bold">
              Welcome to <Wordmark />
            </h2>
            <p className="text-[13px] text-muted">Launch and trade coins on {chain.name}.</p>
          </div>
        </div>

        <ul className="mt-5 space-y-3.5">
          {POINTS.map(({ Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-panel-2 text-brand">
                <Icon size={16} />
              </span>
              <div>
                <div className="text-[13px] font-semibold">{title}</div>
                <div className="text-[12px] leading-relaxed text-muted">{text}</div>
              </div>
            </li>
          ))}
        </ul>

        <p className="mt-5 rounded-xl border border-line bg-panel-2 px-3.5 py-3 text-[12px] leading-relaxed text-muted">
          Anyone can launch a coin here, and {SITE_NAME} does not vet them. Most new coins lose most or all of their value. Only use what you can afford to
          lose.
        </p>

        <label htmlFor={checkId} className="mt-4 flex cursor-pointer gap-2.5 text-[12px] leading-relaxed">
          <input id={checkId} type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]" />
          <span>
            I am 18 or older and agree to the{" "}
            <Link href="/terms" className="text-brand underline underline-offset-2">
              Terms of use
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-brand underline underline-offset-2">
              Privacy policy
            </Link>
            .
          </span>
        </label>

        <button type="button" onClick={enter} disabled={!agreed} className="btn btn-brand mt-4 h-11 w-full disabled:cursor-not-allowed disabled:opacity-50">
          Enter {SITE_NAME}
        </button>
        <Link href="/docs" className="mt-3 block text-center text-[12px] text-muted hover:text-text">
          Read how it works first
        </Link>
      </div>
    </div>
  );
}
