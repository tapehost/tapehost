# Tapehost platform (control plane)

Modular Go monolith + React dashboard for static site hosting on DeWEB.

## Dependencies (local)

```bash
docker compose -f apps/tapehost-platform/docker-compose.yml up -d
```

Copy `apps/tapehost-platform/.env.example` values into your environment (at minimum `TAPEHOST_DATABASE_URL` and `TAPEHOST_SESSION_SECRET`).

Build pipeline (Stage 3) also uses:

- `TAPEHOST_DATA_DIR` — uploaded ZIPs, workspaces, artifact bundles (default `./.tapehost-data`)
- `TAPEHOST_BUILD_RUNNER` — path to `build-runner` binary (default `bin/build-runner`; falls back to `go run` in dev)
- `TAPEHOST_BUILD_EXECUTOR` — `docker` (default) or `local` with `TAPEHOST_ALLOW_NODE_BUILD=1` for dev

Build the worker: `go build -o bin/build-runner ./apps/tapehost-build/cmd/build-runner`

## Versions & rollback (Stage 6)

Each successful deployment is immutable. Redeploy/rollback reuses the validated artifact bundle, creates a **new** deployment record and **new** on-chain container, and updates `active_production_deployment_id` only after verified publish (newer `created_at` wins).

## GitHub (Stage 5)

Optional GitHub App integration feeds repository checkouts into the same build → validate → publish pipeline as ZIP uploads.

Configure `TAPEHOST_GITHUB_APP_ID`, `TAPEHOST_GITHUB_APP_SLUG`, `TAPEHOST_GITHUB_APP_PRIVATE_KEY` (or `_PATH`), and `TAPEHOST_GITHUB_WEBHOOK_SECRET`. Point the app webhook to `POST /api/v1/github/webhook` on your API base (e.g. `http://127.0.0.1:8080/api/v1/github/webhook` locally).

**GitHub App Setup URL** (redirect after install): use the **API** origin (`http://127.0.0.1:8080/api/v1/github/installations/callback`), not Vite `:5173`, unless `pnpm dev` stays running through the redirect. `tapehost-api` logs `setupCallbackURL` at startup when GitHub is configured.

**GitHub App permissions (minimum):** Repository metadata (read), Contents (read). **Subscribed events:** `push`, `installation`, `installation_repositories`.

## Publishing (Stage 4)

With `TAPEHOST_PUBLISH_ENABLED=false` (default for local dev), the build pipeline still runs through **validating**; the publish worker then marks the deployment **ready** with `verification_status=local` (artifact on disk only, no testnet viewer link).

With `TAPEHOST_PUBLISH_ENABLED=true`, validated deployments are published via `publish.PublishSite` (public testnet 1952 only). Set `TAPEHOST_REPO_ROOT` and either `TAPEHOST_TESTNET_PRIVATE_KEY` or the repo `testnet-wallet.txt`.

- Public manifest for the testnet viewer: `GET /api/v1/public/sites/{container}/manifest`
- Open redirect: `GET /open/{container}` → `TAPEHOST_TESTNET_VIEWER_URL#{container}`
- `PatchViewerDefaults` is never enabled from Tapehost.

## API

From repo root:

```bash
export TAPEHOST_DATABASE_URL='postgres://tapehost:tapehost@127.0.0.1:54329/tapehost?sslmode=disable'
export TAPEHOST_SESSION_SECRET='dev-only-secret-at-least-32-characters-long'
go run ./apps/tapehost-platform/cmd/tapehost-api
```

Migrations run automatically on startup from `apps/tapehost-platform/migrations`.

## Dashboard

```bash
cd apps/tapehost-platform/web
pnpm install
pnpm dev
```

Vite proxies `/api` to `http://127.0.0.1:8080`.

## Tests

Unit tests (no database):

```bash
GOFLAGS=-mod=mod go test ./apps/tapehost-platform/internal/... ./apps/tapehost-platform/api/...
```

Integration tests (PostgreSQL):

```bash
export TAPEHOST_TEST_DATABASE_URL='postgres://tapehost:tapehost@127.0.0.1:54329/tapehost_test?sslmode=disable'
GOFLAGS=-mod=mod go test ./apps/tapehost-platform/internal/store/... -run Integration
```

## Production build

```bash
go build -o bin/tapehost-api ./apps/tapehost-platform/cmd/tapehost-api
cd apps/tapehost-platform/web && pnpm build
```

Serve API behind TLS; set `TAPEHOST_COOKIE_SECURE=true` and a strong `TAPEHOST_SESSION_SECRET`.
