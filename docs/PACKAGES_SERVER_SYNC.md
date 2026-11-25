# `packages/server` and `apps/savvie-api/server` sync

## Source of truth

| Consumer | Resolves `@savvie/server` to |
|----------|------------------------------|
| **savvie-api** | `./server/*` (see `apps/savvie-api/tsconfig.json`) |
| **savvie-web** (Vite) | `../savvie-api/server/*` (see `apps/savvie-web/README.md`) |
| **Legacy / published `@savvie/server` package** | `packages/server/src/*` |

**Authoritative runtime for TapeOut serverless**: `apps/savvie-api/server`.

The `packages/server` tree is a **published workspace package** kept aligned for consumers that depend on `@savvie/server` from npm/workspace without pinning to `savvie-api`.

## Files that must stay paired

When changing any of the following, update **both** paths in the same commit:

| Area | `apps/savvie-api/server` | `packages/server/src` |
|------|--------------------------|------------------------|
| Constants | `constants/**` | `constants/**` |
| Auth | `lib/auth.ts`, `lib/auth-secret.ts` | same relative paths |
| DB schema | `db/schema/**` | `db/schema/**` |
| Services | `services/**` | `services/**` |
| Runtime | `runtime/**` | `runtime/**` |

Wallet auth Stage 0:

- `constants/wallet-auth.ts` — **keep byte-identical** (packages copy notes source path in header comment only).

## What is not duplicated

- **tRPC routers** (`server/api/routers/*`) — **only** under `apps/savvie-api/server` (savvie-web imports `AppRouter` via Vite alias).
- **Express entry** (`apps/savvie-api/src/*`).

## Workflow

1. Implement server logic in `apps/savvie-api/server` first.
2. Copy or mirror to `packages/server/src` for shared exports (`pnpm --filter @savvie/server` consumers).
3. Run `pnpm --filter savvie-api typecheck` (and `packages/server` typecheck if touched).
4. Do **not** use `apps/savvie-web/scripts/sync-from-savvie.mjs` for server code — that script syncs UI from a legacy `apps/savvie` tree, not API constants.

## Drift detection

Until automated sync exists, reviewers should grep for wallet/auth changes in both:

```bash
diff -u apps/savvie-api/server/constants/wallet-auth.ts packages/server/src/constants/wallet-auth.ts
```