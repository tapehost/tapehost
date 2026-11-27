# ADR 003: Operator gas funding and accounting (design only)

| Status | **Proposed** — design for Stage 4; **no deposits, transfers, or withdrawals implemented** |
|--------|----------------------------------------------------------------------------------------------|
| Date | 2026-11-26 |
| Depends on | [ADR 002](./002-tapekit-operator-and-gas.md) (TapeKit operator semantics, Model A sketch), Stages 1–3 (operator wallet custody + internal signing) |

## Context (current implementation)

| Area | State |
|------|--------|
| **Operator wallet** | One active EOA per Tapehost user (`operator_wallet`), encrypted at rest, lifecycle events, disable/admin re-enable |
| **Customer identity for publishing** | Signing resolves customer as **organization owner** from `applicationId` (not deploying member) — may need product refinement |
| **Signing** | Internal `POST /internal/operator-signing/sign`; legacy txs; job must be **claimed** with valid lease; destination allowlist via `TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO` |
| **Publishing execution** | Go `deweb-deployer` / `testnet_harness` still uses **shared** `TAPEHOST_TESTNET_PRIVATE_KEY` via cast — **not** wired to per-customer operators yet |
| **On-chain fee accounting** | `operator_signing_receipt` records signed payloads, not broadcast receipts or gas used |
| **Fiat billing** | Stripe subscriptions on `user` / org owner — **no** OKB ledger |
| **Chain policy** | Operator wallets default **1952** (X Layer testnet); chain `1` blocked; mainnet publish **out of scope** |
| **RPC** | `XLAYER_TESTNET_RPC` / `https://testrpc.xlayer.tech/terigon` (see `apps/shared/env`) |

### Non-negotiable gas rule (all models)

Transactions signed by a **dedicated operator EOA** are paid from **that EOA’s native balance (OKB on X Layer)**. A customer’s smart-account OKB balance does **not** pay gas for txs sent by a separate operator EOA unless the architecture explicitly moves to a model where the **same account** that holds OKB also signs (Model B platform-funded EOA same rule; Model C SA signs).

---

## Model comparison

### Model A — Customer-funded dedicated operator EOA

| Dimension | Analysis |
|-----------|----------|
| **Operator address exposure** | Customer sees **public** `operatorAddress` from Stage 2 tRPC (`operatorWallet.get` / `provision`) — same address used for OKB deposits |
| **Deposit attribution** | On-chain: credits attributed by **unique operator address** per customer (1:1). Must index `Transfer`/native incoming txs to `operator_address` + chain id. No shared hot wallet. |
| **Cross-customer isolation** | DB FK `customer_user_id` + unique `operator_address`; ledger partitions by `operator_wallet_id`; signing rejects wallet/customer mismatch (Stage 3) |
| **Fee calculation / reconciliation** | After broadcast: `receipt.gasUsed * effectiveGasPrice` per tx; aggregate per `deploymentId` / `queueId`; match to `operator_signing_receipt` → new `operator_gas_ledger` debit rows |
| **Insufficient balance** | Pre-flight: RPC `eth_getBalance(operatorAddress)` vs estimated publish budget (+ margin). Fail job **before** sign or after failed broadcast with structured error; no silent platform subsidy |
| **Wallet disabled** | Publish blocked (wallet inactive); **remaining OKB stays on-chain** at operator address — product must label as “gas balance”, not withdrawable via Tapehost until policy approved |
| **Refunds / withdrawals** | **Not in V1** without legal/custody approval: customer could send OKB out manually from their own EOA if they somehow obtained the key (they cannot); only Tapehost can move funds via operator key — **custodial movement requires explicit product/legal sign-off** |
| **Custody / legal** | Tapehost holds operator **private keys** (Stages 1–3). Customer-funded OKB on those addresses is **Tapehost-operated hot wallet** from a regulatory/UX perspective — disclose clearly; minimal float; KMS path planned |

**Pros:** Aligns with ADR 002 verified TapeKit path (`setOperator` + operator EOA txs). **Cons:** Custody of keys + customer funds on Tapehost-controlled addresses; deposit UX and accounting burden.

---

### Model B — Tapehost-funded operator EOA

| Dimension | Analysis |
|-----------|----------|
| **Funding** | Platform tops up each operator EOA (or a pool — **rejected**: ADR forbids shared operator wallet) |
| **Volatility** | Platform bears OKB price / gas spikes; must cap publishes per plan |
| **Quotas / billing** | Map gas to Stripe metered usage or included quota in subscription; lag between on-chain spend and invoice |
| **Abuse** | Requires per-customer spend limits, anomaly detection, disable on threshold |
| **Reconciliation** | Platform treasury outflows vs per-customer ledger; finance owns OKB inventory |
| **Ops cost** | Treasury management, alerting, refills, chain monitoring |

**Pros:** Smoother onboarding (no OKB deposit). **Cons:** Platform risk, abuse surface, treasury ops; still **Tapehost custody of operator keys** for Model A-like TapeKit path.

---

### Model C — Customer smart-account transactions

| Dimension | Analysis |
|-----------|----------|
| **Gas payer** | If customer **SA** signs publish txs, gas debits **SA balance** — satisfies “customer pays” without OKB on Tapehost operator |
| **TapeKit compatibility** | Stage 0 **VERIFIED**: contract NFT holder calling `setOperator` → `NotActivated()`; operator writes require holder-granted **EOA** operator. ERC-4337 UserOps for each `putFile` are **not** the current harness path |
| **Operator mapping** | `setOperator(container, tapehostOperator, ttl)` still needs a **Tapehost EOA** as `op` for delegated writes — that EOA’s gas is **not** paid by SA unless architecture merges signing identity (not today) |
| **Conclusion for V1** | **Does not replace** Model A operator EOA gas for TapeKit delegated publishes. Possible future for **grant** tx only via customer EOA/7702; publish batch remains operator EOA unless TapeKit / bundler story changes (**UNVERIFIED** for 1952) |

---

## Recommended V1 model

**Recommend Model A (customer-funded dedicated operator EOA)** for product alignment with ADR 002 and existing Stages 1–3, **conditional on human approval below**.

**Do not implement funding, deposits, or withdrawals until approval.**

Rationale:

1. Publishing path already assumes **operator EOA** + `cast`/legacy sign (Stage 3).
2. Per-customer operator address already exists; natural deposit attribution.
3. Avoids platform OKB treasury and gas volatility in V1 (Model B).
4. Model C does not remove operator EOA gas for delegated TapeKit writes.

**Fallback if Model A rejected:** Model B with strict per-customer caps and Stripe reconciliation, still **one operator EOA per customer** (no shared wallet).

---

## V1 design elements (implementation after approval)

### Fund ownership and accounting

| Layer | Owner / system of record |
|-------|---------------------------|
| **On-chain OKB** | Native balance at `operator_wallet.operator_address` |
| **Tapehost ledger** | Append-only **per-wallet** ledger (credits from deposits, debits from confirmed txs) |
| **Customer view** | “Operator gas balance” = ledger `available` or on-chain balance with reconciliation flag |
| **Fiat (Stripe)** | Unchanged for SaaS subscription; **optional** future link for Model B only |

### Deposit attribution

1. Customer copies `operatorAddress` from Tapehost UI (testnet only until policy extends).
2. Indexer or polling job: `eth_getBalance` + optional scan of incoming native transfers **to** `operator_address` on chain **1952**.
3. Insert **credit** ledger row: `{ txHash?, amountWei, source: 'on_chain_transfer' | 'manual_adjustment_admin' }`.
4. Match amount to customer only via **address uniqueness** (DB unique on `operator_address`).

### Gas estimation and safety margin

| Step | Policy |
|------|--------|
| Pre-publish budget | Sum estimated gas for mint + open + per-file `putFile`/`appendChunk` (harness-derived constants + file count from manifest) |
| Margin | Configurable e.g. `TAPEHOST_OPERATOR_GAS_MARGIN_BPS=1500` (15%) on estimate |
| Cap | `TAPEHOST_OPERATOR_MAX_GAS_PER_DEPLOYMENT_WEI` env ceiling |
| Source of estimate | `eth_estimateGas` per planned tx **from operator address** before signing queue |

### Balance monitoring

- Periodic job: refresh on-chain balance per active wallet; compare to ledger; flag `drift` > threshold.
- Alert customer when balance < `low_watermark` (env or per-plan).
- Metrics: `operator_gas_balance_wei`, `operator_gas_ledger_drift`.

### Insufficient-funds behavior

1. Before signing: if `on_chain_balance < estimate + margin` → fail deployment with `OPERATOR_GAS_INSUFFICIENT` (no decrypt/sign).
2. After broadcast failure (underpriced OOG): record failed tx hash if any; do not auto-mint replacement wallet; retry with bumped gas only within same nonce policy and budget check.
3. No silent cross-customer or platform subsidy without explicit Model B approval.

### Transaction fee reconciliation

```text
operator_signing_receipt  →  (broadcast)  →  on-chain receipt
        │                                              │
        └──────────── operator_gas_ledger (debit) ◄────┘
                  gasUsed × effectiveGasPrice
                  links: receipt_id, tx_hash, deployment_id, queue_id
```

Nightly: reconcile sum(debits) vs balance delta on-chain; open exceptions queue for finance.

### Refund / withdrawal (implications only)

| Scenario | V1 design stance |
|----------|------------------|
| Customer disables wallet | Stop signing; OKB remains at address; ledger shows last balance; **no** Tapehost-initiated refund without approved withdrawal product |
| Customer wants OKB back | Requires **approved** withdrawal flow: Tapehost-signed tx from operator EOA to customer-provided **EOA** (not SA), rate-limited, audited — **not built in Stage 4** |
| Wallet rotated (future) | New operator address; old address OKB stranded until withdrawal policy |

### Spending limits

- Per deployment: max gas wei (above).
- Per rolling window: e.g. 24h max OKB spend per `customer_user_id` (ledger sum).
- Tie to Stripe plan tier when billing linkage exists.

### Per-customer nonce serialization

- Single active operator EOA ⇒ nonce is **per address** on chain.
- Serialize signing/broadcast for a given `operator_wallet_id` (mutex/advisory lock key `operator-nonce:{walletId}`) — extends Stage 1 provisioning lock pattern.
- Worker must read `eth_getTransactionCount(operator, pending)` before each sign request.

### Idempotency and retry

- Reuse Stage 3 `request_digest` on signing receipts.
- Broadcast idempotency: store `tx_hash` on ledger; retry same digest returns same signed tx; replacement tx only with explicit bump policy and new digest if nonce reused.
- Queue: deployment `queueId` ties signing receipts; complete only after publish success or recorded partial failure.

### Audit records

Extend lifecycle events (no secrets):

- `gas_balance_refreshed`, `gas_deposit_credited`, `gas_debit_posted`, `gas_insufficient_blocked`, `gas_withdrawal_requested` (future).

---

## Proposed schema changes (minimum — **not applied**)

| Table | Purpose |
|-------|---------|
| `operator_gas_ledger` | Append-only: `id`, `operator_wallet_id`, `customer_user_id`, `direction` (`credit`/`debit`), `amount_wei` (numeric/string), `balance_after_wei` (optional snapshot), `reason` (`deposit`/`publish_tx`/`adjustment`/`withdrawal`), `reference_type`, `reference_id`, `chain_id`, `tx_hash` nullable, `created_at` |
| `operator_gas_balance_snapshot` | Optional cache: `operator_wallet_id`, `on_chain_balance_wei`, `ledger_available_wei`, `as_of`, `reconciled` boolean |
| `operator_gas_deposit_event` | Optional detail: `tx_hash` PK, `operator_wallet_id`, `from_address`, `amount_wei`, `block_number`, `observed_at` |
| `operator_broadcast_receipt` | Links signing → chain: `id`, `operator_signing_receipt_id`, `tx_hash`, `nonce`, `gas_used`, `effective_gas_price_wei`, `status`, `deployment_id`, `queue_id` |
| **Alter** `operator_wallet` | Add `low_balance_threshold_wei`, `spending_limit_wei_per_day` (nullable; plan defaults) |

Indexes: `(operator_wallet_id, created_at)` on ledger; unique `tx_hash` on deposit events and broadcast receipts.

**No** new shared wallet table. **No** customer deposit invoice addresses (EOA address **is** the deposit target).

---

## Funding and reconciliation sequence (Model A)

```mermaid
sequenceDiagram
    participant Customer
    participant TapehostWeb as tapehost-web
    participant API as tapehost-api
    participant Indexer as gas-indexer job
    participant Ledger as operator_gas_ledger
    participant RPC as X Layer RPC (1952)
    participant Sign as internal operator-signing
    participant Worker as deployment-worker
    participant Chain as X Layer chain

    Customer->>TapehostWeb: View operator gas address
    TapehostWeb->>API: operatorWallet.get
    API-->>TapehostWeb: operatorAddress (public)

    Customer->>Chain: Transfer OKB to operatorAddress
    Indexer->>RPC: eth_getBalance / tx scan
    Indexer->>Ledger: INSERT credit (deposit)
    Indexer->>API: lifecycle gas_deposit_credited

    Customer->>TapehostWeb: Deploy site
    TapehostWeb->>API: enqueue deployment
    Worker->>API: claim job
    Worker->>API: preflight gas estimate
    API->>RPC: eth_getBalance + estimateGas
    alt insufficient balance
        API-->>Worker: OPERATOR_GAS_INSUFFICIENT
    else sufficient
        Worker->>Sign: POST /internal/operator-signing/sign
        Sign-->>Worker: signedTransaction
        Worker->>RPC: eth_sendRawTransaction
        RPC->>Chain: tx mined
        Worker->>API: tx receipt
        API->>Ledger: INSERT debit (gasUsed × price)
        API->>API: reconcile ledger vs on-chain snapshot
    end
```

---

## Security and custody risks

| Risk | Mitigation (design) |
|------|---------------------|
| Tapehost key theft | KMS (post–Stage 1 local master), HSM roadmap, minimal OKB float |
| Customer funds on Tapehost-controlled keys | Disclosure, optional withdrawal policy, legal review |
| Cross-customer bleed | Unique address + signing ownership checks; no shared operator |
| Operator persists after NFT transfer (ADR 002) | Short TTL, revoke UX, pause publish if holder changes |
| Ledger vs chain drift | Scheduled reconciliation + alerts |
| Gas griefing / abuse | Per-day caps, estimate caps, disable wallet |
| Mainnet / wrong chain | Chain allowlist 1952; forbidden chain 1 |

---

## Unresolved decisions

1. **Organization owner vs deploying user** as `customer_user_id` for gas and signing — today signing uses **org owner**; deposit UX may expect deployer.
2. **Indexer vs pure balance polling** for deposit attribution (incoming tx hash for support).
3. **Whether fiat subscription includes a gas credit** (hybrid A+B) in a later phase.
4. **EIP-7702 / SA holder** path for `setOperator` grant only — does not resolve operator EOA gas for publishes.
5. **Wire publishing worker** to operator signing + broadcast receipts (Stage 3 gap).
6. **Testnet vs production** OKB semantics and customer communications.

---

## Decisions requiring human approval (before any implementation)

1. **Approve Model A** as V1: customer funds **Tapehost-controlled operator EOA** with OKB for publish gas (vs Model B platform-funded).
2. **Approve custody framing**: customer OKB on operator addresses is **operational gas float**, not a general custodial wallet product; marketing and ToS language.
3. **Approve no withdrawal in V1** vs commit to a later audited withdrawal flow to customer EOA.
4. **Approve minimum OKB / low-balance defaults** and whether deploy is hard-blocked or grace period.
5. **Approve spending limits** per plan tier and abuse response (disable publish vs admin review).
6. **Approve reconciliation ownership** (finance/ops) and acceptable ledger–chain drift tolerance.
7. **Reject or defer mainnet** and chain **196** for operator gas until separate security review (current policy: **1952** testnet).
8. **Confirm NFT transfer / operator TTL policy** (ADR 002) alongside gas pause rules.

---

## References

- [ADR 002](./002-tapekit-operator-and-gas.md)
- `packages/server/src/lib/operator-wallet/SIGNING.md`
- `apps/deweb-deployer/deployer/publish/testnet_harness.go`
- `apps/tapehost-api/server/internal/operator-signing-routes.ts`
- Schema: `operator_wallet`, `operator_wallet_lifecycle_event`, `operator_signing_receipt`, `deployment_queue`