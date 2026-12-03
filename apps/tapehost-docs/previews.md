---
description: Preview deployments for pull requests before they merge to your production branch.
---

# Previews

Preview deployments build a pull request so you can review changes before merge.

## When a preview is created

With preview deployments enabled on a project, a preview runs for pull requests that target the project's branch. It is created when the pull request is opened, updated, reopened, or labeled.

## When it is removed

A preview is removed when its pull request is closed.

## Who can trigger one

By default, a preview deploys only when the pull request author has write access to the repository. Pull requests from outside collaborators may be blocked; Tapehost can comment on the pull request when that happens.

You can change collaborator permissions per project.

## Next steps

- [Deployments](/deployments) — production branch deploys
- [Going LIVE](/going-live) — enable previews on a new project