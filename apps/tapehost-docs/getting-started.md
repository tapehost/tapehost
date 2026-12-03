# Publish a site

Tapehost builds a static site from a GitHub repository and publishes it to DeWEB on X Layer testnet.

## Steps

1. Sign in at [testnet.tapehost.com](https://testnet.tapehost.com).
2. Install the Tapehost GitHub app on the repository you want to publish. The app needs read access to repository contents and metadata only.
3. Create a project from that repository and choose the branch to deploy.
4. Deploy. Auto deploy is on by default, so a push to the branch starts a deployment. You can also deploy by hand from the dashboard or with the [CLI](/cli).
5. Open the published site from the deployment, or through the [Tape viewer](/tape-viewer).

## What can be published

Static output only. Tapehost runs your build on a [build worker](/build-workers) and publishes the files it produces.

## Next

- [Deployments](/deployments)
- [Previews](/previews)
- [Domains](/domains)
