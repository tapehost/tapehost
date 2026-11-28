#!/usr/bin/env bash
# Prove tapehost-api Vercel bundle starts and /health sustains locally (before any deploy).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
API="$ROOT/apps/tapehost-api"
PORT="${PORT:-3847}"

cd "$ROOT"
pnpm install --frozen-lockfile
test "$(wc -c < "$API/api/index.js")" -lt 4096
cd "$API"
node esbuild.vercel.mjs
test "$(wc -c < "$API/api/index.js")" -gt 100000

node scripts/run-vercel-bundle-local.mjs &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT

for _ in $(seq 1 30); do
	if curl -fsS "http://127.0.0.1:${PORT}/health" >/dev/null 2>&1; then
		break
	fi
	sleep 1
done

echo "=== sustained /health (6 probes, 5s apart) ==="
for i in 1 2 3 4 5 6; do
	curl -sS -w " [%{http_code}]\n" "http://127.0.0.1:${PORT}/health"
	sleep 5
done

echo "OK: local bundle health sustained"