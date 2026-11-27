# Wallet authentication — implementation stages (post–Stage 0)

Stage 0 delivers ADR, feature flag (off), constants, and sync docs. **No runtime auth changes.**

## Stage 1 — Backend SIWE (flag-gated)

**Acceptance**

- With `TAPEHOST_WALLET_AUTH_ENABLED=false`: no SIWE routes; existing login unchanged.
- With flag `true`: `POST /api/auth/siwe/nonce` and `POST /api/auth/siwe/verify` work; cookie session; `protectedProcedure` succeeds.

**Tasks**

1. Drizzle migration: Better Auth `walletAddress` model (+ indexes).
2. Conditionally register `siwe()` in `server/lib/auth.ts` when flag on.
3. Implement `getNonce` (32-byte hex) and `verifyMessage` (viem).
4. Set `domain` from `BETTER_AUTH_URL` / `TAPEHOST_PUBLIC_URL`; `anonymous: true`; `emailDomainName: "wallet.tapehost"` (or similar) for synthetic emails.
5. Enforce `TAPEHOST_WALLET_SIWE_CHAIN_IDS` on verify (wrapper or hook).
6. Rate-limit nonce/verify per ADR.
7. Integration test: sign → session cookie → `user.get`.
8. Mirror `auth.ts` changes to `packages/server/src/lib/auth.ts`.

## Stage 2 — Frontend Connect Wallet

**Acceptance**

- Login page wallet CTA only when `useWalletAuthEnabled()` is true.
- wagmi + viem + `siweClient()`; sign → dashboard.
- Email/password UI still available when flag off.

**Tasks**

1. Add `wagmi`, `viem` to `tapehost-web`.
2. Wallet provider in `AppProviders`.
3. Replace primary CTA on `/` when flag on.
4. Use default chain from env / `1952`.

## Stage 3 — Optional profile onboarding

**Done (see `docs/WALLET_AUTH_STAGE3_EMAIL_FOLLOWUPS.md`)**

**Acceptance**

- Skip → dashboard; optional name/email/avatar via existing `user.update` / `onboardingStep: wallet-profile`.
- Nav shows address when no real email (hide synthetic domain).

## Stage 4 — Wallet link for existing users

**Done (see `docs/WALLET_AUTH_STAGE4_MIGRATION.md`)**

**Acceptance**

- Logged-in email user links wallet without new `user.id`.
- No auto-merge across users.

## Stage 5 — Product cutover

**Done (see `docs/WALLET_AUTH_STAGE5_CUTOVER.md`)**

**Acceptance**

- Wallet primary on serverless lane when `TAPEHOST_WALLET_AUTH_CUTOVER=true`.
- Email/password UI removed from normal journey; credentials retained in DB.
- Invitations wallet path without password.

## Stage 6 — Enterprise / cleanup

**Done (see `docs/WALLET_AUTH_STAGE6_ENTERPRISE.md`)**

- Email-optional guards (HubSpot, mail, Stripe, invitations, audits).
- Wallet-confirmed account deletion (`/wallet/delete/*`).
- Inactive-account exclusions for optional wallet onboarding.
- Enterprise compatibility notes; no protocol changes.

## Stage 7 — (not started; do not implement until approved)

**Acceptance**

- SSO/passkey policy documented per SKU.
- Nullable email migration if synthetic emails removed.