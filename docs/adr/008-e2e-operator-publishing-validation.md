# ADR 008: End-to-end operator wallet and publishing validation (Stage 8)

| Status | **Validation report** — not production-ready |
|--------|-----------------------------------------------|
| Date | 2026-11-26 |
| Scope | Read-only assessment + automated test execution where local infra exists |

## Executive summary

**Final recommendation: NO-GO** for production customer-facing delegated publishing on live X Layer.

Local/unit/fork evidence supports **engineering confidence** in Stages 1–3, 6, and partial Stage 7. **Required product/custody approvals are unsigned**, **Stage 4 funding is design-only**, **Stage 5 smart-account path is NO-GO**, **full E2E customer journey was not executed** in this run (no SIWE + UI + Anvil + worker + signing + viewer in one automated suite), and **TapeKit NFT-transfer / operator persistence** shows **fork flakiness** that must be reconciled before relying on ADR 002’s transfer semantics.

---

## Stage completion and approval gate

| Stage | Claimed scope | Implementation | Acceptance / approval |
|-------|---------------|----------------|------------------------|
| **0** | TapeKit operator verify | **Done** — `apps/tapekit-operator-verify/`, ADR 002 Accepted | ADR 002 § Human approval (Model A, TTL, EOA holder) — **open** |
| **1** | Wallet custody | **Done** — encryption, `operator_wallet` | No separate product sign-off artifact |
| **2** | Lifecycle API | **Done** — tRPC, lifecycle events | Org-owner = customer for signing — **product note only** |
| **3** | Isolated signing | **Done** — internal route, receipts | **Not wired** to default publish path unless `TAPEHOST_OPERATOR_PUBLISH_ENABLED=1` |
| **4** | Gas funding design | **Design only** — ADR 003 Proposed | **All ADR 003 decision rows — open** |
| **5** | Smart-account spike | **Report only** — ADR 004 | **Product NO-GO** on SA-owned NFT |
| **6** | Customer delegation | **Done** — DB, tRPC, UX, signing guard | EOA holder grant; formal ADR 002/004 approvals **open** |
| **7** | Delegated publish | **Partial** — `operator-delegated-fork`, worker plan | **No first-deploy** mint path; legacy Go platform worker since removed; Model A **not approved** |

**Missing for stated E2E journey:** automated 16-step journey; three-customer concurrent publish harness; gas ledger; production KMS; public **1952** production TapeKit (vs harness / fork).

---

## 1. End-to-end test report

### Automated tests executed (this validation run)

| Suite | Command | Result |
|-------|---------|--------|
| Operator wallet (unit + DB integration if reachable) | `pnpm --filter tapehost-api test:operator-wallet` | **32 passed** |
| TapeKit delegation calldata/state | `pnpm --filter tapehost-api test:tapekit-operator-delegation` | **4 passed** |
| DeWEB publish package | `go test -mod=readonly ./apps/deweb-deployer/deployer/publish/...` | **PASS** |
| TapeKit fork (full suite, Anvil `18545`) | `go test ./apps/tapekit-operator-verify/...` | **FAIL** — `TestNftTransferDoesNotAutoRevokeOperator_VERIFIED` (`NotOwner` after transfer) |
| Stage 6 fork subset | same, `-run Stage6` | **FAIL** — `TestStage6_NftTransferOperatorStillActive_VERIFIED` (same class) |

### E2E journey checklist (manual — **not executed end-to-end in Stage 8**)

| Step | Verdict | Evidence |
|------|---------|----------|
| 1. SIWE sign-in | **Not run** | Wallet auth exists; no Stage 8 automated flow |
| 2–4. Provision operator EOA + encrypt | **Partial** | Manager tests; requires `DATABASE_URL` for integration |
| 5. NFT ownership / container | **Gap** | Operator publish **reuses** snapshot; **no** holder mint in operator mode |
| 6–7. Authorize + on-chain verify | **Unit + UX** | tRPC + reconciliation; fork `setOperator` Stage 0/6 (minus transfer flake) |
| 8–13. Deploy → sign → publish → hash verify | **Partial** | Stage 7 path; needs Anvil + flags + delegation + prior `dewebPublish` |
| 14. DeWEB viewer | **Not run** | Viewer paths unchanged |
| 15–16. Revoke → publish rejected | **Fork + signing guard** | Stage 6 revoke tests; signing service delegation check (mocked in unit tests) |

**Conclusion:** Architecture **components** are testable in isolation; **full journey** remains **UNVERIFIED** as a single reproducible pipeline in CI.

---

## 2. Multi-tenant isolation report

| Criterion | Automated evidence | Gap |
|-----------|-------------------|-----|
| Distinct operator EOA per customer | Manager provision idempotency tests | No **3-customer** provision e2e |
| Keys bound to `customer_user_id` | Schema + signing customer resolution tests | |
| Container scope | Delegation unique `(application_id, container)` | |
| No cross-customer metadata | Public metadata assertions in lifecycle tests | No penetration-style API tests |
| No cross-customer publish | Signing rejects wallet/customer mismatch (unit) | No dual-worker concurrency test |
| Concurrent different customers | — | **Not tested** |
| Serialize same customer | Go `withOperatorPublishLock` (basic sequential test) | No stress test |
| Disable one customer | Disable lifecycle tests | No multi-tenant disable isolation test |

**Verdict:** **Design-level isolation** is consistent with schema and signing checks; **multi-tenant concurrency** is **UNVERIFIED**.

---

## 3. Security review

| Area | Finding | Severity |
|------|---------|----------|
| Key generation | `viem` `generatePrivateKey`; per-customer addresses | OK for v1 dev |
| Encryption | Local AES-256-GCM + AAD context (`TAPEHOST_OPERATOR_WALLET_ENV`) | **High custody** — no KMS in prod |
| DB access | Standard app DB; ciphertext only in `operator_wallet` | Needs prod DB ACL review |
| Signing isolation | Bearer token; no key in API response; allowlist `to` | OK |
| Job auth | Claimed queue + lease for signing | OK |
| Customer isolation | Org owner resolution; wallet id match | Deploying member ≠ owner — **product risk** |
| Operator scope | `putFile`, `appendChunk`, `setFallback`, **`removeFile`** | UX documents; **not upload-only** |
| TTL / revoke | On-chain reconciliation; holder mismatch blocks sign | NFT transfer flake undermines transfer policy confidence |
| Gas accounting | Pre-tx balance + margin env; **no** ledger | ADR 003 not implemented |
| Nonce | Per-address lock + tracker in Go publisher | Single-process; not DB-backed |
| Secrets in logs | Signing errors scrub PK patterns in HTTP mapper | Continue audit on workers |
| Disable / incident | `disable` + admin re-enable; no auto-revoke on NFT transfer | Operational runbooks **missing** |

---

## 4. Remaining technical debt

1. **First container / mint-open** for operator-only publish mode.
2. **Public 1952** production TapeKit vs harness vs fork (three environments).
3. **Fork flake:** operator after NFT transfer (`NotOwner` vs ADR 002 “operator persists”).
4. ~~Legacy Go platform publish worker~~ removed; use tapehost-api + tapehost-build only.
5. **Gas deposits, ledger, reconciliation** (Stage 4).
6. **KMS / HSM** instead of `TAPEHOST_OPERATOR_WALLET_MASTER_KEY`.
7. **DB-backed publish locks / nonce** across multiple workers.
8. **EIP-7702 / smart-account holder** (Stage 5 NO-GO).
9. **Post-publish gas receipts** tied to deployments.
10. **E2E CI** wiring SIWE → provision → delegate → deploy → viewer.

---

## 5. Production deployment checklist (no mainnet enablement)

- [ ] Approve **Model A** custody and ToS (ADR 003 § Decisions).
- [ ] Approve **EOA holder** grant vs smart-account product (ADR 002/004/005).
- [ ] Production **KMS** for `operator_wallet` master key; rotation runbook.
- [ ] **Signing service** on private network; mTLS or token rotation; rate limits.
- [ ] **DB** least privilege; no decrypt API; audit `operator_wallet_lifecycle_event` + delegation table.
- [ ] **Monitoring:** failed sign, delegation `holder_mismatch`, low operator balance, nonce errors.
- [ ] **Alerts:** signing 403 spike, RPC errors, publish partial failure.
- [ ] **Gas ops:** customer OKB top-up UX + minimum balance policy (not built).
- [ ] **Delegation TTL** defaults and renewal UX; holder transfer playbook.
- [ ] **Incident:** disable operator wallet + on-chain revoke template.
- [ ] **RPC:** profile-tagged endpoints (never chain-id-only); mainnet **off** until separate review.
- [ ] **Contract pins** verified on target network before any live cutover.
- [ ] Reconcile **Stage 0 vs Stage 5** `NotActivated` / transfer behavior on pinned impl.

---

## 6. Unresolved product and custody decisions

| # | Decision | Status |
|---|----------|--------|
| 1 | Model A: customer funds operator EOA | **Open** (ADR 003) |
| 2 | Custody framing / ToS for OKB on Tapehost operator addresses | **Open** |
| 3 | Withdrawal vs non-refundable gas float | **Open** |
| 4 | Smart-account-owned NFT product path | **NO-GO** (ADR 004) until proven |
| 5 | EOA-as-holder for `setOperator` grant | **Engineering default**; product sign-off **open** |
| 6 | Who is “customer” for org deploys (owner vs deployer) | **Open** |
| 7 | Mainnet / chain 196 publishing | **Explicitly disabled** |
| 8 | Initial circuit mint responsibility (holder vs Tapehost) | **Open** — blocks pure operator onboarding |

---

## 7. GO / NO-GO

| Scope | Decision | Rationale |
|-------|----------|-----------|
| **Production** delegated publishing (customers, live network) | **NO-GO** | Unsigned custody/gas; incomplete E2E; first-deploy gap; fork transfer uncertainty |
| **Controlled testnet / fork** engineering | **CONDITIONAL GO** | With `TAPEHOST_OPERATOR_PUBLISH_ENABLED=1`, Anvil fork, prior `dewebPublish`, active delegation, funded operator |
| **Smart-account NFT ownership** | **NO-GO** | ADR 004 |
| **Shared platform publish key** as fallback | **REJECTED** | Blocked when operator publish enabled; do not re-enable for “convenience” |

---

## Reproducible validation commands

```bash
# API unit tests
pnpm --filter tapehost-api test:operator-wallet
pnpm --filter tapehost-api test:tapekit-operator-delegation

# Go publish validators
go test -mod=readonly ./apps/deweb-deployer/deployer/publish/... -count=1

# TapeKit fork (requires Anvil)
anvil --chain-id 196 --fork-url https://rpc.xlayer.tech --port 18545
export TAPEKIT_OPERATOR_VERIFY_RPC=http://127.0.0.1:18545
go test -mod=readonly ./apps/tapekit-operator-verify/... -count=1 -timeout 5m -v
```

---

## References

- ADRs 002–007
- `packages/server/src/lib/operator-wallet/SIGNING.md`
- `docs/adr/006-delegated-publishing-stage7.md` (limitations)