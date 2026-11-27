# Wallet auth Stage 3 — email-dependent features

No database migrations in Stage 3. Wallet users keep a synthetic `user.email` (`{address}@wallet.tapehost`) for NOT NULL / Better Auth compatibility.

## Guarded in Stage 3

| Feature | Behavior |
|---------|----------|
| Account deletion | Wallet SIWE confirm when primary wallet linked; else contact email code (`Stage 6`) |
| Profile / nav display | Synthetic domain hidden; wallet address shown instead |
| `user.update` email | Optional; uniqueness enforced only when a non-empty email is provided |

## Still assumes a deliverable email (follow-up)

| Area | Notes | Suggested fallback |
|------|--------|-------------------|
| `user.getInvitations` | Matches `invitation.email` to `ctx.user.email` | Wallet users accept invites via token link, not inbox |
| Stripe / billing receipts (`stripe` router, invoice notifications) | Uses owner email | Prompt for contact email before checkout; in-app billing notices |
| Onboarding return emails (`onboarding-emails.ts`) | Requires `emailVerified` + real inbox | Skip sends when `isWalletSyntheticEmail` |
| Verification / password reset (`lib/auth.ts`, send-verification-email) | Sends to `user.email` | Skip when synthetic; wallet users use wallet sign-in |
| Inactive-account / deactivation emails | Cron-style notifications | Dashboard banner + optional wallet-signed notice (future) |
| Audit `resourceName: ctx.user.email` | Logs synthetic address | OK for audit; display layer uses `user-identity` helpers |

## Billing

Email is **not** mandatory for dashboard access in Stage 3. Tapehost Cloud billing may still need a contact email for Stripe receipts — document in UI (profile settings) rather than blocking wallet-only users from the product.