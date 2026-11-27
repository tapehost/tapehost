# ADR 013 — Stage 13: Deployment gas estimation and preflight funding warning

## Status

Accepted (Stage 13 implementation).

## Context

Static DeWEB publishes issue many operator-funded transactions (mint, open, chunked `putFile`, optional `setFallback`). Customers need deployment-specific cost visibility and a warning when OKB balance is at or below a conservative recommendation before enqueue and again immediately before the first publish transaction.

## Decision

### Transaction plan

`buildDeploymentGasPlan` derives a per-deployment plan from:

- `containerPolicy` from `resolveOperatorPublishPlan` (`new-per-deployment` vs `reuse-existing`).
- Artifact file sizes (manifest when available; otherwise last successful deployment manifest or a small inferred placeholder for dashboard preflight only).
- Chunked uploads for **new** sites use `DEPLOYMENT_GAS_CHUNK_BYTES` (24_000), aligned with `TestnetHarnessChunkBytes` in deweb-deployer.
- Redeploy paths count one `putFile` transaction per file (operator-delegated publisher) plus optional `setFallback`.

### Gas estimation

- Gas units use conservative **profiles** per operation in `packages/server/src/constants/deployment-gas.ts` (not a single fixed tx count).
- Cost = `totalGasUnits * gasPrice` (bigint throughout).
- Live `gasPrice` from the Tapekit public client on the operator chain (default X Layer testnet 1952).
- **Recommended balance** = estimated minimum × multiplier from `TAPEHOST_OPERATOR_DEPLOY_GAS_RECOMMEND_MULTIPLIER_BPS` (default **20000** = 2×).
- RPC failure → `status: "unavailable"`; no fabricated wei amounts.
- `estimateDigest` hashes plan + gas price + chain for acknowledgement binding.

### Preflight surfaces

1. **Dashboard** — `deploymentGas.preflight` before deploy/redeploy; modal when `balance ≤ recommended`.
2. **API enqueue** — `validateDeploymentGasEnqueue` for static serverless deploy/redeploy (requires ack when recommended threshold breached).
3. **Pre-submit** — `assertDeploymentGasBeforePublish` after build with actual `manifest.json`; refreshes balance and fees; re-checks digest when proceeding despite low balance.

### Recording

`deployment_publish_gas` rows for phases `preflight`, `pre_submit`, `completed`, `failed_partial` (migration `0215`).

## Test results (automated)

- `packages/server` — plan chunking, redeploy omitting mint/open, 2× multiplier (`deployment-gas-preflight.test.ts`).
- `packages/server` — enqueue validation matrix (`validate-deployment-gas-enqueue.test.ts`).
- `tapehost-web` — ack / block helpers (`static-deploy-gas-preflight.test.ts`).

## Limitations

- Dashboard preflight before build may use **prior** manifest or inferred sizes; post-build `assertDeploymentGasBeforePublish` uses real artifacts — digest may change and require re-confirmation.
- Profiles are not full sequential `eth_estimateGas` simulation across state-changing txs.
- Actual gas wei per tx is not yet returned from deweb-deployer; outcomes record tx hashes and `partialFailure` when present.
- Webhook/github auto-deploy paths do not yet run the dashboard modal (server enqueue rules still apply when using authenticated deploy APIs).

## Safety margin calibration

Store preflight/pre_submit/completed rows for offline comparison of `estimatedMinWei` vs future on-chain reconciliation. Do not lower the default 2× multiplier from a small sample (per product requirement).