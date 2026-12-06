---
description: Connect GitHub to Tapehost, fund your publishing wallet, and ship your first static site to DeWEB.
---

# Going LIVE

Tapehost builds a static site from your GitHub repository and publishes the output to DeWEB.

## Prerequisites

- A [Tapehost account](https://tapehost.com/register)
- For GitHub deploys: a repository that produces **static** assets when built (for example Vite, Next.js static export, or plain HTML), and permission to install the Tapehost GitHub app on that repository
- For [AI Studio](/ai-studio): no GitHub repo required—build in the browser and publish from Studio

## Steps

### 1. Sign in

Open the [dashboard](https://tapehost.com) and sign in. New accounts get an organization with owner access.

### 2. Install the GitHub app

In the dashboard, connect GitHub and install the Tapehost app on the repository you want to publish. The app needs read access to repository contents and metadata.

### 3. Create a project

Create a project from that repository and select the branch to deploy (often `main`). Auto deploy is on by default so pushes to the branch start a deployment.

### 4. Fund your operator {#operator-funding}

Publishing runs from your **operator** (publishing wallet). On-chain mint, open, and upload steps need OKB on X Layer testnet.

1. Open **Operator** in the dashboard (or go to [Operator](https://tapehost.com/operator)).
2. Send OKB to the address shown for your operator.
3. Confirm the balance meets the recommendation before you deploy. The dashboard warns you when funds are low.

### 5. Deploy

Push a commit to the branch, trigger a deploy from the dashboard, or use the [CLI](/). The build runs on a [build worker](/build-workers), then publish writes to DeWEB using your funded operator.

### 6. Open the site

From the deployment detail page, open the live URL or use the [Tape viewer](/tape-viewer) with the container address or `.tape` name.

::: tip Static output only
Tapehost publishes static files. If your framework needs server rendering at request time, export a static build (for example `next build` with static export) or use a static site generator.
:::

## Next steps

- [AI Studio](/ai-studio) — build without GitHub
- [Deployments](/deployments) — auto deploy, skip keywords, manual deploys
- [Organizations](/teams) — invite your team