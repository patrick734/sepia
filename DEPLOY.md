# Putting Sepia live on a VPS

This sets up one Ubuntu server (22.04 or 24.04) that runs everything:

```
https://yourdomain/        the site      (Next.js, 127.0.0.1:3000)
https://yourdomain/api/    the indexer   (Node, 127.0.0.1:8787)
Caddy in front             HTTPS certificates, renewed automatically
```

Contracts are deployed once, from the same server. Every command block below is meant to be pasted into the VPS shell as root (or prefix with `sudo`).

## Before you start

- A VPS with at least 2 GB RAM (the site build needs it; on 1 GB, add swap first, see the end).
- A domain or subdomain with an **A record pointing at the VPS IP** (Caddy needs this to get the HTTPS certificate). Add the same record for `www`. Remove any parking records, including AAAA ones.
- On Lightsail: attach a **static IP** before setting DNS (the default IP changes when the instance stops), and open **HTTPS (443)** in the instance's firewall next to SSH and HTTP.
- On Ink mainnet: a **deployer wallet** with a little ETH for gas, an **owner** address (use a multisig, e.g. Safe) and a **treasury** address for platform fees.
- An independent audit of the contracts before real money goes through them.

## 1. Server packages

```sh
apt-get update && apt-get install -y git curl ufw nano gnupg debian-keyring debian-archive-keyring apt-transport-https
curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh
bash /tmp/nodesource_setup.sh
apt-get install -y nodejs
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt-get update && apt-get install -y caddy
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
node -v
```

`node -v` should print v22.13 or newer.

## 2. A user for Sepia, and the code

The repo is private, so the server gets its own read-only deploy key.

```sh
useradd --system --create-home --home-dir /var/lib/sepia --shell /bin/bash sepia
sudo -u sepia mkdir -p -m 700 /var/lib/sepia/.ssh
sudo -u sepia ssh-keygen -t ed25519 -N "" -f /var/lib/sepia/.ssh/id_ed25519 -C sepia-vps
cat /var/lib/sepia/.ssh/id_ed25519.pub
```

Copy the printed line into GitHub: **patrick734/sepia → Settings → Deploy keys → Add deploy key** (leave "Allow write access" off). Then:

```sh
mkdir -p /opt/sepia && chown sepia:sepia /opt/sepia
sudo -u sepia bash -c 'ssh-keyscan github.com >> ~/.ssh/known_hosts && git clone git@github.com:patrick734/sepia.git /opt/sepia'
```

## 3. Deploy the contracts (once)

Switch to the sepia user and install Foundry:

```sh
sudo -iu sepia
curl -L https://foundry.paradigm.xyz | bash
~/.foundry/bin/foundryup
export PATH="$HOME/.foundry/bin:$PATH"
cd /opt/sepia/contracts
npm ci --no-audit --no-fund
git clone --depth 1 --branch v1.10.0 https://github.com/foundry-rs/forge-std lib/forge-std
forge build
cp .env.example .env
nano .env
```

In `.env` fill in `OWNER` and `TREASURY`. The defaults are: start market cap about 3 ETH (`START_TICK=196200`), platform fee 1%, anti-sniper 99% falling to 0 over 60 s, launch fee 0.001 ETH, creator buy at launch up to 1 ETH. Save with Ctrl+O, Enter, Ctrl+X.

Run the tests against live Ink, then put the deployer key into an encrypted keystore. It asks for the private key and a password; type them there, never into a file or a chat:

```sh
set -a; source .env; set +a
forge test
cast wallet import sepia-deployer --interactive
```

Deploy, replacing the address with your deployer wallet's address:

```sh
forge script script/Deploy.s.sol --rpc-url "$INK_RPC_URL" --account sepia-deployer --sender 0xYOUR_DEPLOYER_ADDRESS --broadcast --verify --verifier blockscout --verifier-url https://explorer.inkonchain.com/api/
cat deployments/57073.json
```

Keep the output: `launchpad`, `router` and `deployBlock` are needed next. If only the explorer verification step fails, the deploy itself still went through. The deployer key isn't needed any more, so remove it from the server and go back to root:

```sh
rm ~/.foundry/keystores/sepia-deployer
exit
```

## 4. Indexer

```sh
cd /opt/sepia/indexer
sudo -u sepia npm ci --no-audit --no-fund
sudo -u sepia mkdir -p data
sudo -u sepia cp .env.example .env
sudo -u sepia nano .env
```

Set `LAUNCHPAD` (from deployments/57073.json), `START_BLOCK` (its `deployBlock`) and `CORS_ORIGINS=https://yourdomain`. Leave `HOST=127.0.0.1`.

## 5. Site

```sh
cd /opt/sepia/web
sudo -u sepia npm ci --no-audit --no-fund
sudo -u sepia cp .env.example .env.production.local
sudo -u sepia nano .env.production.local
```

Set `NEXT_PUBLIC_LAUNCHPAD`, `NEXT_PUBLIC_ROUTER` and `NEXT_PUBLIC_API_URL=https://yourdomain/api`. These are built into the site, so rebuild after any change:

```sh
sudo -u sepia npm run build
```

## 6. Start both as services

```sh
cp /opt/sepia/deploy/sepia-indexer.service /opt/sepia/deploy/sepia-web.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now sepia-indexer sepia-web
systemctl --no-pager status sepia-indexer sepia-web
journalctl -u sepia-indexer -n 20 --no-pager
```

Both restart on their own if they crash and start again after a reboot.

## 7. HTTPS with Caddy

Replace `sepia.yourdomain.com` with your domain:

```sh
DOMAIN=sepia.yourdomain.com
cp /opt/sepia/deploy/Caddyfile /etc/caddy/Caddyfile
sed -i "s/sepia.example.com/$DOMAIN/g" /etc/caddy/Caddyfile
systemctl reload caddy
curl -s https://$DOMAIN/api/health
```

The last line should print `{"ok":true,...}`. Open `https://yourdomain` in a browser: the terminal loads, and once someone launches, coins and trades appear live.

## Updating later

After new commits are pushed to GitHub:

```sh
/opt/sepia/deploy/update.sh
```

It pulls, reinstalls, rebuilds the site and restarts both services.

## Useful

```sh
journalctl -u sepia-indexer -f
journalctl -u sepia-web -f
systemctl restart sepia-indexer sepia-web
```

The indexer's database (`/opt/sepia/indexer/data`) can always be rebuilt from the chain: stop the indexer, move the `data` folder aside and start it again.

On a 1 GB server, add swap before building the site:

```sh
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```
