# TapeOut / Tapehost — Deployment Plan

| Field | Value |
|-------|-------|
| Status | In progress — credentials recorded; Cloud Run + crontab + Vercel DNS decided |
| Date | 2026-11-28 |
| Repo baseline | `main` @ `d5f644c` |
| Source docs | [`docs/TAPEHOST_DEPLOYMENT_TOPOLOGY.md`](docs/TAPEHOST_DEPLOYMENT_TOPOLOGY.md), [`apps/tapehost-build/README.md`](apps/tapehost-build/README.md), [`docs/adr/`](docs/adr/) |

This plan covers the Tapehost control plane (API + web + build service + Postgres) and the X Layer **testnet 1952** DeWEB stack. Mainnet (196) is out of scope.

### Operator decisions (2026-11-28)

| Decision | Choice |
|----------|--------|
| DNS | Switch `tapehost.com` to **Vercel DNS**. User adds Vercel nameservers at **Spaceship** when prompted. After the domain is on the `tapehost45-1957` team, `vercel dns add` can create A/CNAME/TXT (Resend, etc.). |
| Build host | **Google Cloud Run** (`gcloud` SDK 594, project `long-advice-463822-r7`, billing on). `min-instances=1`, CPU always allocated. |
| Vercel account | Logged in as **tapehost45-1957**. |
| Cron | **crontab** hitting `GET /internal/deployment-worker/tick` (Bearer `CRON_SECRET`). Do not add Vercel crons. |
| Node | Do **not** install a new Node. Use the machine’s existing Node. |
| Secrets | Stored in gitignored `.env.deploy.local` (never commit). GitHub account password is **not** stored and must not be used by the agent — rotate it. |
| Testnet wallet | Repo-root `TESTNET_PRIVATE_KEY` derives `0xe8BD343CbF75420b443A8620D8020B263E4798E5` with **~0.200 OKB** on `https://testrpc.xlayer.tech/terigon` (funded). |
| Postgres | Supabase ref `zxcewicfycbekdofxbna`. Direct `db.<ref>.supabase.co` does not resolve here; use pooler `aws-1-eu-west-1.pooler.supabase.com` (`:6543` transaction / `:5432` session). Password `#` must be `%23` in URLs. |

**Prompt the user when:** (1) adding Vercel nameservers at Spaceship, (2) Resend domain verification after DNS points at Vercel, (3) GitHub App manifest click-through if the CLI cannot finish it.

### Vercel Git autodeploy (2026-11-28)

Two projects on team **tapehost45-1957**: `tapehost-api` (`apps/tapehost-api`), `tapehost-web` (`apps/tapehost-web`). GitHub repo **`tapehost/tapehost`**. **Hobby:** production Git deploys are reliable when user **`tapehost`** updates **`main`** (merge a PR); day-to-day commits use your normal GitHub user on branches — see [`scripts/vercel-pr-deploy-workflow.md`](scripts/vercel-pr-deploy-workflow.md). Setup: [`scripts/vercel-git-autodeploy.md`](scripts/vercel-git-autodeploy.md). Vercel **GitHub Login Connection** should be **`tapehost`**, not only the tapehost45 email login. Web proxies to `https://tapehost-api.vercel.app` until custom domains are wired.

**Monorepo fix (2026-11-28):** Vercel **root directory** set via CLI to `apps/tapehost-api` / `apps/tapehost-web` (was `.`); API framework **Other** (was Next.js). Redeploy requires a new `main` update merged as `tapehost` or Deploy Hooks.

---

## 1. Scope

| Component | Artifact |
|-----------|----------|
| `tapehost-api` | Node 24 Express app exported as a serverless handler; **no long-lived process, no WebSockets** |
| `tapehost-web` | Vite SPA (`apps/tapehost-web/dist`) + viewer rewrites; **polls** instead of streaming |
| `tapehost-build` | Long-lived container: clone → build → validate → publish → callback |
| Postgres | Drizzle schema, migrations `0000`–`0217` (new: deployment logs) |
| Integrations | GitHub App, Google/GitHub OAuth, Resend/SMTP, PostHog, optional Stripe |
| Chain 1952 | `apps/testnet-contracts` harness + `deweb-deployer` publish + operator signing |
| Ops | Cron dispatch, migrations, observability, rollback, DR |

Out of scope: mainnet writes; official TapeOut protocol on bare 1952; customer smart-account delegation (ADR 004 = NO-GO); the legacy Go control plane `apps/tapehost-platform`.

---

## 2. Target architecture (decided)

**The API is stateless and request-scoped. It never clones, builds, or publishes.** It owns the queue and the deployment state. **`tapehost-build` is the only component that executes work** and is a long-lived container (not a serverless function).

```
                     ┌─────────────────────────── Vercel ───────────────────────────┐
Vercel Cron (*/1) ──▶│ GET /internal/deployment-worker/tick                        │
                     │   claim job (DB lease) → build plan → POST /v1/jobs         │
Browser ────────────▶│ GET /api/deployments/:id/logs?afterSeq=  (poll)             │
                     │ GET /api/deployments/:id/status          (poll)             │
                     └───────────────┬──────────────────────────────▲──────────────┘
                                     │ POST /v1/jobs (202)          │ complete / fail / logs
                                     ▼                              │
                     ┌──────────────── tapehost-build (container) ──┴──────────────┐
                     │ clone GitHub → /v1/build → /v1/publish-site → callback      │
                     │ long-lived process, in-process job queue, no DB access      │
                     └──────────────────────────────┬──────────────────────────────┘
                                                    │ operator signing
                                                    ▼
                                             tapehost-api /internal/operator-signing/sign
                                                    │
                                                    ▼
                                             X Layer 1952 RPC
```

### Why this shape

| Constraint | Consequence |
|------------|-------------|
| Serverless functions have a max duration (Vercel: 60 s default, 300 s+ with Fluid compute) | The API cannot run a build inside a request. It claims and dispatches, then returns. |
| Builds take minutes and need Node + pnpm | Execution belongs in `tapehost-build`, which stays alive between requests. |
| Serverless has no shared disk and no sticky instances | Source must be cloned on the build host; logs must be persisted (DB), not read from `logPath` files. |
| WebSockets need a persistent connection | The web client polls HTTP endpoints; WS is removed from the serverless path. |

### Current blockers this replaces

- `apps/tapehost-api/src/index.ts` always calls `server.listen()` and `attachWebSocketServers` — not serverless.
- `prepareServerlessStaticSource` clones into `/tmp` on the API and passes `sourceDirPath` to a **remote** `build-service`, which cannot see that path. The inline serverless path is therefore broken with a remote worker.
- `deployment.logPath` is a file on the API host; another instance cannot serve it.
- The Go `deployment-worker` is the only component that clones correctly, and it must share a volume with `build-service`.

### 2.1 Serverless migration workstream (prerequisite)

This refactor must land before the API is deployed to Vercel. It is tracked as its own workstream because it touches the API, the build service, the database, and the web client. Phases 3–5 below describe the target state; this table is the delivery order.

| ID | Task | Primary files | Depends on | Done when |
|----|------|---------------|------------|-----------|
| M1 | Split entrypoint: app / local server / serverless handler | `src/app.ts`, `src/server.ts`, `api/index.ts`, `vercel.json` | — | Handler serves `/health`; local `listen` still works |
| M2 | Gate WebSockets behind non-serverless | `src/app.ts`, `src/index.ts` | M1 | Serverless bundle contains no `ws` / `node-pty` / `ssh2` / `dockerode` |
| M3 | Deployment log storage | `drizzle/0217_deployment_logs.sql`, `server/queues/` | — | Migration applies; bulk insert + `afterSeq` query work |
| M4 | Cron dispatch (claim → `POST /v1/jobs`) | `server/internal/deployment-worker-routes.ts`, `server/queues/deployment-dispatch.ts`, `vercel.json` | M3 | Tick claims, dispatch returns 202, failure requeues the lease |
| M5 | Build service owns clone → build → publish → callback | `apps/tapehost-build/cmd/build-service`, `internal/job`, move `cmd/deployment-worker` | M4 | `/v1/jobs` runs a fixture end-to-end and calls back complete/fail |
| M6 | Log callback + polling read endpoints | `build-service`, `server/api/routers/deployment.ts` | M3, M5 | `deployment_log` fills; `GET /api/deployments/:id/logs?afterSeq=` pages correctly |
| M7 | Web polling hook | `components/dashboard/application/deployments/show-deployment.tsx`, `components/shared/drawer-logs.tsx` | M6 | Deployment view updates without a WebSocket |
| M8 | Disable WS-only UI in serverless | `components/dashboard/{docker,monitoring,sandbox,settings/web-server}` | M7 | No WS connections opened in production |
| M9 | End-to-end verification | tests + staging | M1–M8 | Cron → dispatch → build → publish → poll → tape link opens |

Sequencing: M1–M3 in parallel; M4 after M3; M5 after M4; M6 after M5; M7 after M6; M8 after M7; M9 last. M1–M5 are backend-only and can be reviewed independently of the web changes.

Definition of done for the workstream:

- The API process in production never calls `listen()` and never attaches a WebSocket server.
- No API code path clones a repository or runs a build.
- A deployment created in the dashboard completes with no WebSocket connection open, driven only by the cron tick and the build-service callback.
- Logs survive across API instances (they come from Postgres, not `/tmp`).

---

## 3. Target topology

| Component | Platform | Build / entry | Health | Scaling |
|-----------|----------|---------------|--------|---------|
| Postgres | Supabase / Neon | n/a | provider | Pooler + PITR |
| `tapehost-api` | Vercel (serverless) | `api/index.ts` handler | `GET /health` | per-request |
| `tapehost-web` | Vercel (static) | Vite `dist` | `GET /` | CDN |
| `tapehost-build` | Cloud Run / Fly / Railway / VM (**long-lived**) | `Dockerfile.worker`, one entrypoint | `GET /health` | 1–N, concurrency 1 |
| Cron | Host crontab (not Vercel Cron) | `GET /internal/deployment-worker/tick` | response JSON | n/a |

---

## 4. Current-state audit

| # | Area | State | Action |
|---|------|-------|--------|
| 1 | `vendor/TapeKit` gitlink | `d5f644c` pins `80e1014`, which no longer exists upstream. Locally hidden via `submodule.vendor/TapeKit.ignore=all`. | Repin in Phase 0. CI cannot check out submodules until fixed. |
| 2 | CI/CD | No `.github/workflows`. | Phase 9. |
| 3 | API runtime | Express `listen()` + WS (`src/wss.ts`), no serverless handler. | Split app/handler/server; drop WS in serverless (Phase 3). |
| 4 | Serverless build path | API clones to `/tmp`; remote `build-service` can't read it. | Move clone into `build-service`; dispatch only GitHub coords (Phase 2). |
| 5 | Logs | `deployment.logPath` files on the API host; WS tails them. | Persist logs in Postgres; web polls (Phase 4). |
| 6 | Web + viewer assets | `vercel.json` rewrites to viewer files not present in `dist`. | Copy viewer into `dist` or separate project (Phase 5). |
| 7 | Node drift | API/web `^24.22.1`; worker image Node 20. | Align worker image to 24. |
| 8 | Go build | `vendor/` without `modules.txt`. | Always `GOFLAGS=-mod=mod`. |
| 9 | Migrations | Journal through `0216`; legacy `apply-0206..0215` scripts. | Prod path `pnpm db:migrate` only; add `0217`. |
| 10 | Worker image | `Dockerfile.worker` copies only `apps/tapehost-build`, but `build-service` imports `apps/deweb-deployer/deployer` and `apps/shared`; `docker build` fails at the Go stage (reproduced). | Copy both trees in the Dockerfile (Phase 2). |
| 11 | Viewer runtime | Both viewers import `/vendor/TapeKit/kernel/src/index.js` and fetch `addresses.testnet.json`; `dist` contains neither. | Copy `vendor/TapeKit` + `apps/testnet-contracts/config` into `dist` (Phase 5). |
| 12 | Publish idempotency | `idempotencyKey` is accepted in `PublishSiteSpec` but never used to dedupe. A retried job publishes a second container. | Check `deployment.dewebPublish` before publish, or enforce a unique key (Phase 2). |
| 13 | CORS / cookies | `cors({ origin: true })`; web on `<domain>` and API on `api.<domain>` are cross-site. | Proxy `/api` same-origin; restrict CORS; `BETTER_AUTH_URL` = public web origin. |

### 4.1 Remaining blockers

**Code — must land before the first deploy**

| ID | Blocker | Fix |
|----|---------|-----|
| B1 | `vendor/TapeKit` pin is unreachable | Repin (Phase 0) |
| B2 | Worker image does not build | Add `apps/deweb-deployer` + `apps/shared` to `Dockerfile.worker` |
| B3 | API is not serverless (M1–M9) | Entrypoint split, WS removal, cron dispatch |
| B4 | `POST /v1/jobs` does not exist | Build-service orchestrator (Phase 2) |
| B5 | No `deployment_log` table / `0217` | Migration + log callback + polling endpoint |
| B6 | Viewer assets and `/vendor/TapeKit` absent from `dist` | Copy into `dist` or host the viewer from a repo-root static project |
| B7 | Publish is not idempotent | Guard on `deployment.dewebPublish` / unique key |
| B8 | CORS is `origin: true` | Allowlist `TAPEHOST_PUBLIC_URL` |

**Environment — external prerequisites, nothing provisioned yet**

| ID | Blocker |
|----|---------|
| E1 | Postgres exists (Supabase `zxcewicfycbekdofxbna`); migrations pending on empty public schema |
| E2 | Build-service host: Cloud Run in `long-advice-463822-r7` |
| E3 | Vercel API project not created yet (account tapehost45-1957). Cron is host crontab, not Vercel. |
| E4 | Domain, DNS, TLS, and OAuth/GitHub callback URLs not configured |
| E5 | Secrets not in a secret manager (auth, cron, worker, operator master key) |
| E6 | GitHub App, Google OAuth, Resend domain not set up |
| E7 | 1952 harness not deployed; operator wallets not funded; allowlist not set |
| E8 | No CI/CD pipeline |

**Risks needing a decision (not blocking, but can bite at launch)**

| ID | Risk | Mitigation |
|----|------|------------|
| R1 | Function bundle size / cold start (large AWS/AI deps, native `bcrypt`, `node-pty`) | Lazy-import WS modules; measure the deployed bundle; prune unused deps |
| R2 | Node 24 (API/web) vs Node 20 + pnpm 9 (worker image) | Align the image to 24 / pnpm 10 |
| R3 | 30-minute queue lease vs long builds | Add heartbeat or extend the lease |
| R4 | `packages/server` vs `apps/tapehost-api/server` drift | Remove or alias the legacy package |
| R5 | `addresses.testnet.json` may be stale | Verify the harness is live on 1952 before publishing |
| R6 | Cross-origin auth cookies if `/api` is not same-origin | Keep the Vercel `/api` rewrite; set `BETTER_AUTH_URL` to the web origin |

---

## 5. Environments

| Environment | Web | API | Build | DB | Chain |
|-------------|-----|-----|-------|----|-------|
| Local | `:5173` | `:4000` (listen + WS allowed) | `:8090` local or `TAPEHOST_DEPLOYMENT_EXECUTE_ON_API=1` | Supabase local `:55422` | 1952 Anvil fork |
| Preview | Vercel preview | Vercel preview | staging build | staging DB | 1952 |
| Staging | `staging.<domain>` | `api-staging.<domain>` | staging build | staging DB | 1952 |
| Production | `<domain>` | `api.<domain>` | prod build | prod DB | 1952 |

Chain: ID `1952` (`0x7a0`), RPC `https://xlayertestrpc.okx.com/terigon` (fallback `https://testrpc.xlayer.tech/terigon`), explorer `https://www.okx.com/web3/explorer/xlayer-test`. Fork source (read-only) `https://rpc.xlayer.tech` (196).

---

## 6. Phase 0 — Release prep (blocking)

1. **Repin the submodule** to an existing commit and remove the local ignore override:
   ```bash
   git -C vendor/TapeKit fetch origin
   git -C vendor/TapeKit checkout 37c617e    # or origin/main tip
   git add vendor/TapeKit && git commit -m "chore: repin TapeKit submodule"
   git config --unset submodule.vendor/TapeKit.ignore
   git submodule update --init --recursive   # must succeed from a clean clone
   ```
2. Pin toolchains: `.nvmrc` = `24.22.1`, `pnpm@10.34.9`; align the worker image to Node 24.
3. Build artifacts:
   ```bash
   pnpm install --frozen-lockfile
   GOFLAGS=-mod=mod pnpm run build:go
   pnpm run build:stack
   ```
4. Gate:
   ```bash
   GOFLAGS=-mod=mod pnpm run test:go
   pnpm --filter tapehost-api test
   pnpm --filter tapehost-web test:wallet-auth
   pnpm --filter tapehost-api typecheck
   pnpm --filter tapehost-web typecheck
   ```
5. Tag the release and record image digests.

---

## 7. Phase 1 — Database

1. Provision Postgres (Supabase recommended, major version 17).
2. Two URLs: `DATABASE_URL` (runtime pooler, `:6543` + `pgbouncer=true`) and `DRIZZLE_DATABASE_URL` (direct `:5432` for DDL). Resolution: `apps/tapehost-api/server/db/drizzle-url.ts`.
3. Apply migrations:
   ```bash
   DATABASE_URL=... DRIZZLE_DATABASE_URL=... pnpm db:migrate
   ```
   Never `drizzle-kit push` in production. For a pre-journal DB, run `scripts/apply-0206..0215` once, then migrate.
4. Add **`0217_deployment_logs`**:
   ```sql
   create table deployment_log (
     id          bigserial primary key,
     "deploymentId" text not null references deployments("deploymentId") on delete cascade,
     seq         integer not null,
     chunk       text not null,
     "createdAt" text not null,
     unique ("deploymentId", seq)
   );
   create index deployment_log_deployment_seq_idx on deployment_log ("deploymentId", seq);
   alter table deployment_queue add column "dispatchedAt" text;
   ```
   Keep `deployments.logPath` for compatibility; in serverless set it to a logical key (`db://<deploymentId>`).
5. Backups: PITR + daily snapshots; RPO ≤ 15 min, RTO ≤ 2 h; one restore drill.
6. Log retention: delete `deployment_log` rows older than `TAPEHOST_LOG_RETENTION_DAYS` (default 14) from a daily cron.

---

## 8. Phase 2 — Build service (the only executor)

`tapehost-build` becomes a **single long-lived service** that owns the whole job. Keep the existing `/v1/build` and `/v1/publish-site` internals; add one orchestrating endpoint.

### 8.1 New endpoint

`POST /v1/jobs` (Bearer `TAPEHOST_BUILD_HTTP_TOKEN`):

```json
{
  "queueId": "...",
  "deploymentId": "...",
  "job": { "applicationId": "...", "type": "deploy" },
  "spec": { "networkProfile": "testnet-1952", "installCommand": "...", "buildCommand": "..." },
  "github": { "owner": "...", "repository": "...", "branch": "main", "buildPath": "/", "enableSubmodules": false },
  "operatorPublish": { "applicationId": "...", "queueId": "...", "tokenId": "...", "idempotencyKey": "..." },
  "callback": { "baseUrl": "https://api.<domain>", "token": "<DEPLOYMENT_WORKER_TOKEN>" }
}
```

Behavior: respond `202 { "accepted": true }` immediately, enqueue in-process, then

1. `git clone --depth 1 --branch <branch>` (uses `GITHUB_TOKEN`), optional submodules;
2. `POST /v1/build` logic (detect → install → build → validate → manifest);
3. `POST /v1/publish-site` logic (operator-signed publish through the API);
4. `POST {callback}/internal/deployment-worker/logs` in batches;
5. `POST {callback}/internal/deployment-worker/complete` or `/fail`.

This is the Go `cmd/deployment-worker` logic (`cloneGithub`, `runJob`, `tick`) moved into `cmd/build-service` behind an internal queue. Delete `cmd/deployment-worker` from the serverless image; keep it only for self-hosted.

**Image fix required (B2):** `apps/tapehost-build/docker/Dockerfile.worker` currently copies only `go.mod`, `go.sum`, and `apps/tapehost-build`. `build-service` imports `tapeout/apps/deweb-deployer/deployer` and (transitively) `apps/shared`, so the Go stage fails. Add:

```dockerfile
COPY apps/deweb-deployer ./apps/deweb-deployer
COPY apps/shared ./apps/shared
```

and bump the runtime stage to Node 24 / pnpm 10 to match the repo engines.

### 8.2 Why the process must stay alive

A Cloud Run / Lambda response ends CPU access unless CPU is always allocated. The `/v1/jobs` handler returns `202`, so the actual work must run in a long-lived process:

- Cloud Run: `min-instances=1`, `--no-cpu-throttling` (CPU always allocated), request timeout ≥ 60 s for the dispatch call.
- Fly / Railway / VM: a normal always-on process.
- Do **not** deploy `build-service` as a request-scoped serverless function.

### 8.3 Configuration

| Env | Value |
|-----|-------|
| `TAPEHOST_BUILD_HTTP_ADDR` | `:8090` |
| `TAPEHOST_BUILD_HTTP_TOKEN` | strong random; shared with API |
| `TAPEHOST_BUILD_WORKSPACE_ROOT` | `/var/lib/tapehost-build/workspaces` |
| `TAPEHOST_BUILD_ARTIFACT_ROOT` | `/var/lib/tapehost-build/artifacts` |
| `TAPEHOST_BUILD_EXECUTOR` | `local` |
| `TAPEHOST_ALLOW_NODE_BUILD` | `1` |
| `GITHUB_TOKEN` | clone (read-only) |
| `TAPEHOST_API_URL` | public API base |
| `TAPEHOST_OPERATOR_SIGNING_TOKEN` | bearer for `/internal/operator-signing/sign` |
| `CHAIN_ID` / `X_LAYER_TESTNET_RPC` | `1952` / RPC |

Resources: ≥ 2 vCPU, ≥ 4 GB RAM, ≥ 10 GB disk, egress to GitHub + npm + 1952 RPC. Artifacts stay local; nothing else reads them (publish happens in the same process), so no shared volume is required.

### 8.4 Concurrency and leases

- One job at a time per instance (CPU-bound installs/builds). Scale with instances, not in-process concurrency.
- The queue lease is 30 min (`LEASE_MS` in `postgres-deployment-queue.ts`). If builds can exceed it, add `POST /internal/deployment-worker/heartbeat` and renew every 60 s.
- Callbacks are idempotent: `complete`/`fail` check the current queue status and are safe to retry.
- **Publish is not idempotent (B7):** `PublishSiteSpec.idempotencyKey` is accepted but unused, so a retried job publishes a second container. Before publishing, the build service (or the API in `resolveOperatorPublishPlan`) must check the deployment's existing `dewebPublish` snapshot and skip if a container already exists, or add a unique constraint keyed by `idempotencyKey`.

---

## 9. Phase 3 — Serverless API

### 9.1 Split the entrypoint

| File | Responsibility |
|------|----------------|
| `src/app.ts` | Build the Express app (routes, auth, tRPC, internal endpoints). No `listen`, no WS. |
| `src/server.ts` | Local/self-hosted only: `createServer(app)`, `attachWebSocketServers`, `listen`. |
| `api/index.ts` | Vercel handler: `export default app`. |
| `src/index.ts` | Kept as a thin alias for local dev, or removed. |

`attachWebSocketServers` must be **lazy-imported** only when `TAPEHOST_RUNTIME !== "serverless"`, otherwise `ws`, `node-pty`, `ssh2`, and `dockerode` are bundled into the function.

### 9.2 Dispatch on cron

`GET /internal/deployment-worker/tick` (auth: `Authorization: Bearer $CRON_SECRET` **or** `$DEPLOYMENT_WORKER_TOKEN`):

1. `releaseExpiredDeploymentLeases()`, `reconcileOrphanedQueueRows()`, `reconcileStuckRunningDeployments()`;
2. claim up to `TAPEHOST_DEPLOYMENT_WORKER_BATCH` jobs (default 5 for cron);
3. for each, `buildPlanForRemoteWorker` and `POST {TAPEHOST_BUILD_WORKER_URL}/v1/jobs` with a 5 s timeout;
4. on dispatch failure, **requeue** the job (release lease) instead of failing it permanently;
5. return `{ claimed, dispatched, requeued }`.

`vercel.json`:

```json
{
  "functions": { "api/index.ts": { "maxDuration": 60 } },
  "crons": [{ "path": "/internal/deployment-worker/tick", "schedule": "* * * * *" }]
}
```

Per-minute cron requires Vercel Pro. Keep the token-protected POST variant for manual runs.

### 9.3 Remove inline execution from the serverless path

`serverless-build-worker.ts` and `executeServerlessStaticBuildForDeployment` must not run when `TAPEHOST_RUNTIME=serverless`. The serverless path is claim + dispatch only. Keep the inline pipeline for local dev (`TAPEHOST_DEPLOYMENT_EXECUTE_ON_API=1`) and self-hosted.

### 9.4 Required configuration

| Group | Variables |
|-------|-----------|
| Runtime | `NODE_ENV=production`, `TAPEHOST_RUNTIME=serverless`, `TAPEHOST_API_HOST`, `TAPEHOST_API_PORT` (local only) |
| URLs | `BETTER_AUTH_URL`, `TAPEHOST_PUBLIC_URL` (HTTPS) |
| DB | `DATABASE_URL` (pooler) |
| Auth | `BETTER_AUTH_SECRET`, wallet flags |
| Build | `TAPEHOST_BUILD_WORKER_URL`, `TAPEHOST_BUILD_HTTP_TOKEN`, `DEPLOYMENT_WORKER_TOKEN`, `CRON_SECRET` |
| GitHub | `TAPEHOST_GITHUB_APP_ID`, `_SLUG`, `_CLIENT_ID/SECRET`, `_WEBHOOK_SECRET`, `_PRIVATE_KEY` |
| OAuth | `GOOGLE_CLIENT_ID/SECRET` |
| Email | `RESEND_API_KEY`, `RESEND_FROM_ADDRESS` (or `SMTP_*`) |
| Operator | `TAPEHOST_OPERATOR_WALLET_MASTER_KEY`, `_ENV`, `_CHAIN_IDS=1952`, `TAPEHOST_OPERATOR_SIGNING_TOKEN`, `TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO` |
| Chain | `X_LAYER_TESTNET_RPC`, `CHAIN_ID=1952` |

Do **not** set `TAPEHOST_DEPLOYMENT_EXECUTE_ON_API=1` in production.

### 9.5 Verify

```bash
curl -fsS https://api.<domain>/health
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://api.<domain>/internal/deployment-worker/tick
```

---

## 10. Phase 4 — WebSocket → polling

Remove WS from the serverless deployment. Keep the WS modules for self-hosted only.

| WS endpoint | Replacement |
|-------------|-------------|
| `/listen-deployment?logPath=` | `GET /api/deployments/:id/logs?afterSeq=<n>` (batched lines + status) |
| `/drawer-logs` (tRPC subscription) | `useQuery` with `refetchInterval` against the deployment/log endpoint |
| `/docker-container-logs`, `/docker-container-terminal`, `/terminal`, `/sandbox-exec`, `/listen-docker-stats-monitoring` | Not available in serverless. Hide the UI when `settings.isServerless`; keep the code for self-hosted. |

Log ingestion:

- Build service batches lines and calls `POST /internal/deployment-worker/logs` with `{ deploymentId, seq, lines[] }` (worker token).
- API bulk-inserts into `deployment_log` (single insert per batch; no per-line writes).
- Web polls every 1–2 s while the deployment is `running`; stops on `done`/`error`/`cancelled`.

Frontend changes:

- `components/dashboard/application/deployments/show-deployment.tsx` — replace the WebSocket with a polling hook.
- `components/shared/drawer-logs.tsx` — replace the subscription with polling.
- `components/dashboard/{docker,monitoring,sandbox,settings/web-server}` WS consumers — gate behind a serverless check.
- `vite.config.ts` — drop the WS proxies in production; keep for local.

---

## 11. Phase 5 — Web (`tapehost-web`)

1. Vercel project: root `apps/tapehost-web`, install from repo root, build `pnpm --filter tapehost-web build`, output `dist`.
2. Client env (no secrets): `VITE_WALLETCONNECT_PROJECT_ID`, `VITE_XLAYER_TESTNET_RPC`, `VITE_XLAYER_MAINNET_RPC`, `VITE_TAPE_LINK_BASE`, `VITE_TAPE_VIEWER_BASE`.
3. **Viewer assets**: copy `apps/deweb-viewer/web/{testnet-viewer,local-viewer}`, `apps/deweb-viewer/config/`, `apps/testnet-contracts/config/addresses.testnet.json`, and **`vendor/TapeKit/kernel/src/`** into `dist` preserving `/apps/...` and `/vendor/...` paths (both viewers import `../../../../vendor/TapeKit/kernel/src/index.js`). Alternatively host a repo-root static project and point rewrites at it. The submodule must be checked out at build time.
4. **API rewrite** in `vercel.json`: `/api/(.*)` → `https://api.<domain>/api/$1`, plus `/testnet-rpc`.
5. SPA fallback to `index.html` for client routes.
6. Run `pnpm --filter tapehost-web routes:generate` if `pages-next/` changed.
7. Verify `/`, `/1.2.0.tape`, `/0x…`, and `/api/health`.

---

## 12. Phase 6 — Integrations

| Integration | Steps |
|-------------|-------|
| GitHub App | Permissions: metadata (read), contents (read), email (read); events: `push`, `installation`, `installation_repositories`; Setup URL `{TAPEHOST_PUBLIC_URL}/api/providers/github/setup`; callback `{TAPEHOST_PUBLIC_URL}/api/auth/callback/github`; webhook secret + private key |
| Google OAuth | Redirect `{TAPEHOST_PUBLIC_URL}/api/auth/callback/google` |
| Resend | Verify domain; set a verified `RESEND_FROM_ADDRESS`; test OTP delivery |
| PostHog | Set `POSTHOG_*`; verify events |
| Stripe (if enabled) | `STRIPE_SECRET_KEY`; register webhook; sandbox first |
| Wallet auth | `TAPEHOST_WALLET_AUTH_ENABLED`, `TAPEHOST_WALLET_SIWE_CHAIN_IDS=1952` |

---

## 13. Phase 7 — X Layer 1952 protocol + publish

1. Fund a deploy wallet from the faucet.
2. Set `TESTNET_PRIVATE_KEY` in repo-root `.env`.
3. Deploy and prove:
   ```bash
   WAIT_FOR_FUNDS_SEC=600 GOFLAGS=-mod=mod go run ./apps/shared/cmd/tapeout deploy-testnet
   GOFLAGS=-mod=mod go run ./apps/shared/cmd/tapeout proof-deweb-testnet
   ```
4. Commit `apps/testnet-contracts/config/addresses.testnet.json`.
5. Operator publishing: `TAPEHOST_OPERATOR_WALLET_MASTER_KEY`, `TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO` (processor, opener, SiteRegistry), balance thresholds, TTL.
6. Fund operator EOAs; alert on low balance.
7. End-to-end: deploy a fixture through the API and open the tape link.

The harness is **not** compatible with stock TapeKit mainnet pins.

---

## 14. Phase 8 — Observability

| Signal | Source | Alert |
|--------|--------|-------|
| API liveness | `GET /health` | > 2 failures / 5 min |
| Cron dispatch | tick response `{claimed, dispatched, requeued}` | `claimed > 0 && dispatched == 0` twice |
| Queue depth | `deployment_queue` | backlog > 20 for 15 min |
| Lease expiry | `releaseExpiredDeploymentLeases` logs | any spike |
| Callback latency | complete/fail timestamps vs dispatch | p95 > 15 min |
| Log lag | latest `seq` vs build progress | no new logs for 5 min while running |
| Build failures | build-service logs | > 10% over 30 min |
| Operator balance | on-chain | below `LOW_BALANCE_WARNING_WEI` |
| DB | provider | connections > 80%, slow queries |

Structured logs (pino / Go JSON) with ≥ 30-day retention. Never log secrets.

---

## 15. Phase 9 — CI/CD

Proposed `.github/workflows/ci.yml`:

```yaml
name: ci
on: [pull_request, push]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { submodules: recursive }        # requires Phase 0 repin
      - uses: pnpm/action-setup@v4             # pnpm 10.34.9
      - uses: actions/setup-node@v4
        with: { node-version: 24.22.1, cache: pnpm }
      - uses: actions/setup-go@v5
        with: { go-version: '1.22' }
      - run: pnpm install --frozen-lockfile
      - run: GOFLAGS=-mod=mod pnpm run build:go
      - run: pnpm run build:stack
      - run: pnpm --filter tapehost-api typecheck && pnpm --filter tapehost-web typecheck
      - run: GOFLAGS=-mod=mod pnpm run test:go
      - run: pnpm --filter tapehost-api test
      - run: pnpm --filter tapehost-web test:wallet-auth
```

Release (on tag): push build image → migrate DB (manual approval) → deploy API → deploy build service → deploy web → end-to-end fixture deploy. GitHub Environments hold secrets and require approval; `verify` is a required check.

---

## 16. Validation and smoke tests

| Layer | Check |
|-------|-------|
| Local | `pnpm stack:dev`, `pnpm stack:smoke` |
| Go | `GOFLAGS=-mod=mod pnpm run test:go` |
| API unit | `pnpm --filter tapehost-api test` |
| Web unit | `pnpm --filter tapehost-web test:wallet-auth` |
| DB | `select count(*) from drizzle.__drizzle_migrations` = `0217` |
| Serverless API | no `listen`; WS routes return 404/disabled; `/health` OK |
| Dispatch | tick claims and `POST /v1/jobs` returns 202 |
| Callback | complete/fail idempotent; lease cleared |
| Logs | build logs appear in `deployment_log`; poll returns increasing `seq` |
| Build | `POST /v1/build` with a fixture spec |
| Publish | `POST /v1/publish-site`; container address returned |
| Viewer | `https://<domain>/<n.n.n>.tape` loads the published site |

---

## 17. Rollback and disaster recovery

| Layer | Rollback |
|-------|----------|
| Web | Vercel instant rollback |
| API | Previous deployment (Vercel) |
| Build | Previous image digest; drain in-process queue first |
| DB | Forward-only migrations; snapshot before each; PITR restore; expand/contract |
| Chain | Immutable contracts; publish creates a new container; redeploy the previous artifact |
| Queue | Requeue stuck `claimed` rows after lease expiry; callbacks are idempotent |

Document RPO/RTO and rehearse a staging restore quarterly.

---

## 18. Security checklist

- [ ] No secrets in git; `.env`, `*.pem`, `testnet-wallet.txt` ignored.
- [ ] `VITE_*` contains no secrets.
- [ ] `BETTER_AUTH_SECRET`, `CRON_SECRET`, `DEPLOYMENT_WORKER_TOKEN`, `TAPEHOST_BUILD_HTTP_TOKEN`, `TAPEHOST_OPERATOR_SIGNING_TOKEN`, `TAPEHOST_OPERATOR_WALLET_MASTER_KEY` from a CSPRNG, in a secret manager.
- [ ] CORS restricted to `TAPEHOST_PUBLIC_URL` (currently `origin: true`).
- [ ] Secure cookies behind HTTPS.
- [ ] Operator signing allowlist limited to harness contracts.
- [ ] GitHub App least privilege; webhook secret verified.
- [ ] Build service runs non-root; no DB credentials; only the API can reach `/v1/jobs`.
- [ ] Callback and cron endpoints reject requests without the bearer token.
- [ ] Rate limits on auth/SIWE/nonce endpoints.
- [ ] Secret scanning + branch protection; submodule pinned to an existing commit.

---

## 19. Open decisions

| # | Decision | Recommendation | Owner |
|---|----------|----------------|-------|
| 1 | Log storage | Postgres `deployment_log` (simple, queryable); S3 if logs grow large | Platform |
| 2 | Build host | Long-lived container with CPU always allocated (Cloud Run `--no-cpu-throttling`, or Fly/Railway) | Infra |
| 3 | Cron frequency | Per-minute (Vercel Pro); 5-min fallback on Hobby | Infra |
| 4 | Lease vs heartbeat | 30-min lease now; add heartbeat if builds can exceed it | Platform |
| 5 | Self-hosted WS | Keep WS modules behind `TAPEHOST_RUNTIME !== "serverless"` | Platform |
| 6 | Submodule pin | `37c617e` or current `origin/main` | Platform |
| 7 | Viewer hosting | Copy into web `dist` (simplest) vs separate project | Frontend |

---

## 20. Go-live checklist

- [ ] Phase 0 done; clean clone + submodule update succeeds; CI green.
- [ ] Serverless migration workstream M1–M9 complete (see §2.1).
- [ ] Prod DB migrated to `0217`; PITR enabled; restore drill passed.
- [ ] Build service deployed as a long-lived container; `/v1/jobs` returns 202; callbacks work.
- [ ] API deployed as a serverless handler; no `listen`, no WS; cron tick dispatches.
- [ ] Logs persisted and polled by the web; WS routes disabled.
- [ ] Web deployed; tape links + `/api` proxy work; viewer assets resolve.
- [ ] GitHub App, OAuth, Resend, PostHog verified.
- [ ] Operator wallets funded; allowlist set; low-balance alert firing.
- [ ] One end-to-end deploy published and opened through the viewer.
- [ ] Dashboards + alerts live; rollback rehearsed for web, API, and build.

---

## Appendix A — Implementation checklist

API:

- [ ] `src/app.ts` (app only), `src/server.ts` (listen + WS), `api/index.ts` (handler), `vercel.json`
- [ ] Lazy-import `attachWebSocketServers` only when not serverless
- [ ] `GET /internal/deployment-worker/tick` (cron) → claim → `POST /v1/jobs`
- [ ] `POST /internal/deployment-worker/logs` → bulk insert
- [ ] `POST /internal/deployment-worker/heartbeat` (optional)
- [ ] Requeue on dispatch failure; idempotent complete/fail
- [ ] Remove inline execution from the serverless path
- [ ] `GET /api/deployments/:id/logs?afterSeq=` and status endpoint
- [ ] Migration `0217_deployment_logs`

Build service:

- [ ] `POST /v1/jobs` (202) + in-process queue
- [ ] Move `cloneGithub` + `runJob` from `cmd/deployment-worker`
- [ ] Batched log callback
- [ ] Complete/fail callback with retries
- [ ] Single entrypoint; delete `cmd/deployment-worker` from the serverless image
- [ ] Node 24 base image

Web:

- [ ] Polling hook for deployment logs/status
- [ ] Replace WS in `show-deployment.tsx` and `drawer-logs`
- [ ] Hide Docker/terminal/sandbox/monitoring WS features in serverless
- [ ] Remove WS proxies from the production build

Tests:

- [ ] Dispatch claims + posts; requeues on failure
- [ ] Callback idempotency
- [ ] Log pagination (`afterSeq`)
- [ ] Build service clone → build → publish → callback with a fake API
- [ ] Serverless mode does not attach WS or call `listen`
