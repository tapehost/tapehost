# X Layer Testnet (1952) — TapeOut protocol confirmation

**Confirmed:** 2026-11-22  
**RPC:** `https://testrpc.xlayer.tech/terigon`  
**Chain ID:** `1952`

## Verdict

**TapeOut has not deployed the DeWEB / circuit protocol on public X Layer Testnet at the addresses TapeKit uses on mainnet (and there is no alternate testnet address set in public TapeKit sources).**

Official ecosystem guidance treats **X Layer mainnet (196)** as the production TapeOut network. **1952 is OKX’s EVM testnet, not a documented TapeOut testnet mirror.**

## On-chain check (read-only)

Code size at mainnet-pinned addresses on chain **1952**:

| Contract        | Address                                      | Bytes |
|-----------------|----------------------------------------------|-------|
| Factory         | `0x1f09daefa827f02cbb40967cc91b259763760761` | **0** |
| Container opener| `0x536add8f30f03b69f6fbF29d425A816A0dC50106` | **0** |
| SiteRegistry    | `0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6` | **0** |
| DomainBinding   | `0x68809fd2fb343aa57d0aeb7f33defe477c9666f9` | **0** |
| CREATE2 deployer| `0x4e59b44847b379c58990000000000000000000000` | **0** |
| Multicall3      | `0xcA11bde05977b3631167028862bE2a173976CA11` | 3808 (standard predeploy only) |

Re-run: `VERIFY_TARGET=public ALLOW_EMPTY_PROTOCOL=1 ./bin/tapeout verify-env`

## Public sources

| Source | Says about 1952 |
|--------|------------------|
| [TapeOutProtocol/TapeKit](https://github.com/TapeOutProtocol/TapeKit) `kernel/src/config.js` | Networks **56, 196, 8453** only — **no 1952** |
| [TapeKit issues](https://github.com/TapeOutProtocol/TapeKit/issues) | X Layer discussion is **mainnet SiteRegistry** (196), not testnet deploy |
| [tapeout-forge](https://github.com/davieslennox0/tapeout-forge) | Scripts and DeWEB examples are **chain 196** |
| OKX [X Layer network docs](https://web3.okx.com/onchainos/dev-docs/xlayer/developer/build-on-xlayer/network-information) | Defines testnet **1952** RPC/explorer — **no TapeOut contracts** |
| Hackathon / IGNIX-style guidance (public posts) | **Mainnet 196 required**; **1952 does not substitute for 196** |

## Planned official testnet?

**No public commitment found** that TapeOut Labs or OKX will mirror factory / opener / SiteRegistry / DomainBinding to **1952** on a published schedule or address list.

## What this means for this repo

| Goal | Status |
|------|--------|
| Practice DeWEB without real OKB | **Tapehost L2 parity stack** on 1952 (`deploy-testnet`) — **same wei fees as mainnet** on faucet OKB |
| Publish on **public 1952** today | **Tapehost-deployed parity stack** (`tapekit-l2-parity-1952`); not official TapeOut pins |
| Official TapeOut mirror on 1952 | **Still not documented** by TapeOut; parity stack is simulation until then |

## Next step when protocol appears

1. Record addresses in `config/addresses.testnet.json` (do not reuse `addresses.mainnet-fork.json`).
2. `VERIFY_TARGET=public ./bin/tapeout verify-env` — protocol checks must pass.
3. Extend publish tooling for `CHAIN_ID=1952` + TapeKit kernel network entry if browser viewing is required.
4. Contact TapeOut / OKX if you need an **official** testnet mirror rather than self-deploying protocol bytecode.