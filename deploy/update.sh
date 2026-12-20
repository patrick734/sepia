#!/usr/bin/env bash
# Pull the latest code on the VPS, rebuild, restart. Run as root: sudo /opt/sepia/deploy/update.sh
set -euo pipefail
cd /opt/sepia
sudo -u sepia git pull --ff-only
sudo -u sepia bash -c 'cd indexer && npm ci --no-audit --no-fund'
sudo -u sepia bash -c 'cd web && npm ci --no-audit --no-fund && npm run build'
systemctl restart sepia-indexer sepia-web
systemctl --no-pager --lines=0 status sepia-indexer sepia-web
