# ADR 015: Testnet–mainnet publish parity

| Status | Accepted |
|--------|----------|
| Date | 2026-12-03 |

## Decision

1. **Public 1952** operator publishes use the same **Go path** as **196**: transistor mint → tapeout → paid `open` → delegated upload → bind.
2. Testnet contracts are **TapeKit L2 fee parity** Solidity (`TapekitL2Parity*`) deployed via `deploy-testnet`, with **wei constants aligned to live mainnet** reads (not Tapehost zero-fee harness).
3. **Gas preflight** includes on-chain **native provision fees** (mint/tapeout/open) plus bind `monthlyFee` and gas profile.
4. Dashboard **always** shows a cost confirmation modal after network selection.

## Context

- TapeOut does not ship an official bytecode bundle for redeploying the full L2 stack on 1952 in this repo; `vendor/TapeKit` pins **196** addresses only.
- Tapehost deploys a **parity stack** on 1952 until an official mirror exists.

## Ops

Redeploy after pulling:

```bash
go run ./apps/shared/cmd/tapeout deploy-testnet
go run ./apps/shared/cmd/tapeout verify-testnet-stack
pnpm dev:clean-slate  # when breaking harness addresses
```

Operators need **mainnet-scale OKB** on testnet for first container (~0.08 open + tapeout/transistor + gas).

## Manual regression

1. Network modal → preflight modal with balance + line items → Continue.
2. Insufficient balance → Proceed anyway only.
3. `operator-testnet-1952` first deploy on parity stack.
4. Redeploy reuses container (no provision lines in estimate).
5. `operator-mainnet-196` unchanged.