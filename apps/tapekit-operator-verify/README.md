# TapeKit SiteRegistry operator verification (Stage 0)

Read-only pin check + **local Anvil fork** authorization tests against **production TapeKit on X Layer mainnet (196)**.

## Prerequisites

- Foundry (`cast`, `forge`, `anvil`)
- Local fork (no mainnet transactions):

```bash
anvil --chain-id 196 --fork-url https://rpc.xlayer.tech --port 18545
```

## Run tests

```bash
export TAPEKIT_OPERATOR_VERIFY_RPC=http://127.0.0.1:18545

# Go authorization suite (primary)
go test -mod=readonly ./apps/tapekit-operator-verify/... -count=1 -v

# Solidity implementation pin only
cd apps/tapekit-operator-verify && forge test --fork-url "$TAPEKIT_OPERATOR_VERIFY_RPC"
```

## What this proves

See [docs/adr/002-tapekit-operator-and-gas.md](../../docs/adr/002-tapekit-operator-and-gas.md).

## Stage 5 (smart-account holder spike)

See [docs/adr/004-smart-account-holder-compatibility.md](../../docs/adr/004-smart-account-holder-compatibility.md).

Additional test:

```bash
go test -mod=readonly ./apps/tapekit-operator-verify/... -run 'EIP7702|ContractHolder' -v

### Stage 6 — operator delegation lifecycle

```bash
go test -mod=readonly ./apps/tapekit-operator-verify/... -run Stage6 -v
```
```

If `forge create` fails in your environment, deploy `SmartAccountStub` via `cast send --create` with Anvil impersonation (commands in ADR 004).