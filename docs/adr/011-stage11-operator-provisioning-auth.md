# ADR 011: Stage 11 — authentication-gated operator provisioning

| Status | **Implemented** |
|--------|-----------------|
| Date | 2026-11-26 |

## Summary

Operator wallets are provisioned **after** SIWE session creation, via authenticated `operatorWallet.ensureReady`, gated by `OperatorProvisioningGate` on every dashboard layout. Sign-in and register routes restored at `/login` and `/register`.

## Flow

1. `/` → session ? `/home` : `/login` (when wallet auth enabled).
2. `/login` | `/register` → SIWE → `/home`.
3. `DashboardLayout` → provisioning screen → `ensureReady` → dashboard children.

Wallet verify **does not** provision (removed from wallet auth plugin).

## API

| Procedure | Role |
|-----------|------|
| `operatorWallet.ensureReady` | Idempotent provision + public metadata |
| `operatorWallet.get` | Read active wallet (no provision) |

Failures include opaque support ref `op-…`.

## Tests

- `apps/tapehost-web/.../operator-provisioning-gate.test.tsx`
- `apps/tapehost-api/.../operator-wallet.ensure-ready.test.ts`
- Existing `operator-wallet.manager` concurrency tests (unchanged)