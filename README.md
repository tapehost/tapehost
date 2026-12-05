# TapeOut — X Layer Testnet (Stage 1)

Practice TapeOut / DeWEB workflows against **chain ID 1952** without spending mainnet OKB.

| Setting | Value |
|---------|--------|
| Network | X Layer Testnet |
| Chain ID | **1952** |
| RPC | `https://testrpc.xlayer.tech/terigon` |
| Native token | Testnet OKB |
| Explorer | [X Layer Testnet Explorer](https://www.okx.com/web3/explorer/xlayer-test) |
| Faucet | [OKX X Layer faucet](https://web3.okx.com/xlayer/faucet) |

**Networks:** **Public testnet 1952** uses the practice harness in [`apps/testnet-contracts/config/addresses.testnet.json`](apps/testnet-contracts/config/addresses.testnet.json). **Live mainnet 196** uses TapeKit pins in [`config/addresses.mainnet-fork.json`](config/addresses.mainnet-fork.json). The Tapehost dashboard can deploy to both via operator-signed publishing (`operator-testnet-1952`, `operator-mainnet-196`).

## Prerequisites

- **Go 1.22+** — [`tapeout`](apps/shared/cmd/tapeout) CLI (libraries + commands under [`apps/shared`](apps/shared/)).
- **Foundry** (`cast`, optional) — install if you approve ([foundry.paradigm.xyz](https://book.getfoundry.sh/getting-started/installation)); useful for RPC preflight and `deploy-testnet` / `proof-deweb-testnet`.

Build once (`GOFLAGS=-mod=mod` avoids conflicting with the git submodule directory `vendor/`):

```bash
GOFLAGS=-mod=mod go build -o bin/tapeout ./apps/shared/cmd/tapeout
./bin/tapeout help
```

Or without building: `GOFLAGS=-mod=mod go run ./apps/shared/cmd/tapeout <command>`

Copy env template (no secrets):

```bash
cp .env.example .env
```

## RPC verification

```bash
VERIFY_TARGET=public ALLOW_EMPTY_PROTOCOL=1 ./bin/tapeout verify-env
VERIFY_TARGET=mainnet ./bin/tapeout verify-env
```

`pnpm chain` now runs `verify-env` against public RPC (Anvil local fork was removed).

## Public testnet 1952

```bash
VERIFY_TARGET=public ./bin/tapeout verify-env
```

Expect chain ID and RPC checks to pass; protocol contract checks fail until a deploy stage completes. To treat missing protocol as warnings only:

```bash
ALLOW_EMPTY_PROTOCOL=1 VERIFY_TARGET=public ./bin/tapeout verify-env
```

## MetaMask custom network

| Field | Value |
|-------|--------|
| Network name | X Layer Testnet |
| RPC URL | `https://testrpc.xlayer.tech/terigon` |
| Chain ID | `1952` |
| Currency | `OKB` |
| Explorer | `https://www.okx.com/web3/explorer/xlayer-test` |

## Monorepo (`apps/`)

| App | Purpose |
|-----|---------|
| [`apps/deweb-viewer`](apps/deweb-viewer/) | Browser clients (`web/local-viewer`, `web/testnet-viewer`) |
| [`apps/testnet-contracts`](apps/testnet-contracts/) | Foundry harness + deploy script for public **1952** |
| [`apps/deweb-deployer`](apps/deweb-deployer/) | `putFile` proofs, vendor publish wrapper, `fixtures/proof-site` |
| [`apps/shared`](apps/shared/) | Shared Go libs + `cmd/tapeout` (Anvil, verify, orchestration) |
| [`apps/tapehost-api`](apps/tapehost-api/) | Org-first serverless control plane (Express + tRPC, project → DeWEB deploy) |
| [`apps/tapehost-web`](apps/tapehost-web/) | Vite dashboard (projects & orgs; talks to tapehost-api) |
| [`apps/tapehost-browser`](apps/tapehost-browser/) | Static Tape browser (`browser.testnet.tapehost.com`) |
| [`apps/tapehost-build`](apps/tapehost-build/) | Build + DeWEB publish worker (Go; not on Vercel API) |

Each app owns its Go code (`deweb-viewer/viewer`, `deweb-deployer/deployer`). [`apps/shared/`](apps/shared/) has cross-cutting libs and [`cmd/tapeout`](apps/shared/cmd/tapeout). Overview: [`apps/README.md`](apps/README.md).

**Packages:** [`packages/tapehost-cli`](packages/tapehost-cli/) — npm [`@tapehost/cli`](https://www.npmjs.com/package/@tapehost/cli) (deploy/login client for tapehost-api).

### Tapehost stack (dev)

```bash
pnpm install
pnpm run build:go
cp apps/tapehost-api/.env.example apps/tapehost-api/.env   # then set DATABASE_URL
pnpm db:migrate
pnpm stack:dev   # API :4000, web :5173, browser :5180 (set TAPEHOST_TAPE_LINK_BASE=http://localhost:5180)
```

**Deploy networks:** **X Layer testnet** (`operator-testnet-1952`) and **live mainnet** (`operator-mainnet-196`). Set `X_LAYER_MAINNET_RPC` and fund the operator wallet on both chains. Ops checklist: [`docs/MAINNET_OPERATOR_DEPLOY.md`](docs/MAINNET_OPERATOR_DEPLOY.md).

### Tapehost CLI (`tapehost`)

Command-line deploys and auth against **tapehost-api** (no local builds; workers run in **tapehost-build**). Commands, prod URLs, and CI auth: [`docs/TAPEHOST_CLI.md`](docs/TAPEHOST_CLI.md).

**Users (npm):**

```bash
npm install -g @tapehost/cli
tapehost login
# or: curl -fsSL https://tapehost.com/cli/install.sh | bash
```

**Monorepo:**

```bash
pnpm cli:build
pnpm tapehost --help
pnpm tapehost login    # with pnpm stack:dev (API :4000)
```

Maintainers: `pnpm cli:publish`, `pnpm cli:sync-installer` (copies [`scripts/install-cli.sh`](scripts/install-cli.sh) to the web app for `https://tapehost.com/cli/install.sh`).

The Go **`tapeout`** binary below is separate (chain proofs and local DeWEB); it is not the Tapehost dashboard CLI.

## Configuration

- [`config/network.json`](config/network.json) — chain metadata, RPCs, faucet, TapeKit area code `2`
- [`config/addresses.mainnet-fork.json`](config/addresses.mainnet-fork.json) — TapeKit L2 pins on live mainnet **196**
- [`apps/testnet-contracts/foundry.toml`](apps/testnet-contracts/foundry.toml) — chain `1952` profile for the testnet harness

## Optional vendor clones

See [`vendor/README.md`](vendor/README.md). TapeKit and tapeout-forge are **not** downloaded until you approve.

## TapeOut CLI (`bin/tapeout`)

Source: [`apps/shared/cmd/tapeout/`](apps/shared/cmd/tapeout/).

| Command | Purpose |
|---------|---------|
| `verify-env` | Read-only RPC + protocol checks (`VERIFY_TARGET=public` or `mainnet`) |
| `cast-check` | Read-only RPC helpers (replaces `cast` for docs) |
| `deploy-testnet` | Broadcast minimal DeWEB harness to **public** 1952 |
| `proof-deweb-testnet` | Mint circuit, `open`, `putFile` on public 1952 |
| `start-testnet-viewer` | Browser preview for testnet harness (RPC proxy) |

## Public testnet DeWEB (minimal harness)

Official TapeOut bytecode is **not** on public 1952. This repo can deploy a **practice stack** (`apps/testnet-contracts/contracts/TapeoutTestnet*.sol`) and publish `apps/deweb-deployer/fixtures/proof-site` the same way as the local proof.

1. Fund a test wallet with [testnet OKB](https://web3.okx.com/xlayer/faucet) (0.2 OKB/day is enough for deploy + one site).
2. Copy `.env.example` to `.env` and set `TESTNET_PRIVATE_KEY=0x…` (gitignored; the CLI loads `.env` automatically).
3. Deploy and proof:

```bash
WAIT_FOR_FUNDS_SEC=600 go run -mod=mod ./apps/shared/cmd/tapeout deploy-testnet
go run -mod=mod ./apps/shared/cmd/tapeout proof-deweb-testnet
```

`apps/testnet-contracts/config/addresses.testnet.json` is written from the broadcast. This is **not** compatible with stock TapeKit pins — use cast/`proof-deweb-testnet` or the testnet viewer below.

### Browser preview (public testnet)

**Tapehost stack:** with `pnpm stack:dev`, open **http://127.0.0.1:5180/testnet** (`tapehost-browser`).

**Go-only (repo-root static):**

```bash
./bin/tapeout start-testnet-viewer
```

Serves the monorepo at **http://127.0.0.1:4173** with `/testnet-rpc` proxy. Pretty `.tape` URLs match production when using `tapehost-browser` dev instead.

Dry-run (no gas): `cd apps/testnet-contracts && forge script script/DeployTestnet.s.sol:DeployTestnet --rpc-url https://testrpc.xlayer.tech/terigon`

## X Layer testnet (1952) protocol

**Confirmed (2026-11-22):** public testnet **does not** have TapeOut protocol at mainnet addresses; TapeKit has **no** chain `1952` config. Details: [docs/TESTNET_PROTOCOL_CONFIRMATION.md](docs/TESTNET_PROTOCOL_CONFIRMATION.md).

## Validation status

| Check | Status |
|-------|--------|
| Repo scaffold + CLI | Done |
| Public RPC `eth_chainId` | Verified `0x7a0` (1952) via read-only HTTP |
| `verify-env` public + mainnet RPC | **PASS** when RPC reachable |
| Vendor submodules | TapeKit + tapeout-forge under `vendor/` |

## What’s next (not Stage 1)

- Deploy protocol to bare public **1952**
- Parameterize `deweb-publish` for chain **1952**
- Add `xlayer-testnet` to a forked TapeKit `kernel/src/config.js`