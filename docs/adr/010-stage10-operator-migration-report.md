# ADR 010: Stage 10 — customer operator migration implementation report

| Status | **Implementation delivered** — on-chain migration bot remains operator-only tool |
|--------|--------------------------------------------------------------------------------|
| Date | 2026-11-26 |
| Input | [ADR 009](./009-operator-v1-audit-and-migration-plan.md) |

## Summary

Tapehost’s default publish path is **operator-testnet-1952**: each customer’s custodied operator EOA mints/opens (or reuses a container when it already holds the circuit NFT) and signs uploads via `/internal/operator-signing/sign`. The shared **public-testnet-1952** harness is blocked unless `TAPEHOST_LEGACY_MIGRATION_TOOL=1` on `deweb-deployer`.

## What shipped

| Area | Change |
|------|--------|
| Go publish | `operator-testnet-1952` profile; legacy profile gated |
| API / worker | `resolveOperatorPublishPlan` always; no `TAPEHOST_OPERATOR_PUBLISH_ENABLED` gate |
| Signing guard | `assertOperatorPublishingAuthorized` (holder == operator); no TapeKit delegation for publish |
| Wallet auth | Auto-provision operator on SIWE verify (`packages/server` + `tapehost-api`) |
| Operator UI | Funding/status only; no manual create or delegation |
| tRPC | Removed `operatorWallet.provision` and `operatorDelegation` router |
| DB | `0214_deweb_site_migration` + admin `dewebSiteMigration.*` |
| Migration service | Idempotent rows, locks, reconcile holder, tx hash append |
| tapehost-platform | Legacy publish disabled; operator profile directed to tapehost-api worker |

## Migrated vs unmigrated (runtime rules)

| Site class | NFT holder | Publish behavior |
|------------|------------|------------------|
| **New** | Customer operator (mint/open) | Works when operator funded + signing configured |
| **Existing legacy** | Shared legacy EOA | **Blocked** until holder == customer operator (migration) |
| **Post-migration** | Customer operator | Reuse container + updates |

Run `dewebSiteMigration.backfill` (admin) then `reconcile` per application to refresh on-chain holder snapshots. **Do not** mark `completed` until a successful operator redeploy confirms file retrieval and domains.

## Remaining legacy dependencies

| Dependency | Where | Retirement |
|------------|-------|------------|
| `TAPEHOST_LEGACY_MIGRATION_TOOL=1` | `deweb-deployer` HTTP/CLI | After all sites `completed` |
| `TESTNET_PRIVATE_KEY` / `TAPEHOST_TESTNET_PRIVATE_KEY` | Migration tool env only | Vault; remove from worker/API runtime post-migration |
| `operator_container_delegation` table | DB (historical) | No product writes; schema kept for audit |
| `operator-delegation.ts` router file | Dead code | Safe to delete in follow-up |
| tapehost-platform publish worker | Legacy-only path when migration tool set | Prefer tapehost-api worker for all customer deploys |
| On-chain NFT transfer + editor verification bot | Not automated in API | Run via isolated tool per ADR 009 §4.3 |

## Tests

| Suite | Command |
|-------|---------|
| Operator signing (unit) | `pnpm --filter tapehost-api test:operator-wallet-signing` |
| Publish plan / auth (unit) | `pnpm --filter @tapehost/server exec vitest run src/lib/operator-publishing` |
| Go publish | `go test ./apps/deweb-deployer/...` |
| TapeKit fork proofs | `go test ./apps/tapekit-operator-verify/...` (manual / CI) |

## Mainnet

**Not enabled.** Testnet 1952 + operator profile only until separate approval.

## Stop line

Stage 10 implementation stops here per scope. Stage 11+ (gas ledger, mainnet, full automated migration bot) are follow-ons from ADR 009.