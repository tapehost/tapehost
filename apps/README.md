# Monorepo apps

| App | Path | Role |
|-----|------|------|
| **deweb-viewer** | [`deweb-viewer/`](deweb-viewer/) | `web/`, `viewer/`, `cmd/deweb-viewer` |
| **testnet-contracts** | [`testnet-contracts/`](testnet-contracts/) | Foundry harness for public chain **1952** |
| **deweb-deployer** | [`deweb-deployer/`](deweb-deployer/) | `fixtures/`, `deployer/`, `cmd/deweb-deployer` |
| **shared** | [`shared/`](shared/) | `env`, `foundry`, `localfork`, `verify`, `cmd/tapeout` |
| **savvie-platform** | [`savvie-platform/`](savvie-platform/) | Hosting control plane API, PostgreSQL, React dashboard |

Workspace CLI:

```bash
go run ./apps/shared/cmd/tapeout <command>
```