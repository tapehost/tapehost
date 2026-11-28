#!/usr/bin/env bash
# Client env for tapehost-web (no secrets).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/apps/tapehost-web"
# shellcheck source=/dev/null
set -a && source "$ROOT/.env.deploy.local" && set +a

add_env() {
  local key="$1"
  local val="${!key:-}"
  if [[ -z "$val" ]]; then
    echo "skip $key (empty)"
    return
  fi
  printf '%s' "$val" | vercel env add "$key" production --force 2>/dev/null || \
    printf '%s' "$val" | vercel env add "$key" production
}

export VITE_TAPEHOST_RUNTIME="${TAPEHOST_RUNTIME:-serverless}"
export VITE_IS_SERVERLESS="${VITE_IS_SERVERLESS:-true}"
export VITE_TAPEHOST_WALLET_AUTH_ENABLED="${TAPEHOST_WALLET_AUTH_ENABLED:-true}"
export VITE_XLAYER_TESTNET_RPC="${X_LAYER_TESTNET_RPC:-https://testrpc.xlayer.tech/terigon}"
export VITE_TAPE_VIEWER_BASE="${TAPEHOST_PUBLIC_URL:-}"
export VITE_TAPE_LINK_BASE="${TAPEHOST_PUBLIC_URL:-}"

for key in \
  VITE_TAPEHOST_RUNTIME VITE_IS_SERVERLESS VITE_TAPEHOST_WALLET_AUTH_ENABLED \
  VITE_XLAYER_TESTNET_RPC \
  VITE_TAPE_VIEWER_BASE VITE_TAPE_LINK_BASE VITE_WALLETCONNECT_PROJECT_ID; do
  add_env "$key"
done

echo "Done. Redeploy tapehost-web for env to apply."