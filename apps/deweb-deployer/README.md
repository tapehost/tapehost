# deweb-deployer

Publish/prove tooling and sample site fixture.

- **`fixtures/proof-site/`** — Default `index.html` used by proof commands.
- **`deployer/`** — Deploy, proof, and publish-local implementation.
- **`cmd/deweb-deployer/`** — Standalone CLI.
- Optional **`testnet-wallet.txt`** (gitignored) — fallback key if `TESTNET_PRIVATE_KEY` is unset.

## Commands

```bash
go run ./apps/deweb-deployer/cmd/deweb-deployer proof-local
go run ./apps/deweb-deployer/cmd/deweb-deployer publish-local -- ...
go run ./apps/deweb-deployer/cmd/deweb-deployer proof-testnet
```

Or via workspace CLI: `proof-deweb-deploy`, `deweb-publish-local`, `deploy-testnet`, `proof-deweb-testnet` on `tapeout`.

Override site directory: `DEWEB_BUILD_DIR=/path/to/site`.

Site publishing is Go-only: [`deployer/publish.go`](deployer/publish.go) (dry-run by default).

```bash
go build -o bin/deweb-deployer ./apps/deweb-deployer/cmd/deweb-deployer
```