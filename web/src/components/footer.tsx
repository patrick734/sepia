import Link from "next/link";
import { addressUrl, EXPLORER_URL, LAUNCHPAD, ROUTER, SITE_NAME } from "@/lib/config";
import { ArrowOut } from "./icons";
import { Logo } from "./logo";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-line pt-10 pb-28 lg:pb-12">
      <div className="grid gap-8 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-sm space-y-3">
          <div className="flex items-center gap-2">
            <Logo size={18} />
            <span className="font-bold">{SITE_NAME}</span>
          </div>
          <p className="text-[12px] leading-relaxed text-muted">
            Launch a coin on Ink straight into a Uniswap v4 pool whose liquidity can never be pulled. {SITE_NAME} is independent and not run by Ink, Kraken or
            Uniswap. Anyone can launch a coin here, so check what you buy.
          </p>
        </div>
        <FooterCol title="Launchpad">
          <Link href="/create">Launch a coin</Link>
          <Link href="/">Launches</Link>
          <Link href="/analytics">Analytics</Link>
          <Link href="/earnings">Earnings</Link>
        </FooterCol>
        <FooterCol title="On chain">
          <Ext href={addressUrl(LAUNCHPAD)}>Launchpad contract</Ext>
          <Ext href={addressUrl(ROUTER)}>Router contract</Ext>
          <Ext href={EXPLORER_URL}>Ink explorer</Ext>
        </FooterCol>
      </div>
    </footer>
  );
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-3 text-[12px] font-semibold">{title}</div>
      <div className="flex flex-col gap-2 text-[12px] text-muted [&>a:hover]:text-text">{children}</div>
    </div>
  );
}

const Ext = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">
    {children}
    <ArrowOut size={12} />
  </a>
);
