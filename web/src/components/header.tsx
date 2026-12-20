"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { chain, SITE_NAME } from "@/lib/config";
import { useLiveFeed } from "@/lib/use-feed";
import { ConnectButton } from "./connect-button";
import { Logo } from "./logo";

const NAV = [
  { href: "/", label: "Terminal" },
  { href: "/create", label: "Launch" },
  { href: "/earnings", label: "Earnings" },
];

export function Header() {
  const path = usePathname();
  const router = useRouter();
  const live = useLiveFeed();
  const [q, setQ] = useState("");

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
      <div className="flex h-12 items-center gap-4 px-3 sm:px-4">
        <Link href="/" className="flex items-center gap-2">
          <Logo />
          <span className="font-mono text-[15px] font-semibold tracking-tight">{SITE_NAME.toLowerCase()}</span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`tab ${path === n.href ? "tab-on" : ""}`}>
              {n.label}
            </Link>
          ))}
        </nav>
        <form
          className="ml-auto hidden max-w-xs flex-1 sm:block"
          onSubmit={(e) => {
            e.preventDefault();
            const v = q.trim();
            if (/^0x[0-9a-fA-F]{40}$/.test(v)) router.push(`/coin/${v.toLowerCase()}`);
            else if (v) router.push(`/?q=${encodeURIComponent(v)}`);
          }}
        >
          <input className="field h-8 py-0 text-[12px]" placeholder="Search name, ticker or address" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <span className="hidden items-center gap-1.5 text-[11px] text-muted lg:flex" title={live ? "Live updates on" : "Reconnecting to live updates"}>
          <span className={`size-1.5 rounded-full ${live ? "bg-up" : "bg-warn"}`} />
          {chain.name}
        </span>
        <div className="ml-auto sm:ml-0">
          <ConnectButton />
        </div>
      </div>
      <nav className="flex gap-1 border-t border-line px-3 py-1 md:hidden">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={`tab ${path === n.href ? "tab-on" : ""}`}>
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
