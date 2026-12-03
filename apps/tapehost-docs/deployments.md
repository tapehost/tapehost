# Deployments

A deployment builds your repository at a commit and publishes the result to DeWEB.

## Auto deploy

Auto deploy is on by default for each project. When it is on:

- A push to the project's branch starts a deployment.
- A project can instead deploy when a tag is created, if you set its trigger to tag.

Turn auto deploy off in the project settings to deploy only when you ask.

## Skip a deployment

A push is skipped when its commit message contains any of these keywords:

- `[skip ci]`
- `[ci skip]`
- `[no ci]`
- `[skip actions]`
- `[actions skip]`

## Deploy by hand

Start a deployment from the dashboard, or run `tapehost deploy` with the [CLI](/cli).

## Progress

Each deployment moves through build, then publish. Builds run on a [build worker](/build-workers), not in the dashboard or API.
