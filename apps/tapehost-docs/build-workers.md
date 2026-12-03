# Build workers

Your build runs on a separate worker. It does not run in the dashboard or the API.

## What the worker does

1. Clones your repository at the commit being deployed.
2. Runs your build and validates the output.
3. Publishes the output to DeWEB.

## Why it is separate

The Tapehost API owns accounts, projects, and deployment state. It hands each build to the worker over HTTP and does not run customer builds itself, so a heavy build cannot slow down the dashboard.
