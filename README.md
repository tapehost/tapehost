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

**Important:** Public testnet **1952** does not have the TapeOut protocol deployed at mainnet-pinned addresses yet. For local work, use **Anvil** with `--chain-id 1952` while **forking** [X Layer mainnet](https://rpc.xlayer.tech) so factory, opener, SiteRegistry, and DomainBinding have code at the addresses in [`config/addresses.mainnet-fork.json`](config/addresses.mainnet-fork.json).

Stock [TapeKit](https://github.com/TapeOutProtocol/TapeKit) only lists mainnet chain **196** in the browser kernel; Stage 1 is env + verification. Patched publish tooling comes in a later stage.

## Prerequisites

- **Go 1.22+** — [`tapeout`](apps/shared/cmd/tapeout) CLI (libraries + commands under [`apps/shared`](apps/shared/)).
- **Foundry** (`anvil`, `cast`) — install only if you approve ([foundry.paradigm.xyz](https://book.getfoundry.sh/getting-started/installation)); required for Anvil and for `proof-deweb-deploy` / `deweb-publish-local`.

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

## Local fork (recommended — no OKB)

Terminal 1 — starts Anvil; **this downloads state** from `ANVIL_FORK_URL`:

```bash
pnpm chain
# or: ./bin/tapeout start-local
```

Terminal 2 — verify read-only:

```bash
VERIFY_TARGET=local-fork ./bin/tapeout verify-env --rpc http://127.0.0.1:8545
```

Anvil’s default accounts are prefunded on the local node.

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
| [`apps/tapehost-build`](apps/tapehost-build/) | Build + DeWEB publish worker (Go; not on Vercel API) |

Each app owns its Go code (`deweb-viewer/viewer`, `deweb-deployer/deployer`). [`apps/shared/`](apps/shared/) has cross-cutting libs and [`cmd/tapeout`](apps/shared/cmd/tapeout). Overview: [`apps/README.md`](apps/README.md).

**Packages:** [`packages/tapehost-cli`](packages/tapehost-cli/) — npm [`@tapehost/cli`](https://www.npmjs.com/package/@tapehost/cli) (deploy/login client for tapehost-api).

### Tapehost stack (dev)

```bash
pnpm install
pnpm run build:go
cp apps/tapehost-api/.env.example apps/tapehost-api/.env   # then set DATABASE_URL
pnpm db:migrate
pnpm stack:dev   # API :4000 (waits for /health) then web :5173
```

**Deploy network:** production and local dev default to **X Layer testnet** only (`operator-testnet-1952`). `pnpm chain` (default **1952**) is for the testnet harness.

**Advanced — re-enable mainnet fork (eng):** `pnpm chain:mainnet-fork` (Anvil **196** + `--optimism`). Set `TAPEHOST_ENABLE_MAINNET_FORK=1` and `LOCAL_RPC=http://127.0.0.1:8545` in `apps/tapehost-api/.env`, restart the API, then the dashboard deploy picker includes **Mainnet (local fork)** again. See `.env.example` for fork RPC vars.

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
- [`config/addresses.mainnet-fork.json`](config/addresses.mainnet-fork.json) — L2 contract pins (valid on mainnet fork)
- [`apps/testnet-contracts/foundry.toml`](apps/testnet-contracts/foundry.toml) — chain `1952` profile for the testnet harness

## Optional vendor clones

See [`vendor/README.md`](vendor/README.md). TapeKit and tapeout-forge are **not** downloaded until you approve.

## TapeOut CLI (`bin/tapeout`)

Source: [`apps/shared/cmd/tapeout/`](apps/shared/cmd/tapeout/).

| Command | Purpose |
|---------|---------|
| `start-local` | Anvil on 1952 + X Layer mainnet fork |
| `verify-env` | Read-only RPC + protocol presence checks (`go-ethereum`) |
| `cast-check` | Read-only RPC helpers (replaces `cast` for docs) |
| `start-local-viewer` | Static HTTP server for `apps/deweb-viewer/web/` |
| `proof-deweb-deploy` | Stage-1 open + `putFile` proof (uses `cast` + Anvil impersonation) |
| `deweb-publish-local` | Vendor `deweb-publish.sh` with `CHAIN_ID=1952` |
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

```bash
./bin/tapeout start-testnet-viewer
```

Open **http://127.0.0.1:4173/apps/deweb-viewer/web/testnet-viewer/** — loads your published container from `apps/deweb-viewer/config/testnet-viewer.json` (updated after `proof-deweb-testnet`). Chain reads go through a local `/testnet-rpc` proxy so the browser avoids CORS limits on public RPCs.

Dry-run (no gas): `cd apps/testnet-contracts && forge script script/DeployTestnet.s.sol:DeployTestnet --rpc-url https://testrpc.xlayer.tech/terigon`

## X Layer testnet (1952) protocol

**Confirmed (2026-11-22):** public testnet **does not** have TapeOut protocol at mainnet addresses; TapeKit has **no** chain `1952` config. Details: [docs/TESTNET_PROTOCOL_CONFIRMATION.md](docs/TESTNET_PROTOCOL_CONFIRMATION.md).

## Validation status

| Check | Status |
|-------|--------|
| Repo scaffold + CLI | Done |
| Public RPC `eth_chainId` | Verified `0x7a0` (1952) via read-only HTTP |
| `verify-env` / local fork | **PASS** (with CREATE2 deployer WARN on fork) |
| Vendor submodules | TapeKit + tapeout-forge under `vendor/` |

## Local TapeKit viewer

With **Anvil** running (`./bin/tapeout start-local`), open the forked site in a TapeKit-style preview:

```bash
./bin/tapeout start-local-viewer
```

Then in your browser:

**http://127.0.0.1:4173/apps/deweb-viewer/web/local-viewer/**

It auto-opens the proof container `0x1B491EB28732EF354c2F81DC115575aDAC700D7C` (circuit **#6** on OrderGuard). Uses chain **1952** and RPC **http://127.0.0.1:8545** (single-node quorum for local only).

Other inputs in the address bar: the same container address, or `6.2.272.tape` if name binding exists on your fork.

## Proof DeWEB deploy (local fork)

Yes — on **local Anvil** (chain **1952**, forked from X Layer mainnet):

```bash
./bin/tapeout proof-deweb-deploy
```

What it does:

- Circuit **OrderGuard** `#6` (holder impersonated via `anvil_impersonateAccount` — these ERC-721s reject transfer to a plain EOA)
- `open()` on the container opener, then `putFile` for [`apps/deweb-deployer/fixtures/proof-site/index.html`](apps/deweb-deployer/fixtures/proof-site/index.html)
- Confirms `SiteRegistry.fileInfo` **size** and **SHA-256** match the local file

Example verified tx (local fork): `putFile` tx `0x5f4903fba4099842ba2923b8c46ee3f8ab6176815a2573ef9879c75dee601623`, container `0x1B491EB28732EF354c2F81DC115575aDAC700D7C`.

This is **not** yet `deweb-publish.sh --broadcast` with a local keystore (same on-chain calls). Public **1952** without a fork still needs protocol + your own circuit.

`./bin/tapeout deweb-publish-local` wraps the forge publisher with `CHAIN_ID=1952` for dry-run / future keyed broadcast.

## What’s next (not Stage 1)

- Deploy protocol to bare public **1952**
- Parameterize `deweb-publish` for chain **1952**
- Add `xlayer-testnet` to a forked TapeKit `kernel/src/config.js`