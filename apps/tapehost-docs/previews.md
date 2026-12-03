# Previews

Preview deployments build a pull request so you can review it before it merges.

## When a preview is created

With preview deployments enabled on a project, a preview deploys for pull requests that target the project's branch. It is created when the pull request is opened, updated, reopened, or labeled.

## When it is removed

A preview is removed when its pull request is closed.

## Who can trigger one

By default, a preview deploys only when the pull request author has write access to the repository. Pull requests from anyone else are blocked, and Tapehost comments on the pull request to say so.

You can change this per project with the collaborator permissions setting.
