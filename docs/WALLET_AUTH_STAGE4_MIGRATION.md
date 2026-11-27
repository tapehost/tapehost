# Wallet auth Stage 4 — account linking & legacy migration

## Migration plan (no forced wallet adoption)

| User type | Today | Migration path |
|-----------|--------|------------------|
| Email / password | Unchanged login | Settings → **Linked wallet** → SIWE link flow |
| GitHub / Google | OAuth + optional credential | Same link flow; OAuth preserved |
| Enterprise SSO / SCIM | SSO unchanged | Encourage voluntary wallet link for backup sign-in |
| Wallet-native (`@wallet.tapehost`) | Wallet sign-in only | Optional profile email; invitations via token URL |

No bulk migration job, no account merges, no `user.id` changes. Foreign keys and billing IDs stay as-is.

## Account linking rules

- Link endpoints require an **existing Better Auth session**.
- Challenge `purpose: link` + `link_user_id` bound to the signed-in user (`0209_wallet_link.sql`).
- Signature verification + `assertWalletLinkable` before writing `account` + `primary_wallet_address`.
- **No email-based merge** — wallet lookup uses `account` (`siwe`) and `primary_wallet_address` only.

## Unlink rules

- Allowed only when `summarizeWalletLinkAuth` reports another auth method (password, OAuth, passkey).
- Wallet-only accounts cannot unlink their only method.

## Invitations (email-keyed, unchanged model)

- Invitations remain **email + single-use token** (`invitation.id`).
- Invite links: `/invitation?token=…` — wallet users open the token URL while signed in and accept via Better Auth `acceptInvitation`.
- `user.getInvitations` still matches `ctx.user.email`; wallet users with synthetic email should use the **email from the invitation** via profile settings if they want in-app invite discovery.
- `getUserByToken` `userAlreadyExists` checks real email equality — wallet synthetic emails do not false-match corporate invite addresses.

## Data integrity checks

| Check | Enforcement |
|-------|-------------|
| One wallet → one Tapehost user | `assertWalletLinkable`, unique partial index on `primary_wallet_address` |
| Same `user.id` after link | Link updates `account` row only |
| No silent reassignment | CONFLICT if wallet owned by another user |
| Audit | `createAuditLog` on link (verify) and unlink (`user.unlinkWallet`) |

## Apply migration

```bash
pnpm --filter tapehost-api db:apply-wallet-link
```

Requires `0208_wallet_auth` applied first.

## Unresolved / follow-up legacy cases

- **Stripe receipts** still prefer a contact email — wallet users should add email in profile before cloud billing (see Stage 3 email doc).
- **Account deletion by email** blocked until real email added.
- **`apps/tapehost-platform`** auth system explicitly out of scope.
- **Wallet-address invitations** not introduced in Stage 4; email invitations remain canonical.

## API surface

| Route | Auth | Purpose |
|-------|------|---------|
| `POST /api/auth/wallet/link/challenge` | Session | SIWE challenge for link |
| `POST /api/auth/wallet/link/verify` | Session | Verify + attach wallet |
| `user.walletLinkStatus` | tRPC | Status for settings UI |
| `user.unlinkWallet` | tRPC | Safe unlink |

## Tests

```bash
pnpm --filter tapehost-api test:wallet-auth
pnpm exec vitest run server/lib/wallet-auth/wallet-link.core.test.ts
```