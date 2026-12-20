import { createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";
import { chain, RPC_URL } from "./config";

/** Browser wallets only (MetaMask, Rabby, Coinbase Wallet extension, …), found through EIP-6963. */
export const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: { [chain.id]: http(RPC_URL) },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
