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

## Wallet auth (Stages 0–2)

- API flag: `SAVVIE_WALLET_AUTH_ENABLED` (default off). Exposed as `settings.isWalletAuthEnabled`.
- Optional dev UI flag: `VITE_SAVVIE_WALLET_AUTH_ENABLED=true` when the API flag query has not loaded yet.
- Web env (optional): `VITE_SAVVIE_WALLET_SIWE_CHAIN_IDS` (default `1952`), `VITE_WALLETCONNECT_PROJECT_ID` ([WalletConnect Cloud](https://cloud.walletconnect.com) — enables QR/mobile wallets in the RainbowKit modal), `VITE_XLAYER_TESTNET_RPC`, `VITE_XLAYER_MAINNET_RPC`.
- Wallet-first: `/` redirects to `/home`; connect + sign-in in the header (`SavvieWalletControl`). Routes are flat (`/home`, `/profile`, `/projects`, …).
- Tests: `pnpm --filter savvie-web test:wallet-auth`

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