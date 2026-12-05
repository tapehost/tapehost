#!/usr/bin/env bash
# tapehost-browser — static viewer only (no client secrets in repo).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/apps/tapehost-browser"
# shellcheck source=/dev/null
set -a && source "$ROOT/.env.deploy.local" && set +a

echo "tapehost-browser: no Vercel env vars required (RPC rewrites target api.testnet.tapehost.com in vercel.json)."
echo "Ensure DNS: browser.testnet.tapehost.com → this project root."