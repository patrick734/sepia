import type { Metadata } from "next";
import Link from "next/link";
import { DocShell } from "@/components/doc-shell";
import { Fig } from "@/components/live-config";
import { addressUrl, BUYBURN, chain, EXPLORER_URL, LAUNCHPAD, ROUTER, SITE_NAME, SUPPLY } from "@/lib/config";

export const metadata: Metadata = { title: "Docs", description: `How ${SITE_NAME} works: launching, fees, anti-sniper, locked liquidity and earnings.` };

const TOC = [
  { id: "overview", label: "Overview" },
  { id: "launch", label: "Launching a coin" },
  { id: "fees", label: "Fees" },
  { id: "creator-fees", label: "Creator fees" },
  { id: "anti-sniper", label: "Anti-sniper" },
  { id: "liquidity", label: "Liquidity" },
  { id: "trading", label: "Trading" },
  { id: "terminal", label: "Terminal" },
  ...(BUYBURN ? [{ id: "buyback", label: "Buyback and burn" }] : []),
  { id: "pictures", label: "Pictures and links" },
  { id: "operators", label: "What the operators can change" },
  { id: "contracts", label: "Contracts" },
  { id: "before-you-trade", label: "Before you trade" },
  { id: "faq", label: "FAQ" },
];

const supply = SUPPLY.toLocaleString("en-US");

export default function DocsPage() {
  return (
    <DocShell title="Docs" lead={`How ${SITE_NAME} works, start to finish. Figures in bold are read live from the launchpad contract.`} toc={TOC}>
      <h2 id="overview">Overview</h2>
      <p>
        {SITE_NAME} launches coins on {chain.name}. Each coin goes straight into its own Uniswap v4 pool, paired with ETH. There is no bonding curve and no
        migration step: the pool is the market from the first second.
      </p>
      <ul>
        <li>Every coin has a fixed supply of {supply}, all of it placed in the pool at launch.</li>
        <li>The liquidity is locked by the launchpad contract. Nobody can remove it, including the creator and the operators.</li>
        <li>Creators can set a creator fee of up to 10% on every trade, paid to them in ETH.</li>
        <li>An anti-sniper fee protects the first seconds after launch from bots.</li>
      </ul>

      <h2 id="launch">Launching a coin</h2>
      <ol>
        <li>
          Open <Link href="/create">Launch a coin</Link> and connect a wallet on {chain.name}.
        </li>
        <li>Give it a name (up to 32 characters), a ticker (up to 12), a picture, a description and any links.</li>
        <li>Set the creator fee, the wallet the fees go to and, if you like, an opening buy.</li>
        <li>Sign the transaction. The coin, its pool and its liquidity are created in that one transaction.</li>
      </ol>
      <p>
        Launching costs <Fig k="launchFee" /> plus gas. Coins open at a market cap of <Fig k="openingMcap" />.
      </p>
      <h3>Opening buy</h3>
      <p>
        The creator can buy in the launch transaction itself, up to <Fig k="maxDevBuy" />. Nobody can trade before it, so it pays no anti-sniper fee. It pays
        the platform fee like any other buy. The bought coins go to the creator&apos;s wallet, and the opening buy is shown on the coin&apos;s page.
      </p>
      <h3>Fee wallet</h3>
      <p>
        Creator fees go to the launching wallet unless you pick another. Picking another wallet takes a second signature right after the launch. If that second
        step fails, the coin is still live and fees go to the launching wallet.
      </p>

      <h2 id="fees">Fees</h2>
      <table>
        <thead>
          <tr>
            <th>Fee</th>
            <th>Amount</th>
            <th>Paid on</th>
            <th>Goes to</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Launch fee</td>
            <td>
              <Fig k="launchFee" />
            </td>
            <td>Each launch</td>
            <td>Platform</td>
          </tr>
          <tr>
            <td>Platform fee</td>
            <td>
              <Fig k="platformFee" />
            </td>
            <td>Every buy and sell</td>
            <td>Platform</td>
          </tr>
          <tr>
            <td>Creator fee</td>
            <td>0 to 10%, set at launch</td>
            <td>Every buy and sell</td>
            <td>The coin&apos;s fee wallet</td>
          </tr>
          <tr>
            <td>Anti-sniper fee</td>
            <td>
              <Fig k="snipeFee" /> falling to 0
            </td>
            <td>
              Buys in the first <Fig k="snipeWindow" />
            </td>
            <td>Platform</td>
          </tr>
        </tbody>
      </table>
      <p>
        Fees are taken in ETH: from the ETH going in on a buy, from the ETH coming out on a sell. The fees a coin pays are fixed when it launches, so later
        changes to the launchpad&apos;s settings never touch coins that are already live. All fees together never take more than 99% of a trade.
      </p>

      <h2 id="creator-fees">Creator fees</h2>
      <p>
        Creator fees build up in the launchpad contract as ETH owed to the fee wallet. Collect them on the <Link href="/earnings">Earnings</Link> page. The
        contract&apos;s <code>claim</code> can be called by anyone, but the ETH only ever goes to the wallet it is owed to.
      </p>
      <ul>
        <li>
          <strong>Lower, never raise.</strong> The fee wallet can lower a coin&apos;s creator fee at any time with <code>lowerTaxes</code>. It can never be raised.
        </li>
        <li>
          <strong>Hand it over.</strong> The fee wallet can pass the coin&apos;s future fees to another wallet with <code>setCreator</code>.
        </li>
      </ul>
      <p>
        Both are called on the launchpad contract from the explorer&apos;s Write contract tab, connected with the fee wallet. Fees already earned stay with the
        wallet that earned them.
      </p>

      <h2 id="anti-sniper">Anti-sniper</h2>
      <p>
        For the first <Fig k="snipeWindow" /> after launch, buys pay an extra fee that starts at <Fig k="snipeFee" /> and falls in a straight line to zero. A
        bot that buys in the launch block pays almost all of its ETH in fees; a buyer a few seconds later pays much less; after the window it is gone. Sells
        never pay it. The coin page and the trade panel show the fee that applies right now.
      </p>

      <h2 id="liquidity">Liquidity</h2>
      <p>
        At launch the whole supply is placed in the pool as one position owned by the launchpad contract. The contract refuses every attempt to remove
        liquidity from its pools, and refuses to let anyone else add a position, so the liquidity stays where it is for good. There is no team allocation and
        no mint function: the coin contract is a plain ERC-20 with no owner.
      </p>

      <h2 id="trading">Trading</h2>
      <p>
        Buy and sell on a coin&apos;s page. The site quotes each trade with the Uniswap v4 quoter and sends it through the {SITE_NAME} router with your minimum
        amount and a deadline, so a trade that would fill worse than your slippage setting fails instead. Selling needs a one-time approval of the coin. Pools
        only take exact-input trades: you choose how much you pay, not exactly how much you receive.
      </p>

      <h2 id="terminal">Terminal</h2>
      <p>
        The <Link href="/terminal">Terminal</Link> lists every coin trading on {chain.name}, from every DEX, not only coins launched here: trending pairs, new
        pairs and the busiest pairs, with price, volume, liquidity and a chart for each. The list and charts come from GeckoTerminal and refresh every
        30 seconds or so.
      </p>
      <ul>
        <li>
          Coins launched on {SITE_NAME} are marked, and open their own coin page. They trade through the launchpad as above, with the launchpad&apos;s
          platform and creator fees and no extra terminal fee.
        </li>
        <li>
          Every other coin can be bought and sold with ETH right on its page. The swap is routed by 0x across {chain.name} DEXes to the best price it finds,
          and you sign it in your wallet like any other trade. Selling needs an approval of the coin for 0x&apos;s swap contract.
        </li>
        <li>
          Every terminal buy and sell pays a protocol fee to {SITE_NAME}, shown in the swap box before you trade. It is taken in ETH: from the ETH you pay
          on a buy, and from the ETH you receive on a sell. The amount you are shown already has it taken off.
        </li>
        <li>Some coins charge their own transfer tax on top. Your slippage setting caps how much less than the quote you can receive.</li>
      </ul>
      <p>
        Coins from elsewhere are listed automatically and are not checked or endorsed by {SITE_NAME}. A familiar name or picture does not mean the project
        behind it is involved.
      </p>

      {BUYBURN && (
        <>
          <h2 id="buyback">Buyback and burn</h2>
          <p>
            The platform fee on every trade, launch fees and Terminal swap fees all go to the buyback contract. It splits them at a fixed share: one part
            buys {SITE_NAME}&apos;s platform token in its own pool and sends it to the dead address, where no one can ever move it; the other part goes to the{" "}
            {SITE_NAME} team wallet. The share, what has been burned and what is waiting are shown live on the <Link href="/buyback">Buyback</Link> page.
          </p>
          <ul>
            <li>
              <strong>Anyone can run it.</strong> The contract&apos;s <code>buyAndBurn</code> is open to everyone. It pays the caller nothing, so there is no
              reason to run it except to burn.
            </li>
            <li>
              <strong>A little at a time.</strong> Each run moves the price by at most about 1%, and whatever it doesn&apos;t spend waits for the next run.
              That is less than the 1% platform fee a trader pays on each side, so buying just before a run and selling just after it loses money.
            </li>
            <li>
              <strong>An ordinary buy.</strong> A buyback pays the same fees as any other buy, and waits until the platform token&apos;s anti-sniper window
              is over.
            </li>
          </ul>
        </>
      )}

      <h2 id="pictures">Pictures and links</h2>
      <p>
        Pictures, X, Telegram and website links are stored by the site and referenced from the coin&apos;s launch transaction. Name, ticker and description are
        written on chain. Pictures are limited to PNG, JPEG, GIF or WebP up to 1 MB. The site may hide a coin from its pages, for example for illegal content
        or impersonation, but hiding a coin does not stop it trading in its pool.
      </p>

      <h2 id="operators">What the operators can change</h2>
      <p>The launchpad has an owner. The owner can change settings for future launches only:</p>
      <ul>
        <li>the launch fee, the platform fee (never above 2%), the anti-sniper fee and window (never above 99% or 10 minutes), the opening market cap and the opening buy limit;</li>
        <li>pausing new launches;</li>
        <li>the wallet that receives platform fees.</li>
      </ul>
      {BUYBURN && (
        <p>
          The buyback contract also has an owner, who can set the platform token once, change the share that is burned for fees earned from then on, and
          change the team wallet. It cannot take the ETH that is waiting to be burned, and it cannot move burned tokens.
        </p>
      )}
      <p>
        The owner cannot touch live coins: not their fees, not their liquidity, not anyone&apos;s balance or earned fees. Pausing stops new launches only;
        trading never stops.
      </p>

      <h2 id="contracts">Contracts</h2>
      <p>{BUYBURN ? "The contracts are" : "Both contracts are"} verified on the {chain.name} explorer.</p>
      <ul>
        <li>
          Launchpad (Uniswap v4 hook): <a href={addressUrl(LAUNCHPAD)} target="_blank" rel="noreferrer">{LAUNCHPAD}</a>
        </li>
        <li>
          Router: <a href={addressUrl(ROUTER)} target="_blank" rel="noreferrer">{ROUTER}</a>
        </li>
        {BUYBURN && (
          <li>
            Buyback and burn: <a href={addressUrl(BUYBURN)} target="_blank" rel="noreferrer">{BUYBURN}</a>
          </li>
        )}
        <li>
          Explorer: <a href={EXPLORER_URL} target="_blank" rel="noreferrer">{EXPLORER_URL.replace(/^https?:\/\//, "")}</a>
        </li>
      </ul>
      <div className="callout">
        The contracts have not had an independent audit yet.
      </div>

      <h2 id="before-you-trade">Before you trade</h2>
      <ul>
        <li>Anyone can launch a coin. A coin&apos;s name, picture or links do not mean any person, brand or project is behind it.</li>
        <li>Prices of new coins move fast in both directions. Check the chart, the trades and the creator before you buy.</li>
        <li>Creators can sell the coins they bought in the opening buy at any time.</li>
        <li>Smart contracts can have bugs. Transactions on {chain.name} are final and cannot be reversed.</li>
        <li>You are responsible for your wallet, your keys, and the taxes and laws that apply to you.</li>
      </ul>
      <p>
        Nothing on {SITE_NAME} is financial advice. See the <Link href="/terms">Terms of use</Link>.
      </p>

      <h2 id="faq">FAQ</h2>
      <h3>Is {SITE_NAME} part of Ink, Kraken or Uniswap?</h3>
      <p>No. It is an independent project that uses the {chain.name} network and Uniswap v4 pools.</p>
      <h3>Can a creator pull the liquidity?</h3>
      <p>No. The launchpad contract holds the position and refuses every removal.</p>
      <h3>Can a creator raise the fee after launch?</h3>
      <p>No. It can only go down.</p>
      <h3>Why did my buy right after launch cost so much?</h3>
      <p>The anti-sniper fee was still running. It falls to zero over the window; the trade panel shows the current rate before you sign.</p>
      <h3>Where are my creator fees?</h3>
      <p>
        On the <Link href="/earnings">Earnings</Link> page, connected with the fee wallet. Claim them in one transaction.
      </p>
      <h3>Can I trade these coins elsewhere?</h3>
      <p>Yes. The pools are ordinary Uniswap v4 pools, so any router or aggregator that supports v4 hooks can reach them. The same fees apply everywhere.</p>
    </DocShell>
  );
}
