#!/usr/bin/env bash
# Vercel `logs --follow` exits after ~5m; re-tail for long deploy watches.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
URL="${VERCEL_LOG_URL:-https://api.testnet.tapehost.com}"
cd "$ROOT/apps/tapehost-api"
while true; do
  echo "--- vercel logs from $(date -u +%H:%M:%S)Z ---"
  vercel logs "$URL" --follow 2>&1 || true
  sleep 2
done