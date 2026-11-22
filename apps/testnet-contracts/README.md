# testnet-contracts

Foundry project for a **minimal DeWEB stack** on X Layer testnet (chain **1952**). This is practice tooling — not production TapeOut bytecode.

```
contracts/     TapeoutTestnet*.sol
script/        DeployTestnet.s.sol
config/        addresses.testnet.json (written after deploy)
lib/           forge-std
```

## Deploy

From repo root (uses root `.env` / `TESTNET_PRIVATE_KEY`):

```bash
go run ./apps/shared/cmd/tapeout deploy-testnet
# or
go run ./apps/deweb-deployer/cmd/deweb-deployer deploy-testnet
```

Dry-run (no gas):

```bash
cd apps/testnet-contracts
forge script script/DeployTestnet.s.sol:DeployTestnet --rpc-url https://testrpc.xlayer.tech/terigon
```

Broadcast artifacts: `broadcast/` and `cache/` (gitignored).