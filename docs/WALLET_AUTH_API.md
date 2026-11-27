# Wallet authentication API (Stage 1)

Enabled only when `TAPEHOST_WALLET_AUTH_ENABLED=true` at API process start. Routes are served under the existing Better Auth mount: `/api/auth/*`.

## POST `/api/auth/wallet/challenge`

**Headers:** `Origin` must match a trusted Tapehost origin (same rules as Better Auth).

**Body:**

```json
{
  "walletAddress": "0x…",
  "chainId": 1952
}
```

`chainId` is optional; defaults to the first entry in `TAPEHOST_WALLET_SIWE_CHAIN_IDS` (default `1952`).

**Response (200):**

```json
{
  "challengeId": "<nanoid>",
  "message": "<EIP-4361 text>",
  "chainId": 1952,
  "expiresAt": "<ISO-8601>"
}
```

Challenge TTL defaults to **600 seconds** (`TAPEHOST_WALLET_CHALLENGE_TTL_SEC`).

## POST `/api/auth/wallet/verify`

**Headers:** `Origin` required (trusted).

**Body:**

```json
{
  "challengeId": "<from challenge>",
  "message": "<exact message from challenge>",
  "signature": "0x…"
}
```

**Response (200):** Sets standard Better Auth session cookie (`setSessionCookie`).

```json
{
  "success": true,
  "token": "<session token>",
  "userId": "<nanoid>",
  "walletAddress": "0x…",
  "chainId": 1952
}
```

**Session creation:** `internalAdapter.createSession(userId)` + `setSessionCookie` (Better Auth 1.6.23, same as passkey auth).

## POST `/api/auth/wallet/link/challenge` (Stage 4)

Requires an existing Better Auth session cookie. Body matches login challenge. Challenges are stored with `purpose: link` and `link_user_id`.

## POST `/api/auth/wallet/link/verify` (Stage 4)

Requires session. Body matches login verify. On success: creates `siwe` `account` row for **current user** and sets `primary_wallet_address` (no new `user.id`, no session rotation).

## Identity

- Provider: `siwe` on `account` (`accountId` = `{checksummedAddress}:{chainId}`).
- `user.primary_wallet_address` set on first wallet signup (lowercase).
- New users: synthetic email `{address}@wallet.tapehost` (satisfies NOT NULL); `internalAdapter.createUser` runs Tapehost org bootstrap hooks.
- Existing wallet: login only; no email merge, no wallet overwrite.
- Linked legacy user (Stage 4): same `user.id`; wallet attached via `account` + `primary_wallet_address`.