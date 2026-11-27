# `packages/server` and `apps/tapehost-api/server` sync

## Source of truth

| Consumer | Resolves `@tapehost/server` to |
|----------|------------------------------|
| **tapehost-api** | `./server/*` (see `apps/tapehost-api/tsconfig.json`) |
| **tapehost-web** (Vite) | `../tapehost-api/server/*` (see `apps/tapehost-web/README.md`) |
| **Legacy / published `@tapehost/server` package** | `packages/server/src/*` |

**Authoritative runtime for TapeOut serverless**: `apps/tapehost-api/server`.

The `packages/server` tree is a **published workspace package** kept aligned for consumers that depend on `@tapehost/server` from npm/workspace without pinning to `tapehost-api`.

## Files that must stay paired

When changing any of the following, update **both** paths in the same commit:

| Area | `apps/tapehost-api/server` | `packages/server/src` |
|------|--------------------------|------------------------|
| Constants | `constants/**` | `constants/**` |
| Auth | `lib/auth.ts`, `lib/auth-secret.ts` | same relative paths |
| DB schema | `db/schema/**` | `db/schema/**` |
| Services | `services/**` | `services/**` |
| Runtime | `runtime/**` | `runtime/**` |

Wallet auth Stage 0:

- `constants/wallet-auth.ts` — **keep byte-identical** (packages copy notes source path in header comment only).

## What is not duplicated

- **tRPC routers** (`server/api/routers/*`) — **only** under `apps/tapehost-api/server` (tapehost-web imports `AppRouter` via Vite alias).
- **Express entry** (`apps/tapehost-api/src/*`).

## Workflow

1. Implement server logic in `apps/tapehost-api/server` first.
2. Copy or mirror to `packages/server/src` for shared exports (`pnpm --filter @tapehost/server` consumers).
3. Run `pnpm --filter tapehost-api typecheck` (and `packages/server` typecheck if touched).
4. Do **not** use `apps/tapehost-web/scripts/sync-from-tapehost.mjs` for server code — that script syncs UI from a legacy `apps/tapehost` tree, not API constants.

## Drift detection

Until automated sync exists, reviewers should grep for wallet/auth changes in both:

```bash
diff -u apps/tapehost-api/server/constants/wallet-auth.ts packages/server/src/constants/wallet-auth.ts
```