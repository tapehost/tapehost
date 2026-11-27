# ADR 014: Stage 14 — operator architecture validation (Stages 9–13)

| Status | **Validation complete — production readiness not claimed** |
|--------|----------------------------------------------------------|
| Date | 2026-11-26 |
| Scope | tapehost-api / tapehost-web / packages/server / deweb-deployer (customer TapeOut path) |

## Executive summary

The **intended V1 operator architecture is implemented and covered by automated unit/integration tests** for auth, provisioning, signing authorization, funding UX, and deployment-gas planning. **End-to-end customer journeys, on-chain migration completion, multi-tenant soak tests, and production KMS hardening were not fully exercised in this validation pass.** Ordinary **tapehost-api static deploys** use **operator-testnet-1952** only; legacy **public-testnet-1952** is blocked in deweb-deployer unless `TAPEHOST_LEGACY_MIGRATION_TOOL=1`.

**Verdict:** Suitable for controlled testnet operation with known gaps below. **Not production-ready** per Stage 14 acceptance criteria.

## Automated test evidence (this run)

| Suite | Result |
|-------|--------|
| `apps/tapehost-api` vitest — `server/lib/operator-wallet`, `operator-publishing`, `wallet-auth` | **62 passed** |
| `apps/tapehost-web` vitest — `lib/operator-wallet`, `components/dashboard/operator` | **11 passed** |
| `go test ./apps/deweb-deployer/deployer/publish/...` | **pass** |

---

## 1. Authentication and provisioning

| Scenario | Evidence | Result |
|----------|----------|--------|
| Registration + operator creation | SIWE `/register`; provisioning removed from verify plugin (ADR 011); `operatorWallet.ensureReady` | **Pass (design + partial auto tests)** |
| Existing user sign-in | `/login`, wallet-auth integration tests | **Pass (auto)** |
| Returning user with operator | `operatorWallet.get` read-only; gate skips provision when wallet exists | **Pass (design)** |
| Returning user without operator | `OperatorProvisioningGate` → `ensureReady` | **Pass (UI contract tests)** |
| Session restoration | wallet-auth / session tests | **Pass (auto, partial)** |
| Direct dashboard navigation | Gate wraps `DashboardLayout` | **Pass (code)** |
| Provisioning retries | `OperatorProvisioningScreen` retry button | **Pass (UI)** |
| Concurrent provisioning | `operator-wallet.manager.test.ts` concurrent provision | **Pass (auto)** |
| No duplicate wallets | DB partial unique index on `customer_user_id` (active) | **Pass (schema + unit)** |
| Dashboard gated on provision | Gate blocks children until `ensureReady` succeeds | **Pass (code)** |

**Gap:** No Playwright/Cypress E2E for full register → gate → dashboard in a real browser against live API.

---

## 2. Customer funding

| Scenario | Evidence | Result |
|----------|----------|--------|
| Correct operator address / chain | `operatorWallet.get` + balance snapshot | **Pass (auto: balance-snapshot, balance-display)** |
| Native OKB balance (wei) | RPC snapshot, no fake zero on failure | **Pass (auto)** |
| Low-balance modal | `OperatorFundingUx` + sessionStorage dismiss | **Pass (auto)** |
| Copy address / QR | Operator hub + modal components | **Pass (manual UX review)** |
| Modal dismissal | `funding-modal-session.test.ts` | **Pass (auto)** |
| Deposit + refresh | Refresh mutation on hub/modal | **Pass (design)** |
| RPC failure / stale balance | `status: unavailable` | **Pass (auto)** |

**Gap:** No automated test with live RPC deposit confirmation.

---

## 3. Deployment preflight (Stage 13)

| Scenario | Evidence | Result |
|----------|----------|--------|
| New vs redeploy plan | `deployment-gas-preflight.test.ts` (mint/open vs reuse) | **Pass (auto)** |
| Chunked uploads | 48k → 2 put_file txs in plan test | **Pass (auto)** |
| 2× recommended margin | estimate test | **Pass (auto)** |
| Low balance / ack / enqueue | `validate-deployment-gas-enqueue.test.ts` | **Pass (auto)** |
| UI modal / proceed / top-up link | `static-deploy-gas-preflight.test.ts` + modal component | **Partial (unit only)** |
| Balance == recommended → warn | `warnRecommended` when `balance ≤ recommended` | **Pass (logic)** |
| Below minimum copy | `warnBelowMinimum` + modal branch | **Pass (logic)** |
| Re-estimate before submit | `assertDeploymentGasBeforePublish` post-build | **Pass (code)** |
| Gas price / digest change | digest includes gasPrice + plan | **Pass (code)** |
| RPC estimate failure | unavailable blocks enqueue + modal | **Pass (auto)** |

**Gaps:**

- No E2E deploy with intentionally low funded operator on live chain.
- GitHub/webhook deploy paths (`src/next-api/pages/deploy/*`) do **not** call `validateDeploymentGasEnqueue` or show the dashboard modal.
- Dashboard preflight may use **prior manifest** until build completes (ADR 013).

---

## 4. Legacy account retirement (repo audit)

### Ordinary publish path (tapehost-api)

| Check | Finding |
|-------|---------|
| Default profile | `operator-testnet-1952` via `resolveOperatorPublishPlan` + `publish-deweb.ts` default |
| Legacy profile | `public-testnet-1952` rejected in Go unless `TAPEHOST_LEGACY_MIGRATION_TOOL=1` |
| `TAPEHOST_OPERATOR_PUBLISH_ENABLED` | Removed from product path (always operator plan) |
| Customer manual provision | No `operatorWallet.provision` in router; no web UI |
| Customer TapeKit delegation UX | No `operatorDelegation` in `appRouter`; no tapehost-web references |
| Shared key in API `.env.example` | Documented **migration-tool only** |

### Residual legacy surface (not used by ordinary tapehost-api deploy)

| Item | Location | Risk |
|------|----------|------|
| Dead `operator-delegation.ts` router file | `apps/tapehost-api/server/api/routers/` | Low (unwired) — delete in cleanup |
| **tapehost-platform** worker + UI | Still `public-testnet-1952`-centric | **Separate product**; not TapeOut serverless path |
| Migration tool env | `TESTNET_PRIVATE_KEY` + `TAPEHOST_LEGACY_MIGRATION_TOOL=1` | Expected until migrations complete |
| Historical DB tables | `operator_container_delegation` | Audit only |

### Site migration status

- **Tracking:** `deweb_site_migration` + admin `dewebSiteMigration.*` + `ensureDewebSiteMigrationRecord` / reconcile holder vs operator.
- **Automated on-chain migration bot:** **Not implemented** in API (ADR 010 stop line).
- **Publish guard:** `assertOperatorPublishingAuthorized` blocks updates when NFT holder ≠ customer operator.
- **Unmigrated legacy sites:** Remain **blocked for redeploy** until holder matches; must be listed via admin reconcile / DB query (not run against production DB in this pass).

Historical deployment rows are **not** deleted by design.

---

## 5. Security and multi-tenancy

| Check | Evidence | Result |
|-------|----------|--------|
| Distinct operator per customer | Unique active wallet per `customer_user_id` | **Pass (schema + unit)** |
| Cross-wallet signing | `signing-service`: wallet `customerUserId` must match application owner | **Pass (code)** |
| Cross-customer balance | `operatorWallet.get` / `balance` scoped to `ctx.user.id` | **Pass (code)** |
| Arbitrary `operatorWalletId` on publish plan | Plan resolves wallet from application owner only | **Pass (code)** |
| Concurrent multi-customer publish | Not load-tested | **Gap** |
| Disabled operator isolation | Status check per wallet on sign | **Pass (code)** |
| Plaintext key exposure | Signing route redacts key material in errors; keys encrypted at rest (local AES) | **Pass (unit + code)** |
| Customer A → B container | Holder check on updates | **Pass (unit: publishing-authorization)** |

**Gap:** No two-customer integration test on shared staging with real concurrent deploys.

---

## 6. TapeKit ownership and permissions

| Check | Evidence | Result |
|-------|----------|--------|
| New sites: operator mints/opens/publishes | `operator_testnet.go` + operator profile | **Pass (Go tests + design)** |
| No customer `setOperator` UX | None in tapehost-web | **Pass** |
| No `setOperator` in operator publish Go path | grep clean | **Pass** |
| Migrated sites: holder must equal operator | `readNftHolder` vs operator in migration + publish auth | **Pass (code)** |
| Customer manual Tapehost grant | Removed from product | **Pass** |

**Gap:** On-chain verification (fork tests / tapekit-operator-verify) not re-run in this validation command batch; ADR 010 cites manual/CI proofs.

---

## 7. Production safety

| Check | Result |
|-------|--------|
| Mainnet publishing disabled | **Pass** — `isOperatorWalletChainAllowed` blocks mainnet chain IDs (unit test) |
| Dev/staging/prod key isolation | **Partial** — relies on env discipline; no automated drift check |
| Production KMS adapter | **Fail / not ready** — `LocalAes256GcmKeyEncryptionProvider` only; no KMS implementation in tree |
| Signing service access | Bearer `TAPEHOST_OPERATOR_SIGNING_TOKEN` on `/internal/operator-signing/sign` | **Pass (code)** |
| Gas accounting / recovery | `deployment_publish_gas` + Stage 13 preflight; actual gas wei from worker **not yet** returned | **Partial** |
| Operator disablement / incident | Admin/lifecycle paths exist; no full IR runbook test | **Partial** |

---

## Acceptance criteria scorecard

| Criterion | Met? |
|-----------|------|
| Journey: register → provision → fund → deploy → retrieve | **Partial** — architecture yes; full E2E not demonstrated here |
| Legacy shared account unused for ordinary publish | **Yes** for tapehost-api static operator path |
| No manual operator create / customer permission grant | **Yes** (product UI + router) |
| All legacy sites migrated or explicitly blocked | **Partial** — blocking logic yes; **inventory not verified** on live DB |
| Report unresolved risks | **This document** |

---

## Recommended follow-ups (post–Stage 14)

1. E2E testnet playbook: two SIWE users, fund operators, deploy, redeploy, retrieve site.
2. Admin report: applications where `deweb_site_migration.status != completed` and holder ≠ operator.
3. Wire gas preflight into webhook/github deploy enqueue or document exclusion.
4. Remove dead `operator-delegation.ts` router; narrow tapehost-platform legacy docs.
5. Implement production KMS `KeyEncryptionProvider` and staging smoke before any mainnet approval.
6. On-chain migration tool completion + operator-signed verification redeploy per ADR 009 §4.3.

---

## Stop line

Stage 14 validation stops here. No further implementation in this stage.