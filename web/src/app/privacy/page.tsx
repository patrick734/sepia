import type { Metadata } from "next";
import Link from "next/link";
import { DocShell } from "@/components/doc-shell";
import { Contact, LEGAL_UPDATED, WE } from "@/components/legal";
import { chain, IPFS_GATEWAY, RPC_URL, SITE_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Privacy policy" };

const TOC = [
  { id: "short", label: "In short" },
  { id: "chain", label: "Public blockchain data" },
  { id: "uploads", label: "Pictures and links" },
  { id: "logs", label: "Server logs" },
  { id: "browser", label: "Your browser" },
  { id: "others", label: "Other services" },
  { id: "rights", label: "Your choices" },
  { id: "changes", label: "Changes and contact" },
];

const host = (u: string) => {
  try {
    return new URL(u).host;
  } catch {
    return u;
  }
};

export default function PrivacyPage() {
  return (
    <DocShell title="Privacy policy" lead={`What ${SITE_NAME} learns about you, and what it does with it.`} updated={LEGAL_UPDATED} toc={TOC}>
      <h2 id="short">In short</h2>
      <p>
        {SITE_NAME} is run by {WE}. There are no accounts, no sign-ups, no cookies, no advertising and no analytics trackers. We never ask for your name, email
        or keys. Your wallet address and transactions are public on the {chain.name} network, and the site shows them like any block explorer does.
      </p>

      <h2 id="chain">Public blockchain data</h2>
      <p>
        When you launch or trade, your wallet address, the amounts and the time are recorded on the {chain.name} blockchain, which anyone can read. Our server
        reads these public records to build the coin lists, charts, trade history, analytics and earnings shown on the site. We cannot change or delete data on
        the blockchain.
      </p>

      <h2 id="uploads">Pictures and links</h2>
      <p>
        When you launch a coin, the picture and the X, Telegram and website links you enter are sent to our server and stored there so the site can show them.
        They are public as soon as the coin launches, and they stay for as long as the coin is shown. Uploads that are never used for a launch are deleted after
        about two days. Name, ticker and description are written to the blockchain itself.
      </p>

      <h2 id="logs">Server logs</h2>
      <p>
        Like most websites, our server sees your IP address and browser details with each request. We use the IP address to limit how many pictures can be
        uploaded per hour; that count is kept in memory only. Our web server may write IP addresses, the requested address and browser details into error and
        security logs, which are kept for a limited time to keep the site running and safe, and are not used to track you.
      </p>

      <h2 id="browser">Your browser</h2>
      <p>
        The site keeps a few settings in your browser&apos;s local storage: light or dark theme, grid or list view, whether you have seen the welcome message,
        and which wallet you connected. They stay on your device and are not sent to us. Clearing your browser&apos;s site data removes them.
      </p>

      <h2 id="others">Other services</h2>
      <p>Your browser also talks to services we do not run, which see your IP address under their own privacy policies:</p>
      <ul>
        <li>your wallet;</li>
        <li>the {chain.name} RPC provider at {host(RPC_URL)}, which the site uses to read the blockchain and send your transactions;</li>
        <li>the IPFS gateway at {host(IPFS_GATEWAY)}, for coins whose picture is stored on IPFS;</li>
        <li>image hosts such as GeckoTerminal&apos;s, for pictures of coins in the Terminal;</li>
        <li>block explorers, X, Telegram and coin websites, when you follow a link to them.</li>
      </ul>
      <p>
        Our server looks up the ETH to US dollar price from a public price feed, and Terminal market data from GeckoTerminal. Those requests carry nothing
        about you. When you ask for a swap price or quote in the Terminal, our server passes the coin, the amount and your wallet address to 0x to find a
        route; 0x handles them under its own privacy policy. We do not keep them. The server runs on a cloud hosting
        provider that stores the data above on our behalf.
      </p>

      <h2 id="rights">Your choices</h2>
      <p>
        You can use the site without uploading anything. If you want a picture or link you submitted taken down, or have a question about your data, contact us
        and we will reply. Depending on where you live, you may have legal rights to access or delete personal data we hold; data on the blockchain is outside
        our control. The site is not meant for anyone under 18.
      </p>

      <h2 id="changes">Changes and contact</h2>
      <p>
        We will update this page if what we collect changes; the date at the top shows the latest version. Contact: <Contact />. See also the{" "}
        <Link href="/terms">Terms of use</Link>.
      </p>
    </DocShell>
  );
}
