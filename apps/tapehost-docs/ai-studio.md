---
description: Build static sites in Tapehost AI Studio with chat, sandbox preview, and DeWEB publishes.
---

# AI Studio

**AI Studio** is Tapehost's in-browser builder. Describe a static site in chat, iterate against a live preview in a hosted sandbox, then **Publish** to DeWEB on the same deployment pipeline as the [CLI](/) and GitHub projects.

Studio projects are not tied to a Git repository. They belong to your active **organization** like any other project.

## Prerequisites

- A [Tapehost account](https://tapehost.com/register) with an active organization
- A funded [operator](/going-live#operator-funding) with enough OKB for publish steps (same requirement as other deploys)

## Open Studio

1. Sign in to the [dashboard](https://tapehost.com).
2. Open **Studio** in the sidebar (`/studio`).
3. Create a **project** (or pick an existing one from the Studio tree).
4. Start a **chat** within that project.

Each project can have multiple chats so you can explore different directions without losing history.

## Build in chat

1. Describe what you want—a landing page, portfolio, marketing site, and so on.
2. Tapehost runs generation and applies file changes in your project's sandbox.
3. Use the **preview** pane to see the site as you iterate.
4. Send follow-up messages to refine copy, layout, or styling.

The sandbox is created and kept alive while you work in Studio. If it stops, Studio restarts it when you continue building.

::: tip Static output
Tapehost publishes **static** sites. Studio targets the same static build output as repo-based projects. Server-only patterns (SSR at request time) are not supported for publish.
:::

## Publish

When you are ready to ship:

1. Open the Studio project you want to release.
2. Choose **Publish** (and confirm operator / network options if prompted).
3. Tapehost exports the sandbox source, queues a deployment, and runs **build** then **publish** on a [build worker](/build-workers).

Track progress from **Deployments** in the dashboard. Published Studio projects show **Source: Studio** on the project page; you can **Open in Studio** to keep editing and publish again.

## After publish

- Open the live URL from the deployment detail page.
- Use the [Tape viewer](/tape-viewer) with the container address or `.tape` name.
- Attach a [custom domain](/domains) when your project supports it.

## Studio vs GitHub

| | **GitHub project** | **AI Studio** |
|---|---|---|
| Source | Repository branch | Sandbox files from chat |
| Deploy trigger | Push (auto) or manual / CLI | **Publish** in Studio |
| Local setup | Optional (CLI) | None |

You can use both in the same organization—for example a marketing site from Studio and product docs from a GitHub repo.

## Next steps

- [Going LIVE](/going-live) — operator funding and first deploy concepts
- [Deployments](/deployments) — build and publish stages
- [Organizations](/teams) — invite teammates to the same Studio projects