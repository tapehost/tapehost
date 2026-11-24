# savvie-web (Vite)

Client bundle for Savvie migrated off Next.js.

## Layout

| Path | Role |
|------|------|
| `components/`, `hooks/`, `lib/`, `utils/`, `styles/`, `public/` | Copied from `apps/savvie` (431+ React components) |
| `public/` | Static URLs (`/logo.png`, `/avatars/*`, `/images/*`, favicons) — must stay at repo root (not `public/public/`) |
| `pages-next/` | Former `pages/` (API routes excluded); SSR removed |
| `src/next-compat/` | `next/link`, `next/router`, `next/head`, etc. → React Router |
| `src/routes/next-pages.tsx` | Auto-generated routes (`pnpm routes:generate`) |

## Dev

```bash
# from apps/platform
pnpm savvie:stack:dev
# or
pnpm --filter savvie-api dev
pnpm --filter savvie-web dev
```

Vite proxies `/api` and `/drawer-logs` to `savvie-api` (default `http://127.0.0.1:4000`).

## Scripts

- `pnpm routes:generate` — rebuild `src/routes/next-pages.tsx` after editing `pages-next/`
- `pnpm pages:strip-ssr` — remove `getServerSideProps` blocks (after syncing from Next app)

## Notes

- tRPC client uses `@trpc/react-query` (not `createTRPCNext`). `AppRouter` is temporarily `AnyRouter` until `savvie-api` exports real types.
- `@savvie/server/*` in UI code resolves via Vite/tsconfig to `../savvie-api/server/*` (not `packages/server`). The legacy Next app still uses `packages/server`.
- Production data requires wiring real tRPC on `savvie-api`, not the stub handler.