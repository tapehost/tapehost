# Tapehost CLI

Command-line client for Tapehost static DeWEB deploys. The CLI talks to **tapehost-api** only—it does not run builds or hold operator keys.

## Install (monorepo)

```bash
pnpm install
pnpm cli:build   # once, or after CLI changes
pnpm tapehost --help
```

From the repo root, use **`pnpm tapehost <command>`** (e.g. `pnpm tapehost login`, `pnpm tapehost deploy`).

Published npm package (`@tapehost/cli`) is optional later.

## Authentication

### Local development (`tapehost login`)

1. CLI requests a device code from `POST /api/cli/device`.
2. Browser opens **tapehost-web** at `/cli/login?code=…`.
3. Sign in (wallet, GitHub, email—same as the dashboard).
4. After sign-in, the browser links the CLI automatically (org-scoped API key).
5. CLI polls until it receives the key and saves `~/.config/tapehost/credentials.json`.

### CI (`TAPEHOST_API_KEY`)

Create an API key in **Settings → API** (include your organization). In GitHub Actions:

```yaml
env:
  TAPEHOST_API_URL: https://tapehost-api.vercel.app
  TAPEHOST_API_KEY: ${{ secrets.TAPEHOST_API_KEY }}
run: pnpm tapehost deploy
```

## Configuration

| Location | Purpose |
|----------|---------|
| `~/.config/tapehost/credentials.json` | `apiUrl`, `webUrl`, `apiKey` |
| `.tapehost/project.json` (repo root) | `applicationId`, `projectId`, `environmentId` |

Env overrides: `TAPEHOST_API_URL`, `TAPEHOST_WEB_URL`, `TAPEHOST_API_KEY`.

## Commands

| Command | Description |
|---------|-------------|
| `tapehost init` | Create serverless project + GitHub app link; writes `.tapehost/project.json` |
| `tapehost link` | Pick an app from your org (or pass application ID) |
| `tapehost` (no subcommand) | Same as `tapehost deploy` |
| `tapehost login` / `logout` / `whoami` | Auth |
| `tapehost deploy` | Deploy testnet (default); spinner + dashboard link |
| `tapehost deploy --prod` | Mainnet fork profile; confirms OKB fees |
| `tapehost deploy --logs` | Stream build logs in the terminal |
| `tapehost deployments` | List recent deployments |
| `tapehost inspect <id>` | Deployment details + tape URL when done |

## Deploy semantics

- Serverless static apps build from **linked GitHub** on **tapehost-build** (push latest branch before `deploy`, or redeploy current ref).
- Default network: `operator-testnet-1952`. `--prod` uses `operator-mainnet-fork` when enabled on the API.
- Gas preflight matches the dashboard (`deploymentGas.preflight` + ack on deploy).

## Manual smoke checklist

1. `pnpm db:start` then **`pnpm db:migrate`** after pulling API changes (needs `deployment_queue.dispatchedAt`, `deployment_log`, `cli_device_auth`).
2. `pnpm stack:dev` (API :4000, web :5173). Node `^24.22` is expected; Node 25 only prints engine warnings.
3. `pnpm cli:build` → `pnpm tapehost login` → `pnpm tapehost whoami`.
4. `pnpm tapehost init` or `pnpm tapehost link` → `pnpm tapehost deploy` → open dashboard link → verify deployment completes.
5. `pnpm tapehost deploy --logs` shows log lines; without flag, terminal stays quiet.

## Database

CLI device login requires migration **`0219_cli_device_auth`**.