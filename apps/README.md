# Monorepo apps

| App | Path | Role |
|-----|------|------|
| **deweb-viewer** | [`deweb-viewer/`](deweb-viewer/) | `web/`, `viewer/`, `cmd/deweb-viewer` |
| **testnet-contracts** | [`testnet-contracts/`](testnet-contracts/) | Foundry harness for public chain **1952** |
| **deweb-deployer** | [`deweb-deployer/`](deweb-deployer/) | `fixtures/`, `deployer/`, `cmd/deweb-deployer` |
| **shared** | [`shared/`](shared/) | `env`, `foundry`, `localfork`, `verify`, `cmd/tapeout` |
| **tapehost-api** | [`tapehost-api/`](tapehost-api/) | Org-first serverless control plane (Express + tRPC on Vercel) |
| **tapehost-web** | [`tapehost-web/`](tapehost-web/) | Serverless dashboard (projects → deployments; Vite SPA) |
| **tapehost-browser** | [`tapehost-browser/`](tapehost-browser/) | DeWEB Tape browser (static; `browser.testnet.tapehost.com`) |
| **tapehost-build** | [`tapehost-build/`](tapehost-build/) | Static-site build + publish worker |

Workspace CLI:

```bash
go run ./apps/shared/cmd/tapeout <command>
```