# Sepia

A coin launchpad for [Ink](https://inkonchain.com). Each launch puts a new coin straight into a Uniswap v4 pool with locked liquidity, in one transaction. Creators set a buy tax and a sell tax that is paid to them in ETH.

Sepia is an independent project. It is not made by or affiliated with Ink, Kraken or Uniswap.

```
contracts/   Foundry: SepiaToken, SepiaLaunchpad (launcher + Uniswap v4 hook), SepiaRouter
indexer/     Node 22: follows the chain into SQLite, serves JSON + a live event stream
web/         Next.js: dark trading terminal (coins, live trades, charts, launch, earnings)
```

**Going live on a server:** see [DEPLOY.md](DEPLOY.md) (Ubuntu VPS, systemd, Caddy with automatic HTTPS).

## How a launch works

1. `SepiaLaunchpad.launch` mints a fixed 1,000,000,000 supply ERC-20 (no owner, no mint, no tax code in the token).
2. It opens an ETH/coin Uniswap v4 pool at the configured starting price (`START_TICK`, about 3 ETH market cap by default).
3. The whole supply goes in as one-sided liquidity from that price upwards. The launchpad owns the position and has no way to remove it, so the liquidity is locked for good.
4. Optionally the creator buys in the same transaction (the dev buy, capped by `MAX_DEV_BUY_WEI`).

## Fees

All fees are taken in ETH by the launchpad, which is the pool's hook:

| Fee | Who gets it | Rules |
| --- | --- | --- |
| Platform fee | Treasury | Owner sets it, up to 2%. Each coin keeps the rate it launched with. |
| Buy tax / sell tax | Coin creator | Set at launch, up to 10% each. The creator can lower them, never raise them. |
| Anti-sniper fee | Treasury | Buys only. Starts at `SNIPE_BPS` (99% by default) at launch, falls to zero over `SNIPE_WINDOW_SECONDS`. The whole fee on a buy never passes 99%; the anti-sniper part shrinks to fit. It goes to the treasury so a creator gains nothing by sniping their own coin. |

Fees are booked as the PoolManager's ETH claim tokens and paid out with `claim(account)`, which anyone can call; the ETH always goes to `account`. Only exact-input swaps are accepted. Coins trade through `SepiaRouter`, or Uniswap's own Universal Router and Quoter.

## Status

- 23 Foundry tests (including a fuzz test) pass against the real Uniswap v4 contracts on a fork of Ink mainnet.
- The deploy script, a launch, a buy and a sell were rehearsed on a local fork of Ink mainnet.
- **Not audited.** Get an independent audit before putting real money through it.
- Uniswap v4 is not officially deployed on Ink Sepolia, so testing uses a fork of mainnet.

Uniswap v4 on Ink mainnet, from [Uniswap's deployment list](https://github.com/Uniswap/contracts/blob/main/deployments/57073.md) and checked on chain:
PoolManager `0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32`, V4Quoter `0x8928074CA1b241D8Ec02815881c1Af11E8bC5219`.

## Contracts

Needs Foundry and Node 22.

```sh
cd contracts
npm ci
git clone --depth 1 --branch v1.10.0 https://github.com/foundry-rs/forge-std lib/forge-std
forge build
INK_RPC_URL=https://rpc-gel.inkonchain.com forge test
node script/export-abi.mjs
```

### Deploy to Ink mainnet

Copy `contracts/.env.example` to `contracts/.env` and fill in `OWNER` (a multisig) and `TREASURY`. Import the deployer key into an encrypted Foundry keystore (it prompts for the key; never paste it into a file or chat):

```sh
cast wallet import sepia-deployer --interactive
```

Then:

```sh
cd contracts
set -a; source .env; set +a
forge script script/Deploy.s.sol --rpc-url ink --account sepia-deployer --sender <deployer address> --broadcast
```

Addresses and the deploy block are written to `contracts/deployments/57073.json`. Gas is paid in ETH on Ink.

## Indexer

```sh
cd indexer
npm ci
cp .env.example .env
npm start
```

Set `LAUNCHPAD` and `START_BLOCK` from the deployments file. API: `/coins?sort=new|mcap|volume|active`, `/coins/:token`, `/coins/:token/trades`, `/coins/:token/candles?tf=60`, `/trades`, `/events` (server-sent events).

## Site

```sh
cd web
npm ci
cp .env.example .env.local
npm run build
npm start
```

Set `NEXT_PUBLIC_LAUNCHPAD`, `NEXT_PUBLIC_ROUTER` and `NEXT_PUBLIC_API_URL`. Wallets: any browser wallet (EIP-6963). Coin images are links (`https://` or `ipfs://`); coins without one get a generated block pattern.

## Local demo on a fork

```sh
anvil --fork-url https://rpc-gel.inkonchain.com --port 8547 --block-time 1
```

In another terminal, deploy with `--rpc-url http://127.0.0.1:8547 --unlocked --sender <any address you funded with anvil_setBalance>`, then fill it with demo coins and trades:

```sh
cd indexer
RPC_URL=http://127.0.0.1:8547 LAUNCHPAD=<launchpad> ROUTER=<router> npm run seed-fork
```

Point the indexer and the site at `http://127.0.0.1:8547`. Move the fork's `deployments/57073.json` out of the repo afterwards so it is never mistaken for a mainnet deployment.
