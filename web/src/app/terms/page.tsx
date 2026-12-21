import type { Metadata } from "next";
import Link from "next/link";
import { DocShell } from "@/components/doc-shell";
import { Contact, LEGAL_UPDATED, WE } from "@/components/legal";
import { chain, GOVERNING_LAW, SITE_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Terms of use" };

const TOC = [
  { id: "agreement", label: "Agreement" },
  { id: "eligibility", label: "Who can use it" },
  { id: "service", label: "What the site is" },
  { id: "coins", label: "Coins are made by users" },
  { id: "fees", label: "Fees" },
  { id: "content", label: "Your content" },
  { id: "conduct", label: "What you must not do" },
  { id: "risks", label: "Risks you accept" },
  { id: "third-parties", label: "Other services" },
  { id: "warranty", label: "No warranty" },
  { id: "liability", label: "Limits on liability" },
  { id: "indemnity", label: "Indemnity" },
  { id: "changes", label: "Changes" },
  ...(GOVERNING_LAW ? [{ id: "law", label: "Governing law" }] : []),
  { id: "contact", label: "Contact" },
];

export default function TermsPage() {
  return (
    <DocShell title="Terms of use" lead={`The rules for using ${SITE_NAME}. Please read them before you launch or trade.`} updated={LEGAL_UPDATED} toc={TOC}>
      <h2 id="agreement">Agreement</h2>
      <p>
        These terms are an agreement between you and {WE} (&quot;we&quot;, &quot;us&quot;). By using {SITE_NAME}, its pages or its API, you agree to them. If
        you do not agree, do not use the site.
      </p>

      <h2 id="eligibility">Who can use it</h2>
      <ul>
        <li>You must be at least 18 and able to enter into a binding agreement.</li>
        <li>
          You must not be the subject of sanctions, or located in, resident in or organised in a country or region subject to comprehensive sanctions, and you
          must not use the site on behalf of such a person.
        </li>
        <li>
          You must not use the site where launching or trading crypto assets is against the law. You are responsible for knowing and following the laws that
          apply to you, including tax.
        </li>
      </ul>

      <h2 id="service">What the site is</h2>
      <p>
        {SITE_NAME} is a website that helps you send transactions to public smart contracts on the {chain.name} network: a launchpad contract and a router,
        working with Uniswap v4, and a terminal that shows coins trading on {chain.name} and routes swaps of them through 0x. It is not an exchange, broker, custodian or financial adviser.
      </p>
      <ul>
        <li>We never hold your funds or your keys. You sign every transaction in your own wallet.</li>
        <li>Transactions on {chain.name} are final. We cannot cancel, reverse or refund them.</li>
        <li>
          The contracts keep working without this site. We may change, limit or stop the site at any time, for anyone, without notice. How the contracts
          behave is described in the <Link href="/docs">Docs</Link>.
        </li>
      </ul>

      <h2 id="coins">Coins are made by users</h2>
      <p>
        Every coin on {SITE_NAME} is launched by a user, not by us. We do not check, endorse or vouch for any coin, its creator, its name, its picture or its
        links. A coin&apos;s name or picture does not mean any person, brand or project is involved with it. Nothing on the site is investment, financial,
        legal or tax advice, or an offer or recommendation to buy or sell anything.
      </p>

      <h2 id="fees">Fees</h2>
      <p>
        Launching and trading pay the fees set out in the <Link href="/docs#fees">Docs</Link>, taken by the contracts in ETH, plus {chain.name} network fees.
        Swaps in the <Link href="/docs#terminal">Terminal</Link> pay the protocol fee shown in the swap box before you sign. Fees paid are not refundable.
      </p>

      <h2 id="content">Your content</h2>
      <p>
        You keep any rights you have in the names, tickers, descriptions, pictures and links you submit. You give us a worldwide, free, non-exclusive licence
        to store, copy and show them on the site and in previews for as long as the coin is shown. You promise that you have the right to submit them and that
        they do not break the law or anyone else&apos;s rights.
      </p>
      <p>You must not submit content that:</p>
      <ul>
        <li>infringes copyright, trademarks or other rights, or pretends to be a person, company, brand or project that is not involved;</li>
        <li>is sexual content involving minors, or promotes violence, terrorism or hatred against people for who they are;</li>
        <li>is fraudulent or misleading, or links to malware, phishing or scams;</li>
        <li>is otherwise illegal.</li>
      </ul>
      <p>
        We may hide any coin, picture or link from the site at our discretion, for example after a complaint. Hiding it from the site does not affect the coin
        on chain.
      </p>

      <h2 id="conduct">What you must not do</h2>
      <ul>
        <li>Use the site for fraud, money laundering, sanctions evasion or any other illegal purpose.</li>
        <li>Manipulate markets, including wash trading, spoofing or coordinated pump-and-dump schemes.</li>
        <li>Attack, overload or interfere with the site, its API or its infrastructure, or get around its limits.</li>
        <li>Exploit a bug to take funds that are not yours. If you find one, please tell us.</li>
      </ul>

      <h2 id="risks">Risks you accept</h2>
      <p>By using the site you accept that:</p>
      <ul>
        <li>coin prices are volatile and can change sharply and quickly;</li>
        <li>smart contracts can contain bugs; the {SITE_NAME} contracts have not been independently audited;</li>
        <li>networks, wallets and websites can fail, be slow or be attacked, and transactions can fail or cost more than expected;</li>
        <li>laws and regulation of crypto assets can change and may affect you;</li>
        <li>you alone decide what to launch, buy and sell, and you bear the result.</li>
      </ul>

      <h2 id="third-parties">Other services</h2>
      <p>
        The site relies on services we do not control, including the {chain.name} network, Uniswap v4, 0x, GeckoTerminal, the DEXes a swap is routed
        through, your wallet, RPC providers, block explorers and image gateways. Prices and figures in the Terminal come from them and can be late or wrong. Their own terms apply to them, and we are not responsible for them.
      </p>

      <h2 id="warranty">No warranty</h2>
      <p>
        The site, its contracts and its API are provided &quot;as is&quot; and &quot;as available&quot;, without warranties of any kind, express or implied,
        including that they will be accurate, secure, uninterrupted or free of errors. Prices, charts and figures on the site may be delayed or wrong.
      </p>

      <h2 id="liability">Limits on liability</h2>
      <p>
        To the fullest extent the law allows, we are not liable for any indirect, incidental, special or consequential loss, or for any loss of funds, coins,
        profits, data or opportunity, arising from your use of the site or the contracts, however caused. Where liability cannot be excluded, our total
        liability is limited to the greater of the fees you paid to the platform in the three months before the claim or 100 US dollars. Nothing in these terms
        limits liability that cannot be limited by law.
      </p>

      <h2 id="indemnity">Indemnity</h2>
      <p>
        You agree to cover us for claims, losses and reasonable costs that arise from your breach of these terms, your content, or your misuse of the site.
      </p>

      <h2 id="changes">Changes</h2>
      <p>
        We may update these terms. The date at the top shows the latest version, and using the site after a change means you accept it. If a part of these
        terms cannot be enforced, the rest still applies.
      </p>

      {GOVERNING_LAW && (
        <>
          <h2 id="law">Governing law</h2>
          <p>These terms are governed by {GOVERNING_LAW}, and disputes about them will be decided by the courts that law points to.</p>
        </>
      )}

      <h2 id="contact">Contact</h2>
      <p>
        Questions, complaints about content, or bug reports: <Contact />.
      </p>
    </DocShell>
  );
}
