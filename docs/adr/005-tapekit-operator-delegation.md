# ADR 005: Customer-authorized TapeKit operator delegation (Stage 6)

| Status | **Accepted (engineering)** — holder path: **EOA NFT holder** `setOperator` per ADR 002 Stage 0 |
|--------|--------------------------------------------------------------------------------------------------|
| Date | 2026-11-26 |
| Depends on | [ADR 002](./002-tapekit-operator-and-gas.md), [ADR 004](./004-smart-account-holder-compatibility.md) |

## Pre-flight approvals

| Decision | Repo artifact | Stage 6 basis |
|----------|---------------|----------------|
| NFT-holder grant mechanism | ADR 004 product **NO-GO** on smart-account-owned NFT | **EOA holder** signs `setOperator` (Stage 0 **VERIFIED** on fork); not a change of product ownership model in code |
| Gas funding model | ADR 003 **Proposed** (Model A) | Stage 6 **does not** implement deposits; operator publish gas unchanged |

Formal sign-off rows in ADR 002 § Human approval and ADR 003 § Decisions remain **open** for production cutover; Stage 6 blocks publishing when on-chain delegation is missing regardless of DB cache.

## Authorization model

- Per **container**, scoped to Tapehost's **dedicated operator EOA** for the org owner.
- **TTL** capped by `TAPEHOST_TAPEKIT_OPERATOR_TTL_MAX_SECONDS` (default max 7d); UX default 24h.
- **Revoke** via holder `setOperator(container, address(0), 0)` or `setOperator(container, op, 0)` (Stage 0 **VERIFIED**).
- **On-chain** `OperatorSet` logs + live reconciliation are authoritative; DB is audit cache only.
- **NFT transfer** does **not** revoke operator (Stage 0 **VERIFIED**) — publish guarded by NFT `ownerOf` vs recorded holder.

## Operator permissions (customer UX)

Allowed for Tapehost operator: `putFile`, `appendChunk`, `setFallback`, `removeFile`.

Denied: `setOperator`, `DomainBinding.bind`, NFT transfer.

## References

- `packages/server/src/lib/tapekit-operator-delegation/`
- `apps/tapekit-operator-verify/operator_fork_delegation_stage6_test.go`
- tRPC: `operatorDelegation` router