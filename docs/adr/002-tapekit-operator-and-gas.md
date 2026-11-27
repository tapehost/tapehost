# ADR 002: TapeKit `setOperator` and customer-paid gas

| Status | Accepted (Stage 0 — verification complete) |
|--------|-------------------------------------------|
| Date | 2026-11-25 |
| Depends on | [ADR 001](./001-wallet-first-authentication.md) (EOA SIWE unchanged) |

## Context

Tapehost wants customer-owned circuits on X Layer with Tapehost authorized to publish DeWEB content without a customer signature per deployment. Stage 0 verified production TapeKit `SiteRegistry` behavior on a **local Anvil fork of X Layer mainnet (196)** — no mainnet transactions.

Sources:

- `vendor/TapeKit/SPEC.md` §B.5 (documented API)
- Pinned proxy `0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6`, impl `0xa85c4143d1D4A77f54b8e4ecC9E6D1418Afea45f` (`vendor/TapeKit/kernel/src/config.js`)
- Tests: `apps/tapekit-operator-verify/`

## Verified `setOperator` semantics

| Item | Status | Detail |
|------|--------|--------|
| Production overload | **VERIFIED** | `setOperator(address container, address op, uint256 ttl)` — selector `0xc88cb026` (3-arg form; not `setOperator(address,uint256)`) |
| Argument order | **VERIFIED** | `(container, operator, ttlSeconds)` per SPEC §B.5 and fork tests |
| Storage model | **UNVERIFIED** (storage layout) | Emits `OperatorSet(container, operator, setBy, until)` with `until` ≈ `block.timestamp + ttl` (**VERIFIED** from logs) |
| Container scope | **VERIFIED** | Operator may only mutate the given `container` argument |
| Expiry | **VERIFIED** | After `until`, operator `putFile` reverts (`NotOwner()` / `0x30cd7471`) |
| Revocation | **VERIFIED** | Holder may call `setOperator(container, address(0), 0)` or `setOperator(container, op, 0)`; operator then reverts on write |
| Who may grant | **VERIFIED** | Circuit NFT **holder** (effective owner) only; strangers revert `NotOwner()` |

### Authorized operator methods (VERIFIED on fork)

| Method | Operator allowed |
|--------|------------------|
| `putFile` | **YES** |
| `appendChunk` | **YES** |
| `setFallback` | **YES** |
| `removeFile` | **YES** |

### Denied operator methods (VERIFIED on fork)

| Method | Result |
|--------|--------|
| `setOperator` (delegate to another address) | **REVERT** `NotOwner()` — only holder grants |
| `DomainBinding.bind` | **REVERT** (not holder) |
| ERC-721 `transferFrom` on processor | **REVERT** `ERC721InsufficientApproval` (`0x177e802f`) |
| SiteRegistry upgrades / admin | **Not exposed** to operators in this impl |

### NFT transfer vs operator

| Behavior | Status |
|----------|--------|
| Operator mapping cleared on NFT transfer | **VERIFIED FALSE** — `TestNftTransferDoesNotAutoRevokeOperator_VERIFIED`: operator may still publish after holder transfer until TTL or explicit revoke |
| Product implication | Tapehost **MUST** treat NFT transfer as a security event: prompt revoke or short TTL; new holder should call `setOperator(..., 0)` |

### Contract / smart-account NFT holders

| Behavior | Status |
|----------|--------|
| EOAs as NFT holder | **VERIFIED** — `setOperator` and holder writes succeed on fork |
| Contract wallet owns NFT, calls `setOperator` | **VERIFIED** — reverts `NotActivated()` (`0x037c597f`) when holder is a deployed `SmartAccountStub` |
| Implication | Plain ERC-4337 **contract** smart accounts **cannot** be the NFT owner for TapeKit editor flows unless holder is an **EOA** or **EIP-7702 delegated EOA** (7702 path **UNVERIFIED** in Go suite; Solidity spike was inconclusive on remote fork) |

## Customer-paid gas — models

| Model | Custody | Who pays gas on publish | Complexity | Verdict |
|-------|---------|-------------------------|------------|---------|
| **A. Tapehost operator EOA, customer-funded** | Tapehost holds per-customer operator key; customer tops up operator OKB | **Operator EOA** on each `putFile` / `appendChunk` | Low publish path (existing `cast send`) | **Recommended v1** |
| **B. Smart account executes each publish** | Customer SA holds OKB; Tapehost coordinates UserOps | **Smart account** (via bundler) | High (4337 builder, bundler on 1952 **UNVERIFIED**) | Defer |
| **C. Holder EOA publishes** | No delegation | Holder | N/A | Fails product goal |

### Recommended flow (Model A) — **VERIFIED compatible with TapeKit**

1. Customer connects **EOA** → SIWE (unchanged).
2. Customer deploys/funds smart account if needed for **other** product surfaces; for TapeKit **grant**, customer may use **EOA** as NFT holder today given `NotActivated` on contract holders (**VERIFIED**).
3. Customer (EOA holder) sends **one on-chain tx**: `setOperator(container, tapehostOperator, ttl)` — **customer-paid gas**.
4. Customer transfers OKB to **`tapehostOperator` address** (per-operator hot wallet) — **explicit custody**: these funds are spend-only for that customer’s container ops.
5. Tapehost publish worker signs as `tapehostOperator` (ordinary txs) — **gas debited from operator EOA**, not smart account balance.
6. Revoke: customer calls `setOperator(container, address(0), 0)` or waits for TTL.

**Do not assume** funding the smart account pays publish gas when using Model A.

### Custody flags (explicit)

- **Model A**: Tapehost stores operator private keys → **high-trust**; mitigate with per-customer operators, minimal OKB float, HSM/KMS, audit logs of `operator ↔ container ↔ user.id`.
- Customer OKB in Tapehost operator wallet is **not** recoverable as “wallet” UX — accounting must show “deployment gas balance”.
- **NFT transfer without revoke** leaves Tapehost operator able to mutate site (**VERIFIED**) — policy + monitoring required.

## Is ERC-4337 required for initial deployment?

| Use case | 4337 needed? |
|----------|----------------|
| Tapehost publishes via `setOperator` + operator EOA | **NO** (**VERIFIED**) |
| Customer SIWE login | **NO** |
| Customer-owned **contract** SA owns NFT + grants | **BLOCKED** by `NotActivated` (**VERIFIED**) unless EIP-7702 or EOA holder grants |
| Future: SA-only UX with bundled UserOps | **UNVERIFIED** (bundler on public 1952) |

## Remaining blockers

| Blocker | Label |
|---------|--------|
| ERC-7702 holder path on X Layer in production | **UNVERIFIED** |
| Public 1952 TapeKit protocol (not Tapehost harness) | **BLOCKED** for production semantics on bare testnet |
| Operator survives NFT transfer | **VERIFIED** — product + legal must accept revoke/TTL policy |
| Forge Solidity tests mutating SiteRegistry via `vm.prank` on remote fork | **BLOCKED** — use Anvil + Go tests |
| On-chain `OperatorSet` indexing in Tapehost DB | Not implemented (Stage 1+) |

## Human approval requested

1. **Accept Model A** (customer funds Tapehost operator EOA; Tapehost holds operator keys) vs pursue 4337 UserOps for every publish.
2. **Accept security tradeoff**: operator permission **persists across NFT transfer** until TTL/revoke — require short TTL default and revoke UX.
3. **Accept EOA-as-NFT-holder** for grant transaction if smart-account-owned NFT remains blocked by `NotActivated`, until 7702 is verified on X Layer.

## References

- Tests: `apps/tapekit-operator-verify/operator_fork_test.go`
- TapeKit SPEC §B.5: `vendor/TapeKit/SPEC.md`
- Pins: `config/addresses.mainnet-fork.json`, `vendor/TapeKit/kernel/src/config.js`