"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BUYBURN, chain } from "@/lib/config";
import { useLiveFeed } from "@/lib/use-feed";
import { ConnectButton } from "./connect-button";
import { CandlesIcon, ChartIcon, FlameIcon, PlusIcon, RocketIcon, WalletIcon } from "./icons";
import { Logo, Wordmark } from "./logo";
import { SearchBox } from "./search-box";
import { ThemeToggle } from "./theme-toggle";

export const NAV = [
  { href: "/create", label: "Launch a coin", short: "Launch", Icon: PlusIcon },
  { href: "/", label: "Launches", short: "Launches", Icon: RocketIcon },
  { href: "/terminal", label: "Terminal", short: "Terminal", Icon: CandlesIcon },
  { href: "/analytics", label: "Analytics", short: "Analytics", Icon: ChartIcon },
  { href: "/earnings", label: "Earnings", short: "Earnings", Icon: WalletIcon },
];

/** Only in the desktop rail: the phone tab bar keeps its five tabs, and the footer links here too. */
const DESKTOP_NAV = BUYBURN ? [{ href: "/buyback", label: "Buyback", Icon: FlameIcon }] : [];

const SMALL_LINKS = [
  { href: "/docs", label: "Docs" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
];

export const isActive = (path: string, href: string) => (href === "/" ? path === "/" || path.startsWith("/coin/") : path.startsWith(href));

/** Desktop: fixed left rail. Phones get the top bar and bottom tabs instead. */
export function Sidebar() {
  const path = usePathname();
  const live = useLiveFeed();
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[216px] flex-col border-r border-line bg-bg px-3 py-4 lg:flex">
        <Link href="/" className="mb-5 flex items-center gap-2 px-2">
          <Logo size={22} />
          <Wordmark className="text-[16px]" />
        </Link>
        <SearchBox />
        <nav className="mt-4 space-y-0.5">
          {[...NAV, ...DESKTOP_NAV].map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className={`flex h-9 items-center gap-2.5 rounded-xl px-2.5 font-medium transition ${isActive(path, href) ? "bg-panel-2 text-text" : "text-muted hover:bg-panel hover:text-text"}`}
            >
              <Icon size={16} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-3">
          <div className="flex gap-3 px-2 text-[12px] text-muted">
            {SMALL_LINKS.map(({ href, label }) => (
              <Link key={href} href={href} className={`hover:text-text ${path.startsWith(href) ? "text-text" : ""}`}>
                {label}
              </Link>
            ))}
          </div>
          <div className="flex items-center justify-between px-1 text-[12px] text-muted">
            <span className="flex items-center gap-1.5" title={live ? "Live updates on" : "Reconnecting to live updates"}>
              <span className={`size-1.5 rounded-full ${live ? "bg-up" : "bg-warn"}`} />
              {chain.name}
            </span>
            <ThemeToggle />
          </div>
          <div className="[&>div]:w-full [&_button]:w-full">
            <ConnectButton />
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <Logo size={20} />
          <Wordmark className="text-[15px]" />
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <ConnectButton compact />
        </div>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.map(({ href, short, Icon }) => (
          <Link key={href} href={href} className={`flex h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive(path, href) ? "text-text" : "text-muted"}`}>
            <Icon size={18} />
            {short}
          </Link>
        ))}
      </nav>
    </>
  );
}
