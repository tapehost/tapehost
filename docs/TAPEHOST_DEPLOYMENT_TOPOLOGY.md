# Tapehost deployment topology

Canonical layout for TapeOut / Tapehost serverless.

## Components

1. **tapehost-web** → Vercel  
   Dashboard, tape browser iframe, static viewer assets, rewrites to API.

2. **tapehost-api** → Vercel  
   tRPC, auth, Postgres (`deployment_queue`), internal worker HTTP API. No customer code execution in prod.

3. **tapehost-build** → Go worker (Cloud Run, Lambda container, Fly, Railway, etc.)  
   - `build-service`: `POST /v1/build`, `POST /v1/publish-site`  
   - `deployment-worker`: claims jobs from tapehost-api, clones source, calls build-service, reports completion  

The API **never** depends on port 4173 or local Go binaries in serverless production.

## API ↔ worker HTTP

| Caller | Endpoint | Purpose |
|--------|----------|---------|
| tapehost-api (nudge) | `DEPLOYMENT_WORKER_URL` | Wake worker (optional) |
| deployment-worker | `POST /internal/deployment-worker/claim` | Claim next queue job + build plan |
| deployment-worker | `POST /internal/deployment-worker/complete` | Mark queue done, deployment success |
| deployment-worker | `POST /internal/deployment-worker/fail` | Mark queue failed, deployment error |
| tapehost-api / worker | `POST ${TAPEHOST_BUILD_WORKER_URL}/v1/build` | Static site build |
| tapehost-api / worker | `POST ${TAPEHOST_BUILD_WORKER_URL}/v1/publish-site` | DeWEB publish from bundle dir |

Auth: `Authorization: Bearer ${DEPLOYMENT_WORKER_TOKEN}` / `TAPEHOST_BUILD_HTTP_TOKEN`.

## Local dev

```bash
# Terminal 1 — API + web
pnpm stack:dev

# Terminal 2 — build-service
go run ./apps/tapehost-build/cmd/build-service

# Terminal 3 — deployment worker (Go) OR inline API execution
export TAPEHOST_BUILD_WORKER_URL=http://127.0.0.1:8090
export DEPLOYMENT_WORKER_URL=http://127.0.0.1:4000  # optional
export TAPEHOST_DEPLOYMENT_EXECUTE_ON_API=1          # run pipeline inside API (fastest local loop)
```

Or:

```bash
export TAPEHOST_BUILD_WORKER_URL=http://127.0.0.1:8090
TAPEHOST_API_URL=http://127.0.0.1:4000 go run ./apps/tapehost-build/cmd/deployment-worker
```

## Docker worker image

See `apps/tapehost-build/docker-compose.yml` and `Dockerfile.worker`.