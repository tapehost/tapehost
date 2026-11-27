# ADR 001: Wallet-first authentication

| Status | Accepted (Stage 0 freeze) |
|--------|---------------------------|
| Date | 2026-03-29 |
| Context | Prior audit: email/password via Better Auth 1.6.23; org-scoped `user.id`; no Web3 deps |

## Decision summary

Tapehost will adopt **wallet-first login** using Better Auth’s built-in **`siwe` plugin** (Better Auth 1.6.23, shipped in `better-auth/dist/plugins/siwe`). Authentication identity is the connected **EOA address** (per chain). **Internal `user.id` (nanoid)** remains the sole foreign key for organizations, projects, billing, GitHub integrations, and API keys. **Smart accounts** and **deployment permissions** are out of scope for login.

Email/password and social login **remain enabled** until a later cutover stage; the feature flag `TAPEHOST_WALLET_AUTH_ENABLED` defaults **off**.

## Identity model

| Concept | Storage | Notes |
|---------|---------|--------|
| Product identity | `user.id` | Unchanged; all FKs and `ctx.user.id` |
| Login identity (wallet) | `walletAddress` (Better Auth SIWE schema) + `account` (`providerId: "siwe"`, `accountId: "{address}:{chainId}"`) | Added in Stage 1 migration |
| Optional profile | `user.firstName`, `lastName`, `email`, `image` | Email not required for wallet signup when `anonymous: true` |
| Smart account (future) | Not in login path | Separate table / product layer later |
| Deployment authority | Existing org permissions + future customer grants | Not tied to login wallet |

## Better Auth SIWE integration (verified APIs)

Better Auth **1.6.23** includes a first-party SIWE plugin. Verified from installed types and `dist/plugins/siwe/index.mjs`:

### Endpoints (mounted under `/api/auth` when plugin registered)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/siwe/nonce` or `/siwe/get-nonce` | POST | Issue nonce |
| `/siwe/verify` | POST | Verify signature, upsert user/wallet, **create session** |

### Server plugin configuration (`siwe(options)`)

Required options:

- `domain` — SIWE domain (must match message); use public app host (see env).
- `getNonce: () => Promise<string>` — cryptographically random nonce.
- `verifyMessage: (args: SIWEVerifyMessageArgs) => Promise<boolean>` — EIP-191 verification (Stage 1: **viem** `verifyMessage`).

Optional:

- `anonymous?: boolean` — default **`true`**. When `true`, email is optional on verify; new users get synthetic `email` `${walletAddress}@${emailDomainName}` unless user supplies email and it is unused.
- `emailDomainName?: string` — defaults to origin of `baseURL`.
- `ensLookup?` — optional display name/avatar.

### Session creation (do not invent APIs)

On successful `/siwe/verify`, the plugin calls:

1. `ctx.context.internalAdapter.createSession(user.id)`
2. `setSessionCookie(ctx, { session, user })`

Response includes `{ token, success, user: { id, walletAddress, chainId } }`.

`validateRequest()` and tRPC `protectedProcedure` continue to use existing cookie sessions with **no parallel JWT auth**.

### Client

- `siweClient()` from `better-auth/client/plugins` — maps `/siwe/nonce` POST.

**No third-party IdP** is introduced; SIWE is part of Better Auth.

## SIWE message format

- **Standard**: [EIP-4361](https://eips.ethereum.org/EIPS/eip-4361) text message.
- **Parser**: Better Auth `parseSiweMessage` — expects header `"{domain} wants you to sign in with your Ethereum account:"`, address line, statement, then fields: `URI`, `Version`, `Chain ID`, `Nonce`, `Issued At`, optional `Expiration Time` / `Not Before`.
- **Statement**: `TAPEHOST_WALLET_SIWE_STATEMENT` (default: `Sign in to Tapehost`).
- **Version**: `1`.
- **Domain**: Must normalize-equal plugin `options.domain` (host[:port], case-insensitive, no path).
- **URI**: App origin (e.g. `https://app.tapehost.cloud` or local dev URL).

### Chain ID configuration

| Source | Behavior |
|--------|----------|
| `TAPEHOST_WALLET_SIWE_CHAIN_IDS` | Comma-separated allowlist (e.g. `1952` or `1952,196`) |
| Default | `1952` (X Layer testnet, TapeOut) |
| Default for omitted client `chainId` | First entry in allowlist (`TAPEHOST_WALLET_SIWE_DEFAULT_CHAIN_ID`) |

Stage 1 must **reject** verify requests whose `chainId` is not in the allowlist (plugin only checks message chain matches body `chainId`, not Tapehost allowlist).

## Nonce lifecycle

| Property | Value |
|----------|--------|
| Generation | `getNonce()` — Stage 1: `crypto.randomBytes(TAPEHOST_WALLET_SIWE_NONCE_ENTROPY_BYTES)` → hex |
| Storage | `internalAdapter.createVerificationValue({ identifier: \`siwe:${walletAddress}:${chainId}\`, value: nonce, expiresAt })` |
| TTL | **900 seconds (15 minutes)** — hardcoded in Better Auth SIWE plugin 1.6.23 (not configurable without upstream change) |
| Single-use | `internalAdapter.consumeVerificationValue(identifier)` on verify; missing/expired → `UNAUTHORIZED_INVALID_OR_EXPIRED_NONCE` |
| Binding | Identifier includes checksum address + `chainId` from nonce request |

### Rate limiting (Stage 1)

Planned defaults (constants in `server/constants/wallet-auth.ts`):

| Route | Window | Max requests |
|-------|--------|----------------|
| Nonce | 60s | 10 / IP |
| Verify | 60s | 20 / IP |

Implementation: Express middleware or Better Auth `hooks.before` on SIWE paths — not active in Stage 0.

## Default organization for new wallet users

Better Auth SIWE creates users via `internalAdapter.createUser`, which uses **`createWithHooks`** and **does** run Tapehost `databaseHooks.user.create` in `server/lib/auth.ts` (same as email signup).

Existing hook behavior (unchanged in Stage 0):

- **Cloud or first admin** (`IS_CLOUD || !isAdminPresent`): transaction creating `organization` (“My Organization”), `member` role `owner`, `isDefault: true`.
- Session `before` hook attaches `activeOrganizationId` from default member.

Stage 1 must register the `siwe` plugin only when `TAPEHOST_WALLET_AUTH_ENABLED` is true, and verify org bootstrap in integration tests.

## Linking wallet to existing email users (same `user.id`)

Better Auth SIWE **lookup** is by `walletAddress` table (+ `account` siwe). If the address is new, it creates a **new** user — no automatic merge.

**Planned linking flow (Stage 4)**:

1. User is already logged in (email/social/session).
2. Client requests nonce for candidate address.
3. User signs SIWE message.
4. Server verifies signature, then **attaches** wallet to **current session user** (not SIWE plugin default signup):
   - Insert `walletAddress` + `account` (`siwe`) for `ctx.user.id`, or
   - Call Better Auth `linkSocialAccount`-style path if extended for siwe (TBD in Stage 4 — may require custom endpoint wrapping verify + `internalAdapter.linkAccount`).

**Never** change `user.id` on link. **Never** auto-merge two users by email guess.

## Email nullability and Better Auth 1.6.23

Current DB: `user.email` **NOT NULL UNIQUE** (`server/db/schema/user.ts`).

Better Auth SIWE with `anonymous: true` (recommended for Stage 1):

- Does **not** require email at verify.
- Still sets **`email` on create** to synthetic `${walletAddress}@${domain}` (or user-supplied unique email if provided and unused).

Implications:

| Goal | Stage 1 approach | Later migration |
|------|------------------|-----------------|
| Wallet login without user email | Synthetic email satisfies NOT NULL | Stage 3+ optionally nullable `email` + partial unique index |
| Optional profile email | Profile form updates `user.email`; must handle uniqueness | Same |
| UI shows identity | Show truncated address / ENS; treat synthetic `@` domain as “no email” in UI | Filter `emailDomainName` suffix |

**Unresolved for Stage 1**: Whether Tapehost hooks that assume “real” email (HubSpot, invitation match, deletion codes) should skip synthetic addresses — document in implementation checklist.

Better Auth `user.fields.name` maps to Tapehost `firstName` in `auth.ts`; SIWE `createUser` passes `name` — may default to wallet address until profile completion.

## Feature flag

| Flag | Layer | Default |
|------|-------|---------|
| `TAPEHOST_WALLET_AUTH_ENABLED` | API (`server/constants/wallet-auth.ts`) | **disabled** |
| `VITE_TAPEHOST_WALLET_AUTH_ENABLED` | Web dev-only fallback | **disabled** |

Public tRPC: `settings.isWalletAuthEnabled` — React hook `useWalletAuthEnabled()`.

Stage 0: flag does **not** register SIWE plugin or routes — **zero behavior change** when off.

## Environment variables (Stage 0+)

| Variable | Required | Default | Purpose |
|----------|----------|---------|---------|
| `TAPEHOST_WALLET_AUTH_ENABLED` | No | off | Master switch |
| `VITE_TAPEHOST_WALLET_AUTH_ENABLED` | No | off | Local UI experiments without API |
| `TAPEHOST_WALLET_SIWE_CHAIN_IDS` | No | `1952` | Allowlisted chain IDs |
| `TAPEHOST_WALLET_SIWE_STATEMENT` | No | `Sign in to Tapehost` | SIWE statement |
| `TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_*` | No | see constants | Stage 1 rate limits |
| `TAPEHOST_WALLET_AUTH_VERIFY_RATE_LIMIT_*` | No | see constants | Stage 1 rate limits |
| `BETTER_AUTH_URL` / `TAPEHOST_PUBLIC_URL` | Existing | — | SIWE `domain` + trusted origins |

No WalletConnect project ID until mobile wallet support is explicitly scoped.

## Duplicate code: `apps/tapehost-api/server` vs `packages/server`

See [docs/PACKAGES_SERVER_SYNC.md](../PACKAGES_SERVER_SYNC.md).

Stage 0 touched:

- `server/constants/wallet-auth.ts` (both trees)
- `server/constants/index.ts` (re-export)

## Out of scope (explicit)

- Smart accounts, ERC-4337, session keys
- TapeOut / DeWEB deployment auth changes
- `apps/tapehost-platform`
- Removing email/password
- DB migrations in Stage 0

## Unresolved Better Auth compatibility notes

1. **Nonce TTL**: 15 minutes fixed in plugin; Tapehost cannot shorten without fork or wrapper.
2. **Synthetic email**: Required row for NOT NULL until schema migration; UI/helpers must detect placeholder domains.
3. **First name mapping**: SIWE uses `name`; Tapehost maps Better Auth `name` → `firstName` — confirm `createUser` payload in Stage 1.
4. **Org hook + serverless**: Same as email; no change expected.
5. **Account linking**: No built-in “verify while logged in → attach wallet” in SIWE plugin; Stage 4 needs custom flow.
6. **`walletAddress` Drizzle table**: Generate via Better Auth CLI / manual migration — Stage 1.

## References

- Installed: `better-auth@1.6.23` → `dist/plugins/siwe/index.d.mts`, `index.mjs`
- Tapehost: `server/lib/auth.ts`, `server/api/trpc.ts`, audit wallet-first doc