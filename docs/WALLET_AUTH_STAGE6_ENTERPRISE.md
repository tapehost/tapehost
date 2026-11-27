# Wallet auth Stage 6 — enterprise compatibility and cleanup

## Email handling

| Area | Wallet-only / synthetic email | Real contact email |
|------|------------------------------|-------------------|
| HubSpot signup | Skipped | Submitted |
| Verification / password reset mail | Skipped | Sent |
| Onboarding return / trial emails | Skipped | Sent |
| Stripe customer | Created with `metadata.tapehostUserId` only | `email` set when deliverable |
| Checkout | Always uses Stripe `customer` id (no `customer_email` to synthetic) | Receipts via Stripe portal |
| `getInvitations` inbox list | Empty (use invite token URL) | Matched by email |
| Account deletion confirm | SIWE `/wallet/delete/*` when primary wallet linked | Email code + optional password |
| HubSpot GDPR on delete | Skipped | Called |
| Audit `user_email` | **Primary wallet address** (lowercase) | Contact email |

Helpers: `isDeliverableUserEmail`, `auditUserEmailLabel` in `server/lib/wallet-auth/user-contact.ts`.

Synthetic `{address}@wallet.tapehost` rows are **retained** (NOT NULL / Better Auth compatibility).

## Inactive accounts

Unchanged policy: `lastSessionAt` / session / API key activity over 6 months.

Added exclusions only:

- Users on optional `wallet-profile` onboarding step are not deactivated for “inactivity” alone.
- No rule tied to missing or unverified email.

## Enterprise authentication (wallet-first cutover lane)

| Method | Behavior |
|--------|----------|
| **SSO** | Unchanged; `enforceSSO` still blocks direct email/social/passkey on non-cloud installs |
| **SCIM** | Unchanged; credential sign-up allowed with SCIM paths |
| **Passkeys** | Available on login when not SSO-enforced |
| **2FA** | Unchanged for enterprise accounts with passwords |
| **Impersonation** | Blocks self-service account deletion |
| **Org auth policies** | Not weakened; wallet login is additive on serverless cutover |

### Incompatibilities to document

- Wallet-first **disables email/password** on cutover; enterprise users must use SSO, passkey, or linked wallet (not legacy password on that lane).
- SSO-enforced orgs: wallet login is not a bypass; enforced SSO rules still apply where configured.
- Billing receipts without contact email require Stripe portal or adding a profile email.

## Security / audit

- Login and logout audit entries use `auditUserEmailLabel` (wallet when no inbox).
- Wallet link/delete audits store **address and chainId** in metadata only — never signatures or nonces in audit rows.
- `user.id` remains the primary FK everywhere.

## Rollback / flags

No new production flags in Stage 6. Cutover flags unchanged from Stage 5.

## Regression

- `pnpm --filter tapehost-api test:wallet-auth`
- `pnpm --filter tapehost-web test:wallet-auth`
- Manual: wallet-only delete, billing checkout without email, org invite token, SSO-enforced login