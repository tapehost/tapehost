# DeWEB publish & Tape URL persistence

`snapshot.ts` normalizes `deployment.dewebPublish` JSON (schema v2). Worker results are serialized via `dewebPublishSnapshotFromWorker`.

**Network:** use `profile` / `networkProfile` (e.g. `operator-testnet-1952`), not chain ID alone. Fork profiles never report `tapeUrlReady`.

**API:** `buildDeploymentTapeAccess` produces customer-facing fields (tape name, URLs, binding status) without operator signing data.

**Binding retry:** `bindingRetryAvailable` when `websitePublished` and `bindingStatus` is `binding_failed` or `skipped`.