# savvie-build

Isolated static-site build worker for Savvie. The control plane (`savvie-api`) spawns `build-runner` as a **separate process**; customer install/build commands never run inside the API.

## Layout

- `cmd/build-runner/` — CLI entry (spec JSON → result JSON)
- `internal/archive/` — safe ZIP inspect/extract
- `internal/detect/` — Vite, React/Vite, Vue/Vite, Astro, plain static
- `internal/build/` — `LocalExecutor` (tests/plain HTML) and `DockerExecutor` (Node builds)
- `internal/validate/` — output walk, MIME, SHA-256, testnet 8.4 MiB per-file cap
- `internal/manifest/` — immutable artifact manifest
- `internal/storage/` — filesystem blob store (S3-compatible interface later)

## Running

```bash
go build -o bin/build-runner ./apps/savvie-build/cmd/build-runner
export SAVVIE_BUILD_EXECUTOR=local SAVVIE_ALLOW_NODE_BUILD=1  # dev / plain HTML only
```

Node framework builds require Docker (`SAVVIE_BUILD_EXECUTOR=docker`, default) and image `node:20-bookworm-slim` (`SAVVIE_BUILD_DOCKER_IMAGE`).

## Security

- ZIP: traversal, symlinks, bombs, size/file-count limits
- Build: per-job workspace, container memory/CPU/PID limits, non-root, no host socket
- Artifacts: no secrets, paths confined to output directory
- Worker has no database or publisher keys (env from runner only)