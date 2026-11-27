# deweb-viewer

Static browser clients and Go server for on-chain DeWEB sites.

- **`web/local-viewer/`** — TapeKit kernel preview against local Anvil (forked mainnet pins).
- **`web/testnet-viewer/`** — Lightweight reader for the practice harness on public X Layer **1952**.
- **`config/testnet-viewer.json`** — Default container, seed paths, RPC proxy path, optional `tapehostManifestBase` for Tapehost-hosted path manifests.
- **`viewer/`** — HTTP server (`StartLocal`, `StartTestnet`).
- **`cmd/deweb-viewer/`** — Standalone CLI.

## Run

From repo root (serves the whole repo so `vendor/TapeKit` resolves):

```bash
go run ./apps/shared/cmd/tapeout start-local-viewer
# or
go run ./apps/deweb-viewer/cmd/deweb-viewer start-local
```

URLs (default port **4173**):

- Local: `http://127.0.0.1:4173/apps/deweb-viewer/web/local-viewer/`
- Testnet: `http://127.0.0.1:4173/apps/deweb-viewer/web/testnet-viewer/`

```bash
go build -o bin/deweb-viewer ./apps/deweb-viewer/cmd/deweb-viewer
```