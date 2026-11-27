# tapehost-web (Vite)

Client bundle for Tapehost migrated off Next.js.

## Layout

| Path | Role |
|------|------|
| `components/`, `hooks/`, `lib/`, `utils/`, `styles/`, `public/` | Copied from `apps/tapehost` (431+ React components) |
| `public/` | Static URLs (`/logo.png`, `/avatars/*`, `/images/*`, favicons) — must stay at repo root (not `public/public/`) |
| `pages-next/` | Former `pages/` (API routes excluded); SSR removed |
| `src/next-compat/` | `next/link`, `next/router`, `next/head`, etc. → React Router |
| `src/routes/next-pages.tsx` | Auto-generated routes (`pnpm routes:generate`) |

## Wallet auth (Stages 0–2)

- API flag: `TAPEHOST_WALLET_AUTH_ENABLED` (default off). Exposed as `settings.isWalletAuthEnabled`.
- Optional dev UI flag: `VITE_TAPEHOST_WALLET_AUTH_ENABLED=true` when the API flag query has not loaded yet.
- Web env (optional): `VITE_TAPEHOST_WALLET_SIWE_CHAIN_IDS` (default `1952`), `VITE_WALLETCONNECT_PROJECT_ID` ([WalletConnect Cloud](https://cloud.walletconnect.com) — enables QR/mobile wallets in the RainbowKit modal), `VITE_XLAYER_TESTNET_RPC`, `VITE_XLAYER_MAINNET_RPC`.
- Wallet-first: `/` redirects to `/home`; connect + sign-in in the header (`TapehostWalletControl`). Routes are flat (`/home`, `/profile`, `/projects`, …).
- Tests: `pnpm --filter tapehost-web test:wallet-auth`

## Dev

```bash
# from apps/platform
pnpm tapehost:stack:dev
# or
pnpm --filter tapehost-api dev
pnpm --filter tapehost-web dev
```

Vite proxies `/api` and `/drawer-logs` to `tapehost-api` (default `http://127.0.0.1:4000`).

## Scripts

- `pnpm routes:generate` — rebuild `src/routes/next-pages.tsx` after editing `pages-next/`
- `pnpm pages:strip-ssr` — remove `getServerSideProps` blocks (after syncing from Next app)

## Notes

- tRPC client uses `@trpc/react-query` (not `createTRPCNext`). `AppRouter` is temporarily `AnyRouter` until `tapehost-api` exports real types.
- `@tapehost/server/*` in UI code resolves via Vite/tsconfig to `../tapehost-api/server/*` (not `packages/server`). The legacy Next app still uses `packages/server`.
- Production data requires wiring real tRPC on `tapehost-api`, not the stub handler.