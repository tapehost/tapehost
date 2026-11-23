# Savvie platform (control plane)

Modular Go monolith + React dashboard for static site hosting on DeWEB.

## Dependencies (local)

```bash
docker compose -f apps/savvie-platform/docker-compose.yml up -d
```

Copy `apps/savvie-platform/.env.example` values into your environment (at minimum `SAVVIE_DATABASE_URL` and `SAVVIE_SESSION_SECRET`).

Build pipeline (Stage 3) also uses:

- `SAVVIE_DATA_DIR` — uploaded ZIPs, workspaces, artifact bundles (default `./.savvie-data`)
- `SAVVIE_BUILD_RUNNER` — path to `build-runner` binary (default `bin/build-runner`; falls back to `go run` in dev)
- `SAVVIE_BUILD_EXECUTOR` — `docker` (default) or `local` with `SAVVIE_ALLOW_NODE_BUILD=1` for dev

Build the worker: `go build -o bin/build-runner ./apps/savvie-build/cmd/build-runner`

## Versions & rollback (Stage 6)

Each successful deployment is immutable. Redeploy/rollback reuses the validated artifact bundle, creates a **new** deployment record and **new** on-chain container, and updates `active_production_deployment_id` only after verified publish (newer `created_at` wins).

## GitHub (Stage 5)

Optional GitHub App integration feeds repository checkouts into the same build → validate → publish pipeline as ZIP uploads.

Configure `SAVVIE_GITHUB_APP_ID`, `SAVVIE_GITHUB_APP_SLUG`, `SAVVIE_GITHUB_APP_PRIVATE_KEY` (or `_PATH`), and `SAVVIE_GITHUB_WEBHOOK_SECRET`. Point the app webhook to `POST /api/v1/github/webhook` on your API base (e.g. `http://127.0.0.1:8080/api/v1/github/webhook` locally).

**GitHub App Setup URL** (redirect after install): use the **API** origin (`http://127.0.0.1:8080/api/v1/github/installations/callback`), not Vite `:5173`, unless `pnpm dev` stays running through the redirect. `savvie-api` logs `setupCallbackURL` at startup when GitHub is configured.

**GitHub App permissions (minimum):** Repository metadata (read), Contents (read). **Subscribed events:** `push`, `installation`, `installation_repositories`.

## Publishing (Stage 4)

With `SAVVIE_PUBLISH_ENABLED=false` (default for local dev), the build pipeline still runs through **validating**; the publish worker then marks the deployment **ready** with `verification_status=local` (artifact on disk only, no testnet viewer link).

With `SAVVIE_PUBLISH_ENABLED=true`, validated deployments are published via `publish.PublishSite` (public testnet 1952 only). Set `SAVVIE_REPO_ROOT` and either `SAVVIE_TESTNET_PRIVATE_KEY` or the repo `testnet-wallet.txt`.

- Public manifest for the testnet viewer: `GET /api/v1/public/sites/{container}/manifest`
- Open redirect: `GET /open/{container}` → `SAVVIE_TESTNET_VIEWER_URL#{container}`
- `PatchViewerDefaults` is never enabled from Savvie.

## API

From repo root:

```bash
export SAVVIE_DATABASE_URL='postgres://savvie:savvie@127.0.0.1:54329/savvie?sslmode=disable'
export SAVVIE_SESSION_SECRET='dev-only-secret-at-least-32-characters-long'
go run ./apps/savvie-platform/cmd/savvie-api
```

Migrations run automatically on startup from `apps/savvie-platform/migrations`.

## Dashboard

```bash
cd apps/savvie-platform/web
pnpm install
pnpm dev
```

Vite proxies `/api` to `http://127.0.0.1:8080`.

## Tests

Unit tests (no database):

```bash
GOFLAGS=-mod=mod go test ./apps/savvie-platform/internal/... ./apps/savvie-platform/api/...
```

Integration tests (PostgreSQL):

```bash
export SAVVIE_TEST_DATABASE_URL='postgres://savvie:savvie@127.0.0.1:54329/savvie_test?sslmode=disable'
GOFLAGS=-mod=mod go test ./apps/savvie-platform/internal/store/... -run Integration
```

## Production build

```bash
go build -o bin/savvie-api ./apps/savvie-platform/cmd/savvie-api
cd apps/savvie-platform/web && pnpm build
```

Serve API behind TLS; set `SAVVIE_COOKIE_SECURE=true` and a strong `SAVVIE_SESSION_SECRET`.
