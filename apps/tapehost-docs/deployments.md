---
description: Auto deploy on push, manual deploys, and skip keywords for Tapehost projects.
---

# Deployments

A deployment builds your project source and publishes the result to DeWEB. For GitHub projects that means a specific commit on the connected branch. For [AI Studio](/ai-studio) projects, **Publish** in Studio stages the sandbox and queues the same build-and-publish flow.

## Before you deploy

Your [operator must be funded](/going-live#operator-funding) with enough OKB to cover on-chain publish steps on the network you pick. The dashboard shows a warning when balance is low.

<TestnetOnly>

**Default network:** X Layer testnet (`operator-testnet-1952`). Testnet mirrors mainnet fees and publish steps.

</TestnetOnly>

<MainnetOnly>

**Mainnet deploys:** choose **X Layer Mainnet** in the network picker when you deploy, or use `tapehost deploy --prod` from the [CLI](/). Operator OKB must be on chain **196**.

</MainnetOnly>

## Auto deploy

Auto deploy is on by default. When it is enabled:

- A push to the project's branch starts a deployment.
- A project can deploy when a **tag** is created instead, if you set the trigger to tag.

Turn auto deploy off in project settings to deploy only when you ask.

## Skip a deployment

A push is skipped when the commit message contains any of these keywords:

- `[skip ci]`
- `[ci skip]`
- `[no ci]`
- `[skip actions]`
- `[actions skip]`

## Deploy manually

Start a deployment from the dashboard, run `tapehost deploy` with the [CLI](/), or use **Publish** in [AI Studio](/ai-studio).

## Progress

Each deployment moves through **build**, then **publish**. Builds run on a [build worker](/build-workers), not in the dashboard or API.

## Next steps

- [Tape viewer](/tape-viewer) — open a published site