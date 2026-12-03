---
description: Where Tapehost runs builds and publishes customer sites outside the API.
---

# Build workers

Your build runs on a dedicated **build worker**. It does not run inside the dashboard or the API.

## What the worker does

1. Clones your repository at the commit being deployed.
2. Runs your build and validates the output.
3. Publishes the output to DeWEB using your funded operator.

## Why it is separate

The Tapehost API stores accounts, projects, and deployment state. It hands each build to the worker over HTTP and does not run customer builds itself, so a long build cannot slow down the control plane.

## Next steps

- [Deployments](/deployments) — how work is queued and tracked
- [Going LIVE](/going-live) — connect a repo, fund the operator, and deploy