#!/usr/bin/env bash
# Sync production env from repo-root .env.deploy.local into the linked tapehost-api Vercel project.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/apps/tapehost-api"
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

for key in \
  DATABASE_URL BETTER_AUTH_SECRET BETTER_AUTH_URL TAPEHOST_PUBLIC_URL TAPEHOST_TAPE_LINK_BASE \
  TAPEHOST_RUNTIME NODE_ENV TAPEHOST_API_URL RESEND_API_KEY RESEND_FROM_ADDRESS \
  DEPLOYMENT_WORKER_TOKEN CRON_SECRET TAPEHOST_BUILD_WORKER_URL \
  TAPEHOST_BUILD_HTTP_TOKEN TAPEHOST_OPERATOR_WALLET_MASTER_KEY \
  TAPEHOST_OPERATOR_SIGNING_TOKEN TAPEHOST_OPERATOR_WALLET_ENV \
  TAPEHOST_OPERATOR_WALLET_CHAIN_IDS TAPEHOST_WALLET_AUTH_ENABLED \
  TAPEHOST_WALLET_SIWE_CHAIN_IDS X_LAYER_TESTNET_RPC CHAIN_ID \
  TAPEHOST_GITHUB_APP_ID TAPEHOST_GITHUB_CLIENT_ID TAPEHOST_GITHUB_CLIENT_SECRET \
  TAPEHOST_GITHUB_WEBHOOK_SECRET; do
  add_env "$key"
done

echo "Done. Redeploy tapehost-api for env to apply."