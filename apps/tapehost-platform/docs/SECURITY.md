# Tapehost security audit (Stage 7)

**Scope:** Implemented control plane (`apps/tapehost-platform`), build runner (`apps/tapehost-build`), and publish integration (`apps/deweb-deployer/deployer/publish`).  
**Date:** 2026-11-22  
**Mainnet:** Disabled by policy and enforcement.

---

## 1. Security boundaries

| Boundary | Process / package | Trust level |
|----------|-----------------|-------------|
| Browser | Dashboard + cookies | Untrusted |
| HTTP API | `api/` | Authenticated users; webhooks HMAC-only |
| Build execution | `buildworker` → `build-runner` → Docker or local shell | **Untrusted customer code** |
| Artifact store | `TAPEHOST_DATA_DIR` filesystem | Validated outputs only |
| Publisher | `publishworker` → `publish.PublishSite` | Trusted; holds testnet key |
| Postgres | `store/` | Trusted |
| GitHub | Webhooks + App JWT | External, signature-verified |

**Publisher ≠ build worker.** Only the publish worker loads `TAPEHOST_TESTNET_PRIVATE_KEY` (see `publishworker/orchestrator.go`). Build subprocess env is scrubbed via `buildenv.IsolatedBuildEnv` (`buildworker/orchestrator.go`).

---

## 2. Threat model (summary)

| Threat | Mitigation | Residual risk |
|--------|------------|---------------|
| Malicious ZIP (traversal, zip bomb) | `archive/safezip.go` inspect + extract limits (`limits/`) | **Low** — tested |
| Malicious build script | Docker non-root, caps dropped, mem/cpu/pid limits, timeout | **Medium** if `TAPEHOST_BUILD_EXECUTOR=local` (dev) |
| Secret exfiltration via build env | Isolated build env; blocked `TAPEHOST_*` secret prefixes | **Low** after Stage 7 fix (was **Critical** with full `os.Environ()`) |
| Cross-tenant access | Per-request owner checks on projects/deployments/logs | **Low** — integration test |
| CSRF on mutating API | Session + `X-CSRF-Token` | **Low** — test |
| GitHub webhook forgery | HMAC `X-Hub-Signature-256`, delivery dedup | **Low** |
| Mainnet spend | `security.ValidateDeploymentNetwork` + publish guard | **Low** — tests |
| Artifact tampering | Manifest + per-file SHA; `artifactstore.VerifyBundle` on redeploy | **Low** |
| Publisher key leak via API/logs | Key never in responses; `RedactSecrets` on build logs | **Medium** — ops must protect `.env` and disk |
| Lost RPC response / partial publish | `PartialPublishError` metadata persisted on deployment | **Medium** — manual recovery; no auto-rebroadcast |

---

## 3. Findings and fixes (this pass)

### Critical

| ID | Issue | Files | Fix |
|----|-------|-------|-----|
| C-1 | Build runner inherited **full process environment** (DB URL, testnet key, GitHub key) | `buildworker/orchestrator.go` | **`buildenv.IsolatedBuildEnv`** — whitelist only build-related vars |

### High

| ID | Issue | Files | Fix / status |
|----|-------|-------|--------------|
| H-1 | No API rejection of mainnet / wrong chain | `handlers.go`, publish path | **`security.ValidateDeploymentNetwork`** on create; **`ValidatePublishTarget`** before publish |
| H-2 | Upload could be wired to wrong project at build time | `buildworker/orchestrator.go` | **Upload `project_id` vs deployment check** |
| H-3 | Artifact row not bound to deployment project at publish | `publishworker/orchestrator.go` | **`art.ProjectID == d.ProjectID`** |
| H-4 | `local` build executor runs customer shell on **host** | `tapehost-build/.../executor.go`, config | **Documented** — do not use `local` in production; default `docker` |
| H-5 | Docker build network `bridge` (egress + metadata risk) | `executor.go` | **`--cap-drop ALL`** added; network remains for npm — **documented limitation** |

### Medium

| ID | Issue | Files | Fix / status |
|----|-------|-------|--------------|
| M-1 | Build workspaces not cleaned | `buildworker/orchestrator.go` | **`cleanupWorkspace`** after job |
| M-2 | No upload rate limit (only auth endpoints) | `ratelimit.go` | **Documented** — rely on `MaxUploadBytes` + auth; add reverse-proxy limits in prod |
| M-3 | `X-Forwarded-For` trusted for auth rate limit | `ratelimit.go` | **Documented** — terminate TLS at trusted proxy only |
| M-4 | Testnet key in plaintext env/file | `config.go`, `.env` | **Documented custody** — no HSM/KMS implemented |
| M-5 | Single-process workers (no queue isolation) | `cmd/tapehost-api` | **Documented** — separate publish service recommended for production |

### Low

| ID | Issue | Files | Notes |
|----|-------|-------|-------|
| L-1 | Public manifest CORS `*` | `middleware.go` | Intentional for viewer |
| L-2 | Generic `internal error` on 500 | `response.go` | No stack traces to clients |

---

## 4. Build isolation (verified)

| Control | Docker executor (`executor.go`) | Local executor |
|---------|----------------------------------|----------------|
| Non-root | `--user 1000:1000` | Host user (dev) |
| Privileged | No | N/A |
| Docker socket | Not mounted | N/A |
| Workspace mount | Single `-v workspace:/work` | Project dir only |
| CPU / memory / pids | `--cpus`, `--memory`, `--pids-limit` | None |
| Timeout | `context.WithTimeout` 15m default | Same via runner |
| Capabilities | `--cap-drop ALL` (Stage 7) | N/A |
| Network | `bridge` (dependency installs) | Full host network |
| Secrets in env | Blocked via `buildenv` | Blocked via `buildenv` |

Artifacts written under `ArtifactRoot` per deployment; build tree removed after job.

---

## 5. Publisher key custody (testnet)

- **Source:** `TAPEHOST_TESTNET_PRIVATE_KEY` or `testnet-wallet.txt` (via publish package).  
- **Loaded in:** `publishworker` only when `TAPEHOST_PUBLISH_ENABLED=true`.  
- **Not exposed:** REST API, build logs (redacted), browser.  
- **NOT implemented:** HSM, KMS, MPC, per-deployment keys.  
- **Production risk:** Host compromise = key compromise; use dedicated publisher VM and secret manager before real funds.

**Profiles:** Only `public-testnet-1952` / chain `1952`. `local-fork` and mainnet profiles rejected at API and publish worker.

---

## 6. Artifact validation (verified)

Implemented in `tapehost-build`:

- ZIP traversal, absolute paths, symlinks (`archive/safezip.go`) — tests: `archive/safezip_test.go`
- Expansion / entry / total size caps (`limits/`)
- Per-file size (testnet harness cap in `validate/artifacts.go`)
- Secret heuristics (`.env`, PEM filenames, PEM content) — not extension-only
- Manifest hash (`manifest/hashManifest`)

Redeploy: `artifactstore.VerifyBundle` before reuse.

Upload paths scoped: `uploads/{projectID}/{uuid}.zip`.

---

## 7. AuthN / AuthZ (verified)

- Passwords: bcrypt (`auth/password.go`) — tests  
- Sessions: signed cookie, DB-backed, CSRF token (`api/middleware.go`)  
- Cookies: `HttpOnly`, `SameSite` configurable, `Secure` flag  
- Auth rate limit per IP (`ratelimit.go`)  
- Owner checks on projects, deployments, uploads, GitHub connect, redeploy  
- GitHub: installation ownership before repo list/connect  

**Tests:** `api/csrf_test.go`, `store/integration_test.go` (`TestIntegrationCrossUserProjectForbidden`), `github/webhook_test.go`.

---

## 8. Blockchain reliability

- Network + chain enforced (`internal/security/network.go`).  
- Publish uses `ContainerNewPerDeployment` (new container each time).  
- Verification: on-chain SHA checks in publish result → `verification_status`.  
- Partial failure: `PartialPublishError` + tx hashes in `transaction_metadata` JSON.  
- **Gap:** No automatic nonce repair or tx resubmission if HTTP drops after broadcast — operator must inspect txs and redeploy from artifact.

---

## 9. Operational hardening

| Item | Status |
|------|--------|
| Request body limits | Upload `MaxBytesReader`; JSON `LimitReader` |
| CORS | Allowlist origin for API; credentials |
| SQL injection | Parameterized queries (`pgx`) |
| Health | `/healthz` + basic counters (`ops/metrics.go`) |
| Graceful shutdown | `cmd/tapehost-api` signal handler |
| Structured logs | `slog` JSON |
| Log redaction | `github.RedactSecrets` / `security.RedactLog` on build paths |

---

## 10. Security tests (run)

```bash
GOFLAGS=-mod=mod go test ./apps/tapehost-platform/internal/security/... \
  ./apps/tapehost-platform/internal/buildenv/... \
  ./apps/tapehost-platform/internal/publishworker/... \
  ./apps/tapehost-platform/api/... \
  ./apps/tapehost-build/archive/...
```

Integration (DB): `TAPEHOST_TEST_DATABASE_URL=... go test -tags=integration ./apps/tapehost-platform/internal/store/...`

---

## 11. Known limitations (honest)

1. **Co-located monolith** — API, build, and publish share one process unless you split deployment.  
2. **Docker dependency** for safe multi-tenant builds — `local` executor is for trusted dev only.  
3. **Testnet RPC file size** — large artifacts may fail publish (documented elsewhere); not a bypass of validation.  
4. **No WAF / DDoS** — use edge infrastructure.  
5. **No automated secret scanning** of git repos beyond build-time ZIP rules.  
6. **GitHub clone** uses short-lived installation tokens in git config during clone — token not in remote URL.

---

## 12. Mitigation plan (remaining high/medium)

| Priority | Action |
|----------|--------|
| P0 | Never set `TAPEHOST_BUILD_EXECUTOR=local` in production |
| P1 | Run publisher with key in vault; separate service account |
| P2 | Add upload rate limit per user at API or proxy |
| P3 | Optional Docker `--network` none + offline cache for stricter builds |
| P4 | Document partial-publish recovery runbook in ops |

**Mainnet remains disabled** until explicit product phase with separate review.