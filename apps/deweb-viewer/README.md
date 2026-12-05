# deweb-viewer

Static browser clients and Go server for on-chain DeWEB sites.

- **`web/local-viewer/`** — TapeKit kernel preview against local Anvil (forked mainnet pins).
- **`web/testnet-viewer/`** — Lightweight reader for X Layer **1952** and **196** (path prefix `/testnet` vs root).
- **`config/testnet-viewer.json`** — Default container, seed paths, RPC proxy path.
- **`viewer/`** — HTTP server (`StartLocal`, `StartTestnet`).
- **`cmd/deweb-viewer/`** — Standalone CLI.

**Production / local stack:** viewer assets are built and served by [`apps/tapehost-browser`](../tapehost-browser/) (`https://browser.testnet.tapehost.com`, home `/testnet`).

## Run (Go, repo-root static)

From repo root (serves the whole repo so `vendor/TapeKit` resolves):

```bash
go run ./apps/shared/cmd/tapeout start-local-viewer
# or
go run ./apps/deweb-viewer/cmd/deweb-viewer start-local
```

URLs (default port **4173**):

- Local: `http://127.0.0.1:4173/apps/deweb-viewer/web/local-viewer/`
- Testnet shell (filesystem path): `http://127.0.0.1:4173/apps/deweb-viewer/web/testnet-viewer/`

```bash
go build -o bin/deweb-viewer ./apps/deweb-viewer/cmd/deweb-viewer
```

For `.tape` path URLs and dashboard parity, use `pnpm --filter tapehost-browser dev` (port **5180**).