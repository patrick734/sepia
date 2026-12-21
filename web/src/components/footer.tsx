import Link from "next/link";
import { addressUrl, BUYBURN, chain, CONTACT_EMAIL, EXPLORER_URL, LAUNCHPAD, ROUTER, SITE_NAME, TELEGRAM_URL, X_URL } from "@/lib/config";
import { ArrowOut } from "./icons";
import { Logo, Wordmark } from "./logo";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-line pt-10 pb-28 lg:pb-12">
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
        <div className="max-w-sm space-y-3 sm:col-span-2 lg:col-span-1">
          <div className="flex items-center gap-2">
            <Logo size={18} />
            <Wordmark />
          </div>
          <p className="text-[12px] leading-relaxed text-muted">
            Launch a coin on {chain.name} straight into a Uniswap v4 pool whose liquidity can never be pulled. {SITE_NAME} is independent and not run by Ink,
            Kraken or Uniswap. Anyone can launch a coin here, so check what you buy.
          </p>
        </div>
        <FooterCol title="Launchpad">
          <Link href="/create">Launch a coin</Link>
          <Link href="/">Launches</Link>
          <Link href="/terminal">Terminal</Link>
          <Link href="/analytics">Analytics</Link>
          <Link href="/earnings">Earnings</Link>
          {BUYBURN && <Link href="/buyback">Buyback</Link>}
        </FooterCol>
        <FooterCol title="Resources">
          <Link href="/docs">Docs</Link>
          <Link href="/docs#faq">FAQ</Link>
          {X_URL && <Ext href={X_URL}>X</Ext>}
          {TELEGRAM_URL && <Ext href={TELEGRAM_URL}>Telegram</Ext>}
          {CONTACT_EMAIL && <a href={`mailto:${CONTACT_EMAIL}`}>Contact</a>}
        </FooterCol>
        <FooterCol title="Legal">
          <Link href="/terms">Terms of use</Link>
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/docs#before-you-trade">Before you trade</Link>
        </FooterCol>
        <FooterCol title="On chain">
          <Ext href={addressUrl(LAUNCHPAD)}>Launchpad contract</Ext>
          <Ext href={addressUrl(ROUTER)}>Router contract</Ext>
          {BUYBURN && <Ext href={addressUrl(BUYBURN)}>Buyback contract</Ext>}
          <Ext href={EXPLORER_URL}>{chain.name} explorer</Ext>
        </FooterCol>
      </div>
      <p className="mt-10 text-[11px] leading-relaxed text-muted">
        Coins launched here are made by their creators, not by {SITE_NAME}. Nothing on this site is financial advice.
      </p>
    </footer>
  );
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-3 text-[12px] font-semibold">{title}</div>
      <div className="flex flex-col items-start gap-2 text-[12px] text-muted [&>a:hover]:text-text">{children}</div>
    </div>
  );
}

const Ext = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">
    {children}
    <ArrowOut size={12} />
  </a>
);
