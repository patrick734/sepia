import { defineChain, getAddress, isAddress, type Address } from "viem";

/** Reads one NEXT_PUBLIC_ setting. Next inlines these at build time, so each is referenced by its full name. */
function need(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is not set (see web/.env.example)`);
  return value;
}

function address(name: string, value: string | undefined): Address {
  const v = need(name, value);
  if (!isAddress(v)) throw new Error(`${name} is not an address`);
  return getAddress(v);
}

export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME || "inkLaunch";
/** Public address of the site, e.g. https://inklaunch.fun. Used for share previews and the sitemap. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");

/** Who runs the site and how to reach them. All optional; the legal pages and footer adapt to what is set. */
export const OPERATOR = process.env.NEXT_PUBLIC_OPERATOR || "";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";
export const GOVERNING_LAW = process.env.NEXT_PUBLIC_GOVERNING_LAW || "";
export const X_URL = process.env.NEXT_PUBLIC_X_URL || "";
export const TELEGRAM_URL = process.env.NEXT_PUBLIC_TELEGRAM_URL || "";

export const CHAIN_ID = Number(need("NEXT_PUBLIC_CHAIN_ID", process.env.NEXT_PUBLIC_CHAIN_ID));
export const RPC_URL = need("NEXT_PUBLIC_RPC_URL", process.env.NEXT_PUBLIC_RPC_URL);
export const EXPLORER_URL = need("NEXT_PUBLIC_EXPLORER_URL", process.env.NEXT_PUBLIC_EXPLORER_URL).replace(/\/$/, "");
export const API_URL = need("NEXT_PUBLIC_API_URL", process.env.NEXT_PUBLIC_API_URL).replace(/\/$/, "");
export const IPFS_GATEWAY = process.env.NEXT_PUBLIC_IPFS_GATEWAY || "https://ipfs.io/ipfs/";

export const LAUNCHPAD = address("NEXT_PUBLIC_LAUNCHPAD", process.env.NEXT_PUBLIC_LAUNCHPAD);
export const ROUTER = address("NEXT_PUBLIC_ROUTER", process.env.NEXT_PUBLIC_ROUTER);
export const QUOTER = address("NEXT_PUBLIC_QUOTER", process.env.NEXT_PUBLIC_QUOTER);
/** The buyback-and-burn contract that receives the platform's fees, once it is live. Optional: without it the Buyback page stays hidden. */
export const BUYBURN = process.env.NEXT_PUBLIC_BUYBURN ? address("NEXT_PUBLIC_BUYBURN", process.env.NEXT_PUBLIC_BUYBURN) : null;

export const chain = defineChain({
  id: CHAIN_ID,
  name: process.env.NEXT_PUBLIC_CHAIN_NAME || "Ink",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: { default: { name: "Explorer", url: EXPLORER_URL } },
});

export const SUPPLY = 1_000_000_000;
export const TICK_SPACING = 200;

/** The Uniswap v4 pool of a Sepia coin: ETH/token, fee taken by the launchpad hook. */
export const poolKey = (token: Address) =>
  ({
    currency0: "0x0000000000000000000000000000000000000000",
    currency1: token,
    fee: 0,
    tickSpacing: TICK_SPACING,
    hooks: LAUNCHPAD,
  }) as const;

export const txUrl = (hash: string) => `${EXPLORER_URL}/tx/${hash}`;
export const addressUrl = (a: string) => `${EXPLORER_URL}/address/${a}`;
