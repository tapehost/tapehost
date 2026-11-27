# ADR 004: Smart-account holder compatibility (Stage 5 spike)

| Status | **Proposed** — investigation only; no production or publishing changes |
|--------|-------------------------------------------------------------------------|
| Date | 2026-11-26 |
| Depends on | [ADR 002](./002-tapekit-operator-and-gas.md) (Stage 0 operator verification) |

## Executive summary

**GO/NO-GO (product): NO-GO** — do **not** ship “customer smart account owns circuit NFT + Tapehost operator delegation” as the production path until the gaps below are closed.

**GO/NO-GO (engineering spike): CONDITIONAL** — a **minimal contract holder** on a **local Anvil fork of X Layer mainnet (chain 196)** can call pinned production `SiteRegistry` `setOperator` and `putFile` when impersonated with gas. That **conflicts with Stage 0’s documented `NotActivated()` result** for the same stub pattern and must be reconciled before trusting ADR 002’s contract-holder row.

---

## Environment map (do not conflate)

| Environment | Chain ID (numeric) | TapeKit contracts | Use |
|-------------|-------------------|-------------------|-----|
| **X Layer mainnet (live)** | **196** (`0xc4`) | Pinned proxies (e.g. SiteRegistry `0xd6EF…ADB6`) | Fork source only in this spike; **no mainnet txs** |
| **Public X Layer testnet** | **1952** (`0x7a0`) | Tapehost **harness** / deploy-testnet stack — **not** the same as mainnet-pinned prod | **Not** used to prove production TapeKit semantics |
| **Local Anvil fork** | **196** (Anvil `--chain-id 196` on `https://rpc.xlayer.tech`) | **Production** bytecode at pinned addresses | **Stage 0 + Stage 5** authorization tests |

---

## Approach comparison

### 1. EIP-7702 (EOA delegation)

| Item | Evidence |
|------|----------|
| X Layer ecosystem | OKX markets EIP-7702 support; third-party SDKs reference chain **196** and a UnifiedDelegate at `0x33C577…0Cc` — **not** verified against TapeKit in this spike |
| RPC / tx type | Local Anvil **1.5.1** exposes `cast send --auth`; automated test `TestEIP7702DelegatedEOASetOperatorOnFork` **skipped** (forge/cast private-key decode issues in CI shell; not a chain proof) |
| TapeKit `setOperator` with delegated EOA as NFT holder | **UNVERIFIED** |
| NFT `ownerOf` with delegation | Still the **EOA address** (7702 does not change `ownerOf`) |
| Tapehost signing | Unrelated to holder grant; operator EOA gas model unchanged (ADR 003) |

**Verdict:** **UNVERIFIED** for Tapehost product. Do not assume Ethereum L1 7702 rollout implies identical X Layer RPC + wallet behavior.

### 2. Smart-account execution (contract holder)

| Item | Evidence |
|------|----------|
| Stage 0 (ADR 002) | `SmartAccountStub` as NFT holder → `execute` → `setOperator` reverts **`NotActivated()`** (`0x037c597f`) — **VERIFIED** in Go suite when deploy succeeds |
| Stage 5 manual spike (same stub, prod impl on fork) | **SUCCESS** — see traces below |
| OKX `SmartWalletEntry` (`0xcEF0…4743`) on fork | **Bytecode present** on fork; **no** grant-flow test executed against it in Stage 5 |
| ERC-4337 / Particle / Safe | **Not tested**; no assumption they bypass TapeKit editor checks |

**Verdict:** Generic **minimal stub** path is **inconclusive vs Stage 0**; **production smart wallet** path **UNVERIFIED**.

### 3. Protocol-native alternative (TapeKit SPEC §B.5)

| Mechanism | Finding |
|-----------|---------|
| Documented holder/operator writes | `setOperator`, `putFile`, `appendChunk`, `setFallback`, `removeFile` only |
| Alternate “activate editor for contracts” API | **None documented** |
| Activation (`unpaid` / `ok` in SPEC §3.4) | Name/container **payment** semantics — separate from wallet type; error name `NotActivated()` likely tied to activation/editor gating in implementation (**exact condition not decompiled in Stage 5**) |

**Verdict:** No documented bypass; any workaround must be on-chain proof, not new methods.

### 4. Ownership and transfer (Stage 0, reconfirmed)

| Behavior | Status |
|----------|--------|
| `TestNftTransferDoesNotAutoRevokeOperator_VERIFIED` | **PASS** on fork (2026-11-26) — operator can still `putFile` after NFT transfer to new holder until revoke/TTL |
| Operator cleared on transfer | **FALSE** |
| Smart account managing NFT after deploy | **UNVERIFIED** for OKX wallet; stub can hold NFT and write if editor checks pass |

---

## Stage 5 fork traces (minimal contract holder)

Pinned proxy: `0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6`  
Implementation: `0xa85c4143d1D4A77f54b8e4ecC9E6D1418Afea45f` (ERC-1967 slot check passes)

Example successful txs (local fork, **not mainnet broadcast**):

| Action | `from` (holder) | Tx hash | Result |
|--------|-----------------|--------|--------|
| `setOperator(container, 0x…aa, 60)` via `execute` | `SmartAccountStub` `0x9E545E…3042` | `0x19b22e58…7514` | `OperatorSet` emitted; `setBy` = stub |
| Direct `setOperator` from stub | same | `0x3e82afe1…57c8` | Success |
| Holder `putFile` | same | `0xc79bca6c…d224` | `FileSet` emitted |

**Revert reference (when it applies):** `NotActivated()` selector **`0x037c597f`** (cast: `cast sig "NotActivated()"`).

**Discrepancy:** Stage 0 Go test `TestContractHolderSetOperatorRevertsNotActivated` still **expects** revert; Stage 5 manual runs on the **same stub pattern** succeeded. Hypotheses (all **UNVERIFIED** without bytecode audit):

1. Fork block / fixture token `6` activation state differs from original Stage 0 run.  
2. Stage 0 deploy path failed/skipped, masking true behavior.  
3. `NotActivated` gates a different call path than exercised in Stage 5.

---

## Reproducible commands

### Prerequisites

```bash
anvil --chain-id 196 --fork-url https://rpc.xlayer.tech --port 18545
export TAPEKIT_OPERATOR_VERIFY_RPC=http://127.0.0.1:18545
```

### Stage 0 Go suite (primary)

```bash
go test -mod=readonly ./apps/tapekit-operator-verify/... -count=1 -v -timeout 5m
```

Note: `forge create` in tests may skip if wallet RPC misconfigured; deploy stub via Anvil impersonation (see Stage 5 README addition below) when needed.

### Stage 5 spike tests

```bash
go test -mod=readonly ./apps/tapekit-operator-verify/... -run 'EIP7702|ContractHolder' -v
```

### Manual stub deploy (when `forge create` wallet fails)

```bash
cd apps/tapekit-operator-verify && forge build -q
INIT=$(cast abi-encode "constructor(address)" 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266)
BYTE=$(forge inspect SmartAccountStub bytecode)
cast rpc anvil_setBalance 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 0x3635C9ADC5DEA00000 --rpc-url $TAPEKIT_OPERATOR_VERIFY_RPC
cast rpc anvil_impersonateAccount 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 --rpc-url $TAPEKIT_OPERATOR_VERIFY_RPC
cast send --rpc-url $TAPEKIT_OPERATOR_VERIFY_RPC --unlocked --from 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 \
  --create "${BYTE}${INIT#0x}"
```

### Public RPC chain IDs (read-only)

```bash
curl -s -X POST https://rpc.xlayer.tech -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}'
# → 0xc4 (196)

curl -s -X POST https://testrpc.xlayer.tech/terigon -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}'
# → 0x7a0 (1952)
```

---

## Security and UX implications

| Topic | Implication |
|-------|-------------|
| NFT holder = contract | If editor checks allow it, customer SA can own NFT and grant operator — **keys stay in Tapehost** for operator; **customer SA** pays grant tx gas (if SA signs) |
| Operator persists after NFT transfer | **VERIFIED** — short TTL + revoke UX mandatory (ADR 002) |
| Smart-account-only login | SIWE is EOA today; SA ownership implies **separate** on-chain identity for holder |
| 7702 | Could present as EOA to `ownerOf` while using delegation for calls — **must** be proven on X Layer before product commits |
| Public testnet | Publishing today targets **1952 harness**; smart-account holder on **196 fork** does not prove **1952** prod TapeKit |

---

## Recommendation

1. **Reconcile Stage 0 vs Stage 5** contract-holder results (same stub, pinned impl) — bytecode trace when `NotActivated()` is thrown.  
2. **Spike OKX `SmartWalletEntry`** as NFT holder on fork (deploy + initialized wallet), not `SmartAccountStub` alone.  
3. **Prove or disprove EIP-7702** on X Layer with a signed authorization tx against SiteRegistry (dedicated test; fix cast/forge key plumbing).  
4. **Do not** enable mainnet publishing or change Tapehost ownership UX until above complete.  
5. **Do not** default to EOA-owned NFT without explicit product approval (per Stage 5 stop rule).

---

## X Layer compatibility evidence (summary)

| Claim | Status |
|-------|--------|
| Mainnet chain id 196 | **VERIFIED** (public RPC) |
| Testnet chain id 1952 | **VERIFIED** (public RPC) |
| Pinned SiteRegistry impl on fork | **VERIFIED** (`TestSiteRegistryImplementationPin`) |
| EOA holder `setOperator` + operator writes | **VERIFIED** (Stage 0) |
| EIP-7702 tx on local fork | **UNVERIFIED** (automated) |
| OKX smart wallet as holder | **UNVERIFIED** |
| Contract stub holder `NotActivated` | **CONFLICTING** Stage 0 vs Stage 5 manual |

---

## Required human approvals (unchanged from product posture)

1. Accept **NO-GO** on smart-account NFT ownership until OKX wallet + (if needed) 7702 path proven.  
2. If stub-only compatibility holds, decide whether **minimal contract** holder is acceptable vs **OKX Smart Wallet** only.  
3. Resolve **Stage 0 / Stage 5** `NotActivated` discrepancy before updating ADR 002.  
4. Confirm **1952 public testnet** TapeKit plan vs **196 fork** proofs for smart-account workstreams.

## References

- `apps/tapekit-operator-verify/operator_fork_test.go`, `operator_fork_7702_test.go`
- `apps/tapekit-operator-verify/src/SmartAccountStub.sol`, `src/Exec7702.sol`
- [ADR 002](./002-tapekit-operator-and-gas.md)
- `vendor/TapeKit/SPEC.md` §B.5