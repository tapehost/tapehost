# Monorepo apps

| App | Path | Role |
|-----|------|------|
| **deweb-viewer** | [`deweb-viewer/`](deweb-viewer/) | `web/`, `viewer/`, `cmd/deweb-viewer` |
| **testnet-contracts** | [`testnet-contracts/`](testnet-contracts/) | Foundry harness for public chain **1952** |
| **deweb-deployer** | [`deweb-deployer/`](deweb-deployer/) | `fixtures/`, `deployer/`, `cmd/deweb-deployer` |
| **shared** | [`shared/`](shared/) | `env`, `foundry`, `localfork`, `verify`, `cmd/tapeout` |
| **platform** | [`platform/`](platform/) | Savvie hosting control plane (Next.js, serverless on Vercel) |
| **savvie-build** | [`savvie-build/`](savvie-build/) | Isolated static-site build worker |
| **savvie-platform** | [`savvie-platform/`](savvie-platform/) | Legacy Go control plane (retained) |

Workspace CLI:

```bash
go run ./apps/shared/cmd/tapeout <command>
```