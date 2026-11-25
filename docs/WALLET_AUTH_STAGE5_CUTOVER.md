# Wallet auth Stage 5 — product cutover

**Default: OFF.** Production requires explicit approval for `SAVVIE_WALLET_AUTH_CUTOVER`.

## Scope

| Lane | Wallet-first UI | Email/password Better Auth |
|------|-----------------|------------------------------|
| `SAVVIE_RUNTIME=serverless` + both flags | Yes | Disabled |
| Self-hosted / managed cloud (no cutover) | Stage 2–4 optional wallet | Unchanged |
| `SAVVIE_WALLET_AUTH_CUTOVER_ALL=true` | Yes (staging/dev only) | Disabled |

Requires **`SAVVIE_WALLET_AUTH_ENABLED=true`** and **`SAVVIE_WALLET_AUTH_CUTOVER=true`**.

## Authentication methods when cutover is ON

| Method | Serverless cutover |
|--------|-------------------|
| Wallet SIWE (`/api/auth/wallet/*`) | **Primary** |
| Passkey | Available on login |
| Enterprise SSO | Available when configured (`SignInWithSSO`) |
| GitHub / Google social | Plugins remain registered; hidden from default login on cutover UI |
| Email / password | **Disabled** (`emailAndPassword.enabled: false` + hook) |
| SCIM | Unchanged |
| API keys | Unchanged (not session login) |
| Invitation `x-savvie-token` email signup | Still allowed on API hook exception |

Credential rows in `account` are **not deleted**.

## Routes

| Route | Cutover behavior |
|-------|------------------|
| `/` | Connect Wallet + migration notice + optional passkey/SSO |
| `/register` | Redirect to `/` |
| `/send-reset-password` | Redirect to `/` |
| `/reset-password` | Redirect to `/` |
| `/invitation?token=` | Wallet connect + accept (no password form) |
| `/dashboard/settings/profile` | Password fields hidden; wallet link section remains |

Legacy admin credential provisioning (`user.createUserWithCredentials`, cloud admin) unchanged.

## Rollout (do not skip steps)

1. **Dev:** `SAVVIE_WALLET_AUTH_ENABLED=true`, `SAVVIE_WALLET_AUTH_CUTOVER=true`, `SAVVIE_RUNTIME=serverless`  
   Web: `VITE_SAVVIE_WALLET_AUTH_ENABLED=true`, `VITE_SAVVIE_WALLET_AUTH_CUTOVER=true`
2. **Staging:** Same flags on serverless staging; run `pnpm --filter savvie-api test:wallet-auth` and manual invite/link flows.
3. **Production:** Enable only after sign-off — rollback = set `SAVVIE_WALLET_AUTH_CUTOVER=false` (restores email/password without DB migrations).

## Frontend env

| Variable | Purpose |
|----------|---------|
| `VITE_SAVVIE_WALLET_AUTH_CUTOVER` | Dev UI before tRPC loads |
| `settings.isWalletFirstCutover` | Authoritative from API |

## Regression checklist

Automated: `test:wallet-auth`, `wallet-auth-cutover.test.ts`, web vitest.

Manual: new wallet signup, linked wallet login, org invite accept, org switch, project access, GitHub connect, billing (email optional), settings, session refresh, logout, protected tRPC, websockets, impersonation/admin.

## Remaining migration risks

- Legacy users without linked wallets need support or temporary cutover rollback.
- Billing receipts may need contact email (see Stage 3 doc).
- Invitations to corporate email require wallet user to add matching contact email or accept via token while signed in.