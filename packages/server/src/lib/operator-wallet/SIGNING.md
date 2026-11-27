# Operator wallet signing (Stage 3)

## Security boundary

- **Control plane only** (`tapehost-api`): decrypts operator keys inside `OperatorWalletManager.signLegacyTransactionForWallet`.
- **Internal HTTP**: `POST /internal/operator-signing/sign` with bearer `TAPEHOST_OPERATOR_SIGNING_TOKEN` (falls back to `DEPLOYMENT_WORKER_TOKEN`).
- **No** tRPC or customer-facing route returns private keys, ciphertext, or raw signing authority.
- **Untrusted build workers** must not receive decrypted keys; they may submit structured signing requests after publishing job claim.

## Memory limitations

Node.js and V8 do not guarantee secure erasure of key material after signing. Key bytes exist briefly as strings/`Buffer`s during decrypt/sign. Do not write keys to disk. Go workers (if added later) cannot rely on GC for zeroization either.

## Publishing integration

Stage 3 stops at the signing API. Wiring `deployment-worker` → `operator-signing` instead of shared `TAPEHOST_TESTNET_PRIVATE_KEY` is a follow-on change to the publish path.