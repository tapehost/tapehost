---
description: Auto deploy on push, manual deploys, and skip keywords for Tapehost projects.
---

# Deployments

A deployment builds your repository at a specific commit and publishes the result to DeWEB.

## Before you deploy

Your [operator must be funded](/going-live#operator-funding) with enough OKB to cover on-chain publish steps. The dashboard shows a warning when balance is low.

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

Start a deployment from the dashboard, or run `tapehost deploy` with the [CLI](/).

## Progress

Each deployment moves through **build**, then **publish**. Builds run on a [build worker](/build-workers), not in the dashboard or API.

## Next steps

- [Previews](/previews) — deploy pull requests
- [Tape viewer](/tape-viewer) — open a published site