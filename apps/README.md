# Monorepo apps

| App | Path | Role |
|-----|------|------|
| **deweb-viewer** | [`deweb-viewer/`](deweb-viewer/) | `web/`, `viewer/`, `cmd/deweb-viewer` |
| **testnet-contracts** | [`testnet-contracts/`](testnet-contracts/) | Foundry harness for public chain **1952** |
| **deweb-deployer** | [`deweb-deployer/`](deweb-deployer/) | `fixtures/`, `deployer/`, `cmd/deweb-deployer` |
| **shared** | [`shared/`](shared/) | `env`, `foundry`, `localfork`, `verify`, `cmd/tapeout` |
| **tapehost-api** | [`tapehost-api/`](tapehost-api/) | Control plane (Express + tRPC, serverless on Vercel) |
| **tapehost-web** | [`tapehost-web/`](tapehost-web/) | Dashboard (Vite SPA) |
| **tapehost-build** | [`tapehost-build/`](tapehost-build/) | Static-site build + publish worker |

Workspace CLI:

```bash
go run ./apps/shared/cmd/tapeout <command>
```