# ADR 009: Operator V1 architecture audit and full migration plan (Stage 9)

| Status | **Audit & plan only** — no implementation in Stage 9 |
|--------|------------------------------------------------------|
| Date | 2026-11-26 |
| Input | Approved V1 product decisions (operator auto-provision, no manual grant, sunset legacy publisher, restore sign-in/register UX) |

## Executive summary

Today Tapehost runs **two parallel publishing models**: (1) **legacy shared testnet EOA** + `public-testnet-1952` mint/open/upload, and (2) **partial operator path** gated by `TAPEHOST_OPERATOR_PUBLISH_ENABLED=1`, requiring manual operator provision, manual TapeKit `setOperator`, prior `dewebPublish`, and signing via `/internal/operator-signing/sign`. **V1 decisions require collapsing to a single model**: per-customer operator EOA (auto-provisioned), operator-funded gas, operator mint/open/update, **no customer `setOperator` UX**, and **legacy publisher sunset**.

**Critical tension:** ADR 002 Model A assumed customer-signed `setOperator`. V1 decision #8 removes that. The approved target model is **operator-as-controller**: new NFTs minted to / opened by the **customer operator EOA**; content updates signed with the custodied operator key **as holder or as TapeKit operator** without any customer on-chain authorization step.

**Migration risk:** TapeKit verified that **NFT transfer does not reset container editor** and **operator mappings persist across transfer**. Existing sites owned by the legacy key may require **Tapehost-run on-chain migration** (legacy EOA only—never customer-facing) before customer operators can update content without container address changes.

**Recommendation:** Implement in **staged gates** with fork proofs before mainnet; keep legacy key in HSM/vault for migration window only; **production NO-GO** until Stage 9 spikes complete (see risks).

---

## 1. Legacy dependency inventory

### 1.1 Environment variables & secrets

| Symbol | Where used | Role |
|--------|------------|------|
| `TESTNET_PRIVATE_KEY` | Root `.env.example`, `apps/shared/env/env.go`, CLI/tapeout | Shared publisher fallback |
| `TAPEHOST_TESTNET_PRIVATE_KEY` | `tapehost-platform`, `publish_site_http.go` | Platform/worker shared publisher |
| `testnet-wallet.txt` | `apps/deweb-deployer/`, `apps/shared/env` | File fallback for shared key |
| `TAPEHOST_DEWEB_NETWORK_PROFILE` / default | `publish-deweb.ts` | Defaults to `public-testnet-1952` |
| `TAPEHOST_OPERATOR_PUBLISH_ENABLED` | API, Go HTTP publish, `resolve-publish-plan.ts` | Opt-in operator mode (default **off**) |
| `TAPEHOST_OPERATOR_WALLET_MASTER_KEY` | Operator encryption | Required for operator router boot |
| `TAPEHOST_OPERATOR_SIGNING_TOKEN` | Operator signing HTTP | Worker → API signing |
| `DEPLOYMENT_WORKER_TOKEN` | Signing fallback | Shared with worker auth |

### 1.2 Signing & publish code paths (legacy)

| Component | Path | Behavior |
|-----------|------|----------|
| Harness publisher | `apps/deweb-deployer/deployer/publish/testnet_harness.go` | **Mint**, **open**, `putFile`, `setFallback` with shared `pk` |
| Publish router | `apps/deweb-deployer/deployer/publish/publish.go` | Selects harness vs operator-delegated vs local-fork |
| HTTP publish | `apps/deweb-deployer/deployer/publish_site_http.go` | Resolves PK from env when operator flag off |
| CLI publish | `apps/deweb-deployer/deployer/publish_site_cli.go` | PK from spec/env (**no** operator gate) |
| Static deploy (API) | `apps/tapehost-api/server/utils/tapehost-build/deploy-static.ts` | Merges operator plan only if flag on; else legacy via `invokeDewebPublish` |
| **tapehost-platform worker** | `apps/tapehost-platform/internal/publishworker/orchestrator.go` | **Always** `public-testnet-1952` + `TAPEHOST_TESTNET_PRIVATE_KEY` — **no operator integration** |
| Harness addresses | `apps/testnet-contracts/config/addresses.testnet.json` | Processor, opener, registry on 1952 |

### 1.3 Fallbacks when operator “missing”

| Condition | Behavior today |
|-----------|----------------|
| `TAPEHOST_OPERATOR_PUBLISH_ENABLED` unset | `resolveOperatorDelegatedPublishPlan` returns `null` → legacy publish |
| Operator enabled, no wallet | **Throws** (fail closed on worker plan) |
| Operator enabled, no delegation | **Throws** |
| Operator enabled, no prior `dewebPublish` | **Throws** (no first mint in operator mode) |
| Signing guard | `assertTapekitOperatorDelegationForPublishing` requires DB + on-chain delegation |

### 1.4 Database & associations

| Store | Contents | Legacy coupling |
|-------|----------|-----------------|
| `deployment.dewebPublish` (jsonb) | `container`, `tokenId`, `processor`, `chainId`, txs | On-chain assets created by **legacy signer**; not keyed to `operator_wallet` |
| `operator_wallet` (0210) | Per-customer operator address, encrypted key | **Not** linked to NFT ownership |
| `operator_container_delegation` (0213) | Grant TTL, holder address, operator address | Assumes **customer holder** called `setOperator` |
| `operator_signing_receipt` (0212) | Replay protection for operator-signed txs | Operator path only |
| `user.primaryWalletAddress` | SIWE identity | **Distinct** from operator EOA |

**No table** today records “which EOA owns token X” beyond snapshot fields in `dewebPublish`.

### 1.5 Workers, scripts, tests

| Asset | Legacy dependency |
|-------|-------------------|
| `go test ./apps/deweb-deployer/...` | Harness + local fork proofs |
| `apps/shared/cmd/tapeout` `deploy-testnet`, `proof-deweb-testnet` | Shared key |
| `apps/tapekit-operator-verify/` | Fork tests for `setOperator` / transfer (Stage 0/6) |
| CI / README | Document `TESTNET_PRIVATE_KEY` |

### 1.6 Operator wallet implementation (current)

| Area | Location | V1 gap |
|------|----------|--------|
| Provision | `operatorWallet.provision` tRPC; `OperatorWalletManager` | **Manual** only; no login hook |
| Encryption | `local-aes-gcm-provider.ts`, `TAPEHOST_OPERATOR_WALLET_MASTER_KEY` | Local AES—not KMS |
| Signing | `signing-service.ts`, `/internal/operator-signing/sign` | Requires **delegation** guard |
| Balance | `operatorWallet.balance`, Operator UI | OKB display; no ledger (ADR 003) |
| UX | `/operator` sidebar, `show-operator-hub.tsx` | Manual create, top-up, TapeKit grant UI |
| Lifecycle | `disable` / admin `reenable` | Present |

### 1.7 Authentication (current)

| Area | State |
|------|--------|
| SIWE | `tapehostWalletAuthPlugin` — `/wallet/challenge`, `/wallet/verify`; chains default **1952** |
| Wallet-first lane | `TAPEHOST_WALLET_AUTH_ENABLED` disables email/password in `auth.ts` |
| Routes | Vite app: `/` → `/home`; **no** `/login` or `/register` in `pages-next` |
| Sign-in UX | Header `TapehostWalletControl` on dashboard shell |
| Session | Better Auth + `activeOrganizationId`; wallet verify → redirect `/home` |
| Docs | `WALLET_AUTH_STAGE5_CUTOVER.md` describes `/register` redirects **not present** in current router |

### 1.8 Publishing & ownership (current)

| Step | Legacy harness | Operator-delegated |
|------|----------------|---------------------|
| Mint | Shared key → `processor.mint()` | **Not supported** |
| Open | Shared key must **own** token → `opener.open` | Reuses existing container |
| Upload | Shared key (holder) direct `putFile` | Operator EOA via API signing + **delegation** |
| Domains | Tapehost app `domain` table (off-chain); on-chain `DomainBinding` not in publish path | Unchanged |
| Redeploy | New mint **per deployment** (`ContainerNewPerDeployment`) in harness | Reuse container snapshot |

---

## 2. Current vs desired architecture

```mermaid
flowchart TB
  subgraph current["Current (dual path)"]
    U1[Customer SIWE EOA]
    OW1[Operator EOA - manual provision]
    LK[Legacy shared EOA]
    U1 -->|optional setOperator UI| TK1[TapeKit SiteRegistry]
    LK -->|mint open putFile default| TK1
    OW1 -->|if flag + delegation + prior publish| TK1
  end

  subgraph target["Desired V1"]
    U2[Customer SIWE EOA - identity only]
    OW2[Operator EOA - auto on register/login]
    U2 -->|no on-chain grant| ID[Session / org]
    ID --> OW2
    OW2 -->|mint open putFile all publishes| TK2[TapeKit]
    C2[Customer funds OKB on OW2]
    C2 --> OW2
  end

  subgraph migration["Migration window"]
    LK2[Legacy EOA - vault only]
    LK2 -->|automated setOperator and/or transfer| OW2
    LK2 -.->|sunset| X[Removed from publish hot path]
  end
```

| Dimension | Current | V1 target |
|-----------|---------|-----------|
| Publisher identity | Shared testnet key | Per-customer operator |
| Provision | Manual button | Auto on sign-in / registration |
| TapeKit authorization | Customer `setOperator` UI | **None** (operator is holder or pre-authorized by migration) |
| First deploy | Legacy mint | Operator mint to operator address |
| Gas | Legacy key or operator (if funded) | Always operator OKB |
| Auth screens | Wallet in header only | **Restore** dedicated sign-in / register |
| Platform worker | Legacy only | Operator signing |

---

## 3. Database migration plan

### 3.1 Schema changes (proposed)

| Change | Purpose |
|--------|---------|
| `operator_wallet.autoProvisionedAt` | Audit auto vs migrated |
| `operator_wallet.provisionTrigger` | `login` \| `registration` \| `backfill` |
| `deweb_publish_asset` table (new) | Normalize snapshot: `applicationId`, `deploymentId`, `tokenId`, `container`, `processor`, `chainId`, `legacyOwnerAddress`, `migrationStatus`, `migratedAt` |
| `operator_container_delegation` | **Deprecate** for V1 or repurpose as migration audit only |
| Optional `operator_gas_ledger` | Per ADR 003 when funding UX ships |
| `user` / `organization` | Link `customerUserId` = org owner for operator binding (unchanged rule) |

### 3.2 Data backfill (no on-chain in Stage 9)

1. For each org owner `user.id`: ensure `operator_wallet` row (backfill job).
2. For each `deployment.dewebPublish` with `status=done`: insert `deweb_publish_asset` with `migrationStatus=pending`.
3. Map `applicationId` → `customerUserId` via existing `resolveCustomerUserIdForApplication`.
4. Do **not** delete `dewebPublish` jsonb until cutover verified.

### 3.3 Migrations SQL sequence (implementation stage)

| Order | Migration |
|-------|-----------|
| 0214 | `deweb_publish_asset` + indexes |
| 0215 | Operator wallet provision metadata columns |
| 0216 | Optional: mark `operator_container_delegation` read-only / archive |

---

## 4. Existing NFT / container migration strategy

### 4.1 Facts (ADR 002 / Stage 0)

- Only **holder** may `setOperator` / transfer NFT.
- **Operator** may `putFile`, `appendChunk`, `setFallback`, `removeFile` when granted.
- **NFT transfer does not** clear operator mapping; **editor may not** follow new holder (must verify on fork for each container state).

### 4.2 Per-site classification

| Class | On-chain state | Automated migration (legacy EOA) |
|-------|----------------|----------------------------------|
| **A** | Legacy holds NFT; legacy is editor; no operator set | **Path 1:** `setOperator(container, customerOperator, maxTTL)` then optional `transferFrom` → operator |
| **B** | Legacy holds NFT; operator already = customer operator | Metadata only |
| **C** | Legacy holds NFT; different operator set | Legacy `setOperator(container, customerOperator, ttl)` |
| **D** | NFT transferred to customer SIWE EOA (not Tapehost operator) | Legacy or holder `setOperator` to Tapehost operator **or** transfer NFT to operator EOA |
| **E** | Contract-account NFT holder | **No auto migration** (ADR 004 NO-GO) — manual support |

### 4.3 Required fork proofs (before production migration)

Run new suite `tapekit-migration-verify` on Anvil fork of **1952 production TapeKit** (not harness bytecode if divergent):

1. Legacy mint/open/upload site (reproduce production).
2. Legacy calls `setOperator(container, OpCust, ttl)` — **no customer tx**.
3. OpCust publishes via operator signing path — content address unchanged.
4. Legacy `transferFrom` → OpCust — verify `putFile` still succeeds (holder vs operator).
5. Negative: editor stuck after transfer if opener semantics block — document **Class F unmigratable**.

**Stage 9 action:** design tests only; **execute in Stage 10.**

### 4.4 Preserving container address & domains

- **Container address** is deterministic from processor/token/open sequence — **do not re-mint** for migration.
- **Tapehost domains** (Traefik/DNS) point to viewer URLs with `container` query — unchanged if container bytes32 stable.
- **On-chain domain bindings** (if used later): may require holder = customer; out of scope for current publish worker.

### 4.5 Customers who cannot auto-migrate

- Smart-account NFT holders.
- Sites where legacy key lost or not custodied.
- Fork proof failures (editor lock).
- **Playbook:** export `dewebPublish` snapshot + static bundle; support-guided new mint on operator (new container URL) with redirect notice.

---

## 5. Authentication & provisioning plan

### 5.1 Auto-provision operators

| Event | Action |
|-------|--------|
| First wallet verify (new user) | `provisionOperatorWallet(userId, defaultChainId)` in hook after session create |
| Existing user login | Idempotent provision if no active wallet |
| Backfill job | One-time for all org owners |

**Hook location (implementation):** `tapehostWalletAuthPlugin` post-verify and/or Better Auth `session.create.after` when wallet auth provider — **not** email-only sessions.

**Failure mode:** Fail login with clear error if encryption misconfigured (do not silent-fallback to legacy publish).

### 5.2 Restore sign-in / registration

| Route | Target behavior |
|-------|-----------------|
| `/` | Marketing or redirect to `/login` |
| `/login` | Wallet SIWE + optional passkey/SSO per cutover doc |
| `/register` | Wallet SIWE registration + **auto operator provision** |
| `/home` | Authenticated dashboard (unchanged) |

Regenerate `pages-next` routes; align with `WALLET_AUTH_STAGE5_CUTOVER.md` intent.

### 5.3 Guards

- Dashboard routes: session required (unchanged).
- Remove requirement to visit `/operator` before first deploy.
- Operator page becomes **funding + status** only (no create, no TapeKit grant).

---

## 6. Legacy account sunset plan

### Phase 0 — Inventory (Stage 9) ✓

This document.

### Phase 1 — Dual-write / shadow

- Auto-provision all customers.
- New profile: `operator-testnet-1952` (name TBD): mint/open as operator on 1952.
- Feature flag `TAPEHOST_LEGACY_PUBLISH_ALLOWED=1` for rollback.

### Phase 2 — New publishes operator-only

- Default flag: operator on, legacy off for **new** applications.
- Block `public-testnet-1952` + shared key at HTTP layer (already when operator flag on).
- Update **tapehost-platform** publish worker or retire platform in favor of tapehost-api worker.

### Phase 3 — Site migration batch

- Run legacy migration bot per `deweb_publish_asset` pending rows.
- Verify viewer hash post-migration.

### Phase 4 — Sunset

- Remove `TESTNET_PRIVATE_KEY` from runtime env for API/workers (vault-only for one-time scripts).
- Remove delegation UI, `operator_container_delegation` write path, `assertTapekitOperatorDelegationForPublishing` (replace with holder-is-operator or migration-complete check).
- Delete harness default from `publish-deweb.ts`.

---

## 7. Risks & recovery

| Risk | Impact | Mitigation |
|------|--------|------------|
| Editor lock after NFT transfer | Site unmigratable without new container | Fork proof; Class F playbook |
| Legacy key compromise during migration | Mass asset theft | Vault/HSM; rate limits; key not in API env |
| Operator key compromise | Per-customer blast radius | KMS, rotation, disable wallet |
| Insufficient OKB on operator | Failed deploy mid-upload | Pre-publish balance check (partial in Go) |
| ADR 002 vs V1 #8 conflict | Rework signing guards | Operator-as-holder model |
| NFT transfer test flake (ADR 008) | Wrong migration assumptions | Re-run Stage 0 on 1952 fork |
| tapehost-platform legacy worker | Split brain | Single worker code path or deprecate |
| No gas ledger | Support disputes | ADR 003 implementation before GA |

**Recovery:** `TAPEHOST_LEGACY_PUBLISH_ALLOWED=1` + delegation disabled + restore shared key **only** in controlled incident (documented break-glass, not product path).

---

## 8. Implementation stages & acceptance criteria

### Stage 10 — Fork proofs & operator-first mint

| Criterion | Accept when |
|-----------|-------------|
| Operator mint/open/upload on 1952 fork | E2E Go test green |
| No shared PK in test | `ErrSharedKeyForbidden` if set |
| Container reuse + update | Operator updates existing site |

### Stage 11 — Auto-provision & auth UX

| Criterion | Accept when |
|-----------|-------------|
| New registration creates operator | DB row + address returned in session bootstrap |
| Login backfill | Existing users get wallet on next login |
| `/login`, `/register` live | Manual QA + wallet-auth tests |
| Manual create removed | Operator page has no provision button |

### Stage 12 — Publish path cutover (tapehost-api)

| Criterion | Accept when |
|-----------|-------------|
| Default publish uses operator profile | No env shared key on API worker |
| First deploy works | Mint/open as operator |
| Signing guard updated | No delegation required for V1 |
| Integration test | SIWE → deploy → viewer 200 |

### Stage 13 — Legacy site migration

| Criterion | Accept when |
|-----------|-------------|
| Migration bot | ≥1 legacy site Class A migrated on testnet |
| Viewer unchanged | Same container id, content hash match |
| Customer zero txs | Migration logs show only legacy EOA |

### Stage 14 — Sunset & cleanup

| Criterion | Accept when |
|-----------|-------------|
| `TAPEHOST_TESTNET_PRIVATE_KEY` absent from prod worker env | Config scan |
| tapehost-platform publish worker updated or disabled | Architecture sign-off |
| Delegation UI removed | No `TapekitOperatorDelegation` in web |
| ADR 008 re-run | CONDITIONAL GO for testnet |

### Stage 15 — Production gates (out of Stage 9 scope)

- ADR 003 funding approved.
- KMS for `TAPEHOST_OPERATOR_WALLET_MASTER_KEY`.
- Mainnet TapeKit pin & legal review.

---

## Appendix A — V1 decisions vs codebase

| # | Decision | Today | Gap |
|---|----------|-------|-----|
| 1 | One operator per customer | Implemented | — |
| 2 | Auto provision on sign-in/register | **Missing** | Stage 11 |
| 3 | Encrypted at rest | Implemented | KMS for prod |
| 4 | Tapehost signing | Implemented | Needs mint path |
| 5 | Customer funds OKB | Partial UI | Ledger optional |
| 6 | Operator pays gas | Partial | Default path |
| 7 | No manual create | **Violated** | Remove UI |
| 8 | No manual authorize | **Violated** | Remove delegation UX + guards |
| 9 | Operator mint/open new sites | **Violated** | Stage 10 |
| 10 | Sunset legacy | **Violated** | Stages 12–14 |
| 11 | SIWE identity | Implemented | — |
| 12 | Restore sign-in/register | **Violated** | Stage 11 |

---

## Appendix B — Files to touch (implementation reference; **no changes in Stage 9**)

- Publish: `testnet_harness.go`, `operator_*.go`, `publish.go`, `publish-deweb.ts`, `deploy-static.ts`, `resolve-publish-plan.ts`
- Workers: `tapehost-build/cmd/deployment-worker`, `tapehost-platform/internal/publishworker`
- Auth: `packages/server/src/lib/auth.ts`, `wallet-auth/plugin.ts`, `pages-next/login|register`
- UX: `show-operator-hub.tsx`, remove `tapekit-operator-delegation.tsx` from product surface
- Signing: `signing-service.ts`, `publishing-guard.ts`

---

*Stage 9 complete — audit and plan only. No production code, key deletion, NFT transfers, or mainnet publishing performed.*