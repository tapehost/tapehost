# testnet-contracts

Foundry project for a **TapeKit L2 fee-parity DeWEB stack** on X Layer testnet (chain **1952**). Operator publishes use the same steps and **wei fees** as mainnet **196** (transistor mint, tapeout, paid open). This is not production TapeOut bytecode; see [docs/SPIKE_L2_1952.md](docs/SPIKE_L2_1952.md).

```
contracts/     TapeoutTestnet*.sol (factory, processor, opener, site registry, domain binding)
script/        DeployTestnet.s.sol
test/          TapekitCompat.t.sol, kernel-compat.mjs
config/        addresses.testnet.json (written after deploy)
lib/           forge-std
```

## Deploy (public 1952)

From repo root (uses `TESTNET_PRIVATE_KEY`):

```bash
go run ./apps/shared/cmd/tapeout deploy-testnet
```

After broadcast, verify deployed bytecode against `addresses.testnet.json`:

```bash
go run ./apps/shared/cmd/tapeout verify-testnet-stack
```

`domainBinding` must be non-zero. Do not point `addresses.testnet.json` at mainnet pin addresses from `config/addresses.mainnet-fork.json`.

## Local tests (no public transactions)

```bash
cd apps/testnet-contracts
forge test
```

### TapeKit kernel check (local Anvil)

1. Start Anvil with `--chain-id 1952`.
2. `forge script script/DeployTestnet.s.sol:DeployTestnet --rpc-url http://127.0.0.1:8545 --broadcast`
3. `node test/kernel-compat.mjs http://127.0.0.1:8545 config/addresses.testnet.json`

## Canonical Tape names

On X Layer testnet (area **2**), processor index **0**:

- Name: `{tokenId}.2.0.tape`
- Requires `DomainBinding.bind(name, container, months)` from the NFT **holder** (Tapehost operator when it owns the minted token).

## Legacy harness sites

Previously deployed **minimal** containers (CREATE-not-CREATE2) remain valid via **container address** in the testnet viewer until migrated. A new deploy of this stack produces new contract addresses; republish to obtain TapeKit-resolvable containers and tape names.