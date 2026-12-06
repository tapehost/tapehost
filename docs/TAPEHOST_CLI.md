# Tapehost CLI

Command-line client for Tapehost static DeWEB deploys. The CLI talks to **tapehost-api** only—it does not run builds or hold operator keys.

## Install

### Users (production)

**npm** (Node.js **22+**):

```bash
npm install -g @tapehost/cli
tapehost login
```

**curl** (same npm global install under the hood):

```bash
curl -fsSL https://tapehost.com/cli/install.sh | bash
```

Pin a version: `bash -s -- --version 0.1.0` or set `TAPEHOST_CLI_VERSION`.

After login, credentials live in `~/.config/tapehost/credentials.json` (version 2: **one account session** with a device API key). **Organization context** for deploy and related commands comes from your **starred default org** in the dashboard (`member.isDefault`), unless you pass `--org <slug>`.

### Monorepo contributors

```bash
pnpm install
pnpm cli:build   # once, or after CLI changes
pnpm tapehost --help
```

From the **repo root**, use **`pnpm tapehost <command>`**. From **`apps/tapehost-web`** or **`apps/tapehost-api`**, use **`pnpm run tapehost <command>`** (same dev wrapper). All of these target local API/web (`http://localhost:4000` / `http://localhost:5173`) via **`scripts/tapehost-dev.mjs`**.

If you also have **`npm install -g @tapehost/cli`**, plain **`pnpm tapehost`** from an app subdirectory (without `run`) may invoke that global binary and hit **testnet** — use **`pnpm run tapehost`** or **`pnpm -w tapehost`** instead.

The workspace package auto-detects monorepo dev when executed as `packages/tapehost-cli/dist/index.js`. To force testnet with that binary, set **`TAPEHOST_CLI_DEV=0`**. The published npm bundle uses testnet unless you set `TAPEHOST_API_URL` / `TAPEHOST_WEB_URL`.

### Publish CLI (maintainers)

```bash
pnpm cli:build
pnpm cli:publish    # or: cd packages/tapehost-cli && npm publish --access public
```

Bump `version` in `packages/tapehost-cli/package.json` before publishing. After editing `scripts/install-cli.sh`, run **`pnpm cli:sync-installer`** so `https://tapehost.com/cli/install.sh` matches (deploy **tapehost-web**).

Optional build-time defaults when publishing a non-testnet bundle:

```bash
TAPEHOST_CLI_DEFAULT_API_URL=https://api.example.com \
TAPEHOST_CLI_DEFAULT_WEB_URL=https://app.example.com \
pnpm cli:build
```

**403 on publish:** enable npm **2FA (authorization and writes)**, `npm login`, and ensure your user can publish to the `@tapehost` scope. See `packages/tapehost-cli/README.md`.

## Authentication

### Local development (`tapehost login`)

1. CLI requests a device code from `POST /api/cli/device`.
2. Browser opens **tapehost-web** at `/cli/login?code=…`.
3. Sign in (wallet, GitHub, email—same as the dashboard).
4. After sign-in, the browser links the CLI automatically (account device API key).
5. CLI polls until it receives the key and saves the session locally.

### CI (`TAPEHOST_API_KEY`)

Create an API key in **Settings → API** (include your organization). In GitHub Actions:

```yaml
env:
  TAPEHOST_API_URL: https://api.tapehost.com
  TAPEHOST_WEB_URL: https://tapehost.com
  TAPEHOST_API_KEY: ${{ secrets.TAPEHOST_API_KEY }}
  # Optional: target a specific org (Dashboard API keys are org-fixed; CLI device keys use default org when omitted):
  # TAPEHOST_ORG: your-org-slug
run: pnpm tapehost deploy
```

## Configuration

| Location                              | Purpose                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `~/.config/tapehost/credentials.json` | v2: `session` (`apiUrl`, `webUrl`, `apiKey`)                                  |
| `.tapehost/project.json` (repo root)  | `projectId`, optional `orgSlug`, `defaultNetwork` (local only; do not commit) |

Env overrides: `TAPEHOST_API_URL`, `TAPEHOST_WEB_URL`, `TAPEHOST_API_KEY`, optional `TAPEHOST_ORG` (org slug; sends `X-Tapehost-Org-Slug`). Monorepo dev only: `TAPEHOST_CLI_DEV=1` (set automatically by root `pnpm tapehost`).

Published CLI defaults (when env and credentials are absent): API `https://api.tapehost.com`, web `https://tapehost.com`.

### Multiple organizations

- **`tapehost login`** — one session per machine (re-login replaces the key).
- **Default org** — without `--org`, the API uses your **starred** default org (same as the web org switcher).
- **`--org <slug>`** — on `deploy`, `link`, `init`, `deployments`, `inspect`, and `operator` (not on `login`, `logout`, or `whoami`).
- Example: `tapehost deploy --org acme-corp`

**Project vs account commands**

| Kind    | Commands                                           | Org when `--org` / `TAPEHOST_ORG` unset                 |
| ------- | -------------------------------------------------- | ------------------------------------------------------- |
| Project | `deploy`, `link`, `init`, `deployments`, `inspect` | `orgSlug` in `.tapehost/project.json`, else default org |
| Account | `operator`                                         | Default org only (ignores `.tapehost/project.json`)     |

A dev link file in the monorepo (localhost org slug) can make **project** commands fail or target the wrong org when you run the **published** CLI against testnet. Refresh with `tapehost link --org <slug>` from `tapehost orgs list`, or remove `.tapehost/` when switching environments.

**Troubleshooting bare `UNAUTHORIZED` after `tapehost login`**

1. `cat .tapehost/project.json` — stale `orgSlug`?
2. `echo $TAPEHOST_ORG` — unset or wrong value?
3. `tapehost orgs list` — use a listed slug: `tapehost link --org <slug>` or `tapehost operator --org <slug>`.
4. Run account commands from a directory without `.tapehost/`, or upgrade to a current `@tapehost/cli` release.

Legacy credentials (v1 flat file or old per-org profiles) are read automatically; the next `tapehost login` writes the new session format.

### `.tapehostignore`

Optional file in the project root (same rules as `.gitignore` lines). Always excluded: `.git`, `.tapehost`, `node_modules`, `.next`, `dist`, `.vercel`, `.cursor`.

### API (CLI upload)

| Env                          | Purpose                                                                    |
| ---------------------------- | -------------------------------------------------------------------------- |
| `TAPEHOST_CLI_SOURCE_DIR`    | Where staged deploy zips are stored (default: `$TMP/tapehost-cli-sources`) |
| `TAPEHOST_CLI_SOURCE_MAX_MB` | Max upload size (default `200`)                                            |

Requires `zip` on your PATH for `tapehost deploy` packaging.

## Commands

| Command                                | Description                                                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `tapehost deploy`                      | **Primary flow:** auto-create project if needed, zip cwd, upload, build, publish (no Git, no dashboard) |
| `tapehost init`                        | Create serverless project + GitHub link (optional; Git-first setup)                                     |
| `tapehost link`                        | Pick an existing app (CLI or GitHub)                                                                    |
| `tapehost` (no subcommand)             | Show command list and usage (`tapehost --help`)                                                         |
| `tapehost login` / `logout` / `whoami` | Auth (`whoami` is account-only; not the publishing wallet)                                              |
| `tapehost orgs list`                   | Organizations you belong to (starred default, slug, role); `tapehost orgs` is the same                  |
| `tapehost deploy --org <slug>`         | Deploy in that org (membership required; same for `link`, `init`, `deployments`, `inspect`, `operator`) |
| `tapehost deploy --prod`               | Publish on **X Layer mainnet** (chain 196, live OKB). Default deploy stays on testnet (1952).             |
| `tapehost operator`                    | Publishing (operator) wallet address + OKB balances per network (org-scoped)                            |
| `tapehost operator --json`             | Machine-readable wallet + balance snapshots                                                             |
| `tapehost deploy --logs`               | Stream build logs in the terminal                                                                       |
| `tapehost deployments`                 | List recent deployments                                                                                 |
| `tapehost inspect <id>`                | Deployment details + tape URL when done                                                                 |

## Deploy semantics

### CLI directory (default)

1. First `tapehost deploy` in a folder creates a serverless project + app (`sourceType: cli`) and writes `.tapehost/project.json`.
2. CLI zips the directory (respecting `.tapehostignore`), uploads via `PUT /api/cli/deploy/:deploymentId/source`, then queues build → DeWEB publish on **tapehost-build**.
3. **Git is optional:** open the project **Configuration** tab and **Connect Git repository** (same project—Vercel-style), or use `tapehost init` for a separate Git-first project. After Git is linked, `tapehost deploy` uses GitHub until you add a future `--local` flag. Enable **Auto deploy** in the project header for push-to-deploy.

### GitHub-linked apps

- Build from **linked GitHub** on **tapehost-build** (redeploy uses latest branch ref).
- Use `tapehost init` or `tapehost link` to bind a repo first.

- Default: **X Layer testnet** (`operator-testnet-1952`). **`tapehost deploy --prod`** uses **mainnet** (`operator-mainnet-196`, live OKB). CI may set `TAPEHOST_DEPLOY_PROD=1` or `TAPEHOST_DEPLOY_NETWORK=operator-mainnet-196`.
- Optional `.tapehost/project.json` field **`defaultNetwork`** (`operator-testnet-1952` or `operator-mainnet-196`) applies when `--prod` and deploy env vars are unset.
- **`--prod` does not change API host** (`tapehost.com` vs localhost)—only the on-chain network profile sent to the API.
- **Gas preflight:** every `tapehost deploy` prints estimated gas, minimum total, recommended operator balance, current balance, and expected transactions (same data as the dashboard modal). If balance is low, the CLI warns with dashboard-aligned copy and links to `tapehost operator` and `{webUrl}/operator` before you confirm. Mainnet adds an explicit live-OKB warning.
- Fund the **operator wallet** (on-chain OKB for publish txs), not your login wallet—use `tapehost operator` or the dashboard **Operator** page. Mainnet requires OKB on chain **196**; see [`docs/MAINNET_OPERATOR_DEPLOY.md`](MAINNET_OPERATOR_DEPLOY.md) for API env.

**Local dev:** either set `TAPEHOST_DEPLOYMENT_EXECUTE_ON_API=1` on tapehost-api (inline worker reads the staged zip from disk), or point `TAPEHOST_BUILD_WORKER_URL` at a build-service. In that case the worker downloads the staged zip from `GET /internal/deployment-worker/source/:deploymentId` (authorized with `DEPLOYMENT_WORKER_TOKEN`). Studio publishes use the exact same staged-zip path as the CLI.

## Manual smoke checklist

1. `pnpm db:start` then **`pnpm db:migrate`** (includes `0221_cli_source_type`, `0219_cli_device_auth`, deployment logs/queue).
2. `pnpm stack:dev` (API :4000, web :5173).
3. `pnpm cli:build` → `pnpm tapehost login` → `pnpm tapehost whoami`.
4. In a small static/Vite app: `pnpm tapehost deploy` (no `.tapehost` yet) → full tape URL in terminal.
5. `pnpm tapehost deploy --logs` — logs without spinner garbling.
6. Dashboard: project card **Connect Git repository**; detail shows `tapehost deploy` source.

## Database

- CLI device login: **`0219_cli_device_auth`**
- CLI source type enum: **`0221_cli_source_type`**
