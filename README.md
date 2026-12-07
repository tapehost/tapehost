# Tapehost

Build and deploy to the decentralised web, without the complexity.

We make deploying websites to the decentralised web simple.
Today, deploying to DeWeb can be complicated, especially for developers unfamiliar with the process.
We’re solving this by bringing building and deployment into one platform. Developers can connect their GitHub repositories for automatic deployments, deploy directly through our CLI, or build and deploy websites from their dashboard using AI Studio.
Our free plan supports deployments from public repositories and includes a limited allocation of AI credits to get started. Pro users get access to private repository and organisation deployments, alongside an increased allocation of AI credits.
By removing the complexity of DeWeb deployment, we’re making it easier for developers, startups, teams and organisations to bring their projects to the decentralised web.
Our goal is simple: make building and deploying to DeWeb as easy as pushing code. We’re building the infrastructure and developer tools to make that vision possible.

## About Tapehost

Tapehost is a platform for building and deploying websites to the decentralised web. It currently supports deployment to X Layer.
Users can choose the workflow that suits them, whether that’s connecting a GitHub repository, working from the terminal or building directly through AI Studio.
Our focus is to make publishing a website on decentralised infrastructure easier, without requiring users to figure out several different tools and processes.

## The Problem

Building a website is only part of the process. Getting it online can be another challenge, particularly when working with decentralised infrastructure.
Developers may have to learn unfamiliar tools, configure deployment environments and work through processes that are different from traditional website hosting.
For people who simply want to publish their work, this creates an unnecessary barrier.

## Our Solution

Tapehost brings three ways to build and deploy websites into one platform:

- **GitHub Integration:** Connect a repository and automatically deploy updates when changes are pushed.
- **Tapehost CLI:** Deploy websites directly from the terminal using our command-line tool. Installation and usage instructions are available on our docs.
- **AI Studio:** Build websites using AI from the Tapehost dashboard and deploy them without leaving the platform.

Whether someone prefers writing code, using the terminal or building with AI, Tapehost gives them a way to publish their work.

## Who Are Our Target Users?

Tapehost is built for people and organisations that want to publish websites on the decentralised web, with greater control over their publishing presence and fewer dependencies on traditional hosting platforms.

Our target users include:

- **Independent journalists and media organisations:** Those whose investigations and reporting may challenge powerful interests. They need an alternative publishing route that does not leave their websites entirely dependent on one hosting provider.
- **Human rights organisations:** Organisations documenting abuses, publishing investigations and sharing information that may be suppressed or removed. DeWeb offers them an alternative way to publish and maintain access to their online information.
- **Independent film and series publishers:** Publishers who want to own their publishing presence rather than depend entirely on platforms that control how their work is presented or accessed. They can publish their film catalogues and project websites on DeWeb, while delivering video content separately.

## How We Plan to Reach Our Users

- **Research potential users:** Find independent newsrooms, human rights organisations and film publishers that already operate websites and regularly publish reports, campaigns or film catalogues.
- **Contact the people responsible for publishing:** Reach out to newsroom editors, digital communications managers and independent film producers through their publicly listed contacts.
- **Demonstrate a relevant use case:** Show journalists how to publish an investigation, human rights organisations how to publish a public report, and filmmakers how to publish a film catalogue on DeWeb using Tapehost.
- **Bring in our first users:** Offer interested organisations help with deploying one suitable website or project, without requiring them to abandon their existing hosting.
- **Grow through proven use cases:** Use completed deployments and user feedback to approach similar organisations and demonstrate what Tapehost can do.

## Revenue Model

Tapehost operates on a subscription model with Free and Pro plans.

### Free Plan

- Deploy websites from public GitHub repositories.
- Access AI Studio with a limited allocation of AI credits.
- Get started without an upfront subscription.

### Pro Plan

- Deploy from private GitHub repositories.
- Access organisation deployments.
- Get an increased allocation of AI Studio credits.
- Choose between monthly and annual subscriptions.

The Free plan gives users a way to try Tapehost before paying. Pro is for individuals and teams who need additional deployment options and more AI credits.

## Why Users Would Pay for Tapehost

Tapehost saves users the time and effort involved in figuring out how to publish their projects on decentralised infrastructure.

Instead of working through different deployment processes, they can use:

- GitHub integration to deploy projects directly from their repositories.
- CLI to publish projects from their development environment.
- AI Studio to build and deploy websites.

Users who work with private repositories, manage organisation projects or need more AI credits have a reason to move to the Pro plan.

## Why Users Will Keep Using Tapehost

Deploying a website is rarely a one-time task. Projects change, new features are added and updates need to be published.

- With GitHub integration, users can continue deploying changes as they work.
- The CLI gives developers a way to publish projects directly.
- AI Studio allows users to build and deploy new websites.
- As their projects or teams grow, they may need additional features available on the Pro plan.

This makes Tapehost useful beyond a user's first deployment.

## Network Support

Tapehost currently supports deployment to X Layer.
Our initial focus is to provide a straightforward and reliable way for users to build and publish websites on this network.

## Our Goal

We want to make building and deploying to the decentralised web as easy as pushing code.
By bringing website building and deployment together, we hope to make it easier for more people to publish their projects on decentralised infrastructure.
Tapehost is making that process easier, one deployment at a time.

---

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
| [`apps/tapehost-browser`](apps/tapehost-browser/) | Static Tape browser (`browser.tapehost.com`) |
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