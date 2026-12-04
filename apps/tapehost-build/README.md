# tapehost-build

Isolated static-site build worker for Tapehost. The control plane spawns `build-runner` **locally** (subprocess) or calls **build-service** over HTTP (serverless control plane).

## Layout

- `cmd/build-runner/` — CLI: spec JSON file → result JSON file
- `cmd/build-service/` — HTTP: `POST /v1/build` with spec JSON body (Cloud Run / Lambda container / local docker)
- `docker/Dockerfile.worker` — portable worker image (Go + Node 24 + pnpm + Foundry `cast`, bundles `config/` + testnet address pins for DeWEB publish)
- `internal/archive/` — safe ZIP inspect/extract
- `internal/detect/` — Vite, React/Vite, Vue/Vite, Astro, plain static
- `internal/build/` — `LocalExecutor` and `DockerExecutor` (host Docker only; not used in cloud image)
- `internal/validate/` — output walk, MIME, SHA-256, testnet 8.4 MiB per-file cap
- `internal/manifest/` — immutable artifact manifest
- `internal/storage/` — filesystem blob store (S3-compatible interface later)

## Local equivalents for cloud runtimes

There is no single emulator for Vercel + Lambda + Cloud Run. Use **one OCI image** and test it the way each platform runs containers:

| Target | Package as | Test locally |
|--------|------------|--------------|
| **Google Cloud Run** | Same container, `CMD build-service` | `docker compose -f apps/tapehost-build/docker-compose.yml up` |
| **AWS Lambda (container image)** | Same image + optional [Lambda RIE](https://github.com/aws/aws-lambda-runtime-interface-emulator) if you wrap HTTP | `docker run -p 8090:8090 tapehost-build-worker` |
| **Fly / Railway / any kube** | Same container | `docker run` |
| **Vercel (control plane only)** | Vercel hosts the API; **builds invoke** `TAPEHOST_BUILD_WORKER_URL` (this service), not `docker run` on Vercel | Point local `tapehost-api` at `http://127.0.0.1:8090` |
| **Co-located dev (fastest)** | `bin/build-runner` subprocess | `go run` below or local `tapehost-api` with `TAPEHOST_DEPLOYMENT_EXECUTE_ON_API=1` |

Cloud images use `TAPEHOST_BUILD_EXECUTOR=local` and `TAPEHOST_ALLOW_NODE_BUILD=1` so Node installs run **inside the worker container**. Do not rely on `DockerExecutor` on Lambda/Cloud Run (no socket).

## Running (CLI)

```bash
go build -mod=mod -o bin/build-runner ./apps/tapehost-build/cmd/build-runner
export TAPEHOST_BUILD_EXECUTOR=local TAPEHOST_ALLOW_NODE_BUILD=1
./bin/build-runner path/to/spec.json
```

Host Docker builds (legacy / Dokploy-style machine):

```bash
export TAPEHOST_BUILD_EXECUTOR=docker
export TAPEHOST_BUILD_DOCKER_IMAGE=node:20-bookworm-slim
```

## Running (HTTP worker — matches Cloud Run)

```bash
# From repo root
docker compose -f apps/tapehost-build/docker-compose.yml up --build
curl -sS http://127.0.0.1:8090/health

# Example (ZIP already on host — mount volume in real jobs; control plane uploads first)
curl -sS -X POST http://127.0.0.1:8090/v1/build \
  -H 'Content-Type: application/json' \
  -d @spec.json
```

`spec.json` follows `internal/job.Spec` (`deploymentId`, `sourceZipPath` or `sourceDirPath`, `workspaceRoot`, `artifactRoot`, optional install/build/output commands).

Optional auth: set `TAPEHOST_BUILD_HTTP_TOKEN` on the worker and send `Authorization: Bearer <token>`.

## Control plane wiring

- **tapehost-web** → Vercel · **tapehost-api** → Vercel (queue + internal HTTP only).
- **tapehost-build** → **not Vercel**: `build-service` + `deployment-worker` on Cloud Run / Lambda / Fly / Railway.
- **deployment-worker** claims jobs from `POST ${TAPEHOST_API_URL}/internal/deployment-worker/claim`, clones GitHub, calls `build-service` `/v1/build` and `/v1/publish-site`, then `complete`.
- **Local dev:** `TAPEHOST_DEPLOYMENT_EXECUTE_ON_API=1` on tapehost-api runs the Node pipeline; optional `go run ./apps/tapehost-build/cmd/deployment-worker`.

See [`docs/TAPEHOST_DEPLOYMENT_TOPOLOGY.md`](../../docs/TAPEHOST_DEPLOYMENT_TOPOLOGY.md).

## Security

- ZIP: traversal, symlinks, bombs, size/file-count limits
- Build: per-job workspace; cloud image runs as non-root `tapehost` (uid 1000)
- Artifacts: no secrets, paths confined to output directory
- Worker has no database or publisher keys (env from runner only)