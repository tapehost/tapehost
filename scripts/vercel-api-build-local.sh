#!/usr/bin/env bash
# Reproduce the Vercel tapehost-api production build (same error paths as Git deploy).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/apps/tapehost-api"
# Fresh clone has only the committed stub — no prebuilt bundle.
rm -f api/index.js.map
if [[ ! -f api/index.js ]]; then
  echo "missing api/index.js stub"
  exit 1
fi
vercel build --prod --yes
test -f api/index.js
size="$(wc -c < api/index.js | tr -d ' ')"
if [[ "$size" -lt 100000 ]]; then
  echo "api/index.js still stub-sized ($size bytes); esbuild likely did not run"
  exit 1
fi
echo "OK: api/index.js is ${size} bytes"