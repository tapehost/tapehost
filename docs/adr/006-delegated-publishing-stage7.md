# ADR 006: Customer-specific delegated publishing (Stage 7)

| Status | **Engineering** — operator signing path; formal gas/custody sign-off still open |
|--------|-----------------------------------------------------------------------------------|
| Date | 2026-11-26 |
| Depends on | [ADR 005](./005-tapekit-operator-delegation.md), Stages 1–3 signing, Stage 0 fork proofs |

## Pre-flight

| Gate | Status |
|------|--------|
| Smart-account NFT ownership | **Not approved** (ADR 004 NO-GO). Publishing uses **operator EOA** + EOA holder grant only. |
| Model A gas funding | **Not formally approved** (ADR 003 Proposed). Stage 7 implements **on-chain balance check + margin** only — no deposit ledger. |
| Mainnet (196 live) | **Disabled** — `ValidatePublishTarget` / profile allowlist unchanged. |

## Supported publish profile

| Profile | Chain ID | Contracts | Mint/open | Operator writes |
|---------|----------|-----------|-----------|-----------------|
| `public-testnet-1952` | 1952 | Tapehost harness | Shared key (legacy) | **Blocked** when `TAPEHOST_OPERATOR_PUBLISH_ENABLED=1` |
| `operator-delegated-fork` | 1952 (Anvil fork) | Production TapeKit pins | **Reuse** existing container (no mint per deploy) | Signed via `/internal/operator-signing/sign` |

**Blocker (documented):** Initial circuit mint + open on production TapeKit requires the **NFT holder**, not the Tapehost operator. Stage 7 **updates** an existing container only. First-time sites must obtain container via holder flow (or legacy harness — not combined with operator mode).

## Flow

1. Deployment worker claim plan includes `operatorPublish` metadata (applicationId, queueId, operatorWalletId, reuse snapshot).
2. `deweb-deployer` profile `operator-delegated-fork` uploads files via operator-signed legacy txs.
3. API signing enforces job claim, wallet customer match, TapeKit delegation, NFT holder, on-chain operator TTL.
4. No `TAPEHOST_TESTNET_PRIVATE_KEY` when operator publish enabled.