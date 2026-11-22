# shared

Cross-app Go utilities and the workspace **`tapeout`** CLI.

## Libraries

| Package | Role |
|---------|------|
| `env` | Repo root, `.env`, network config, testnet key |
| `paths` | Paths under `apps/*` |
| `foundry` | `cast` / `anvil` helpers |
| `localfork` | `start-local` (Anvil + mainnet fork) |
| `verify` | `verify-env`, `cast-check` |

Import: `tapeout/apps/shared/<package>`.

App-specific logic lives in each app (`apps/deweb-viewer/viewer`, `apps/deweb-deployer/deployer`).

## CLI

```bash
go build -o bin/tapeout ./apps/shared/cmd/tapeout
```

`tapeout` wires shared packages together with deweb-viewer and deweb-deployer.