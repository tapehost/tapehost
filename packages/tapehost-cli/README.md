# @tapehost/cli

Command-line client for Tapehost static DeWEB deploys.

## Install

**npm (recommended)**

```bash
npm install -g @tapehost/cli
tapehost login
```

**curl installer (runs npm global install)**

```bash
curl -fsSL https://testnet.tapehost.com/cli/install.sh | bash
```

Requires **Node.js 22+**. Org context, `.tapehost/project.json`, and troubleshooting: see [docs/TAPEHOST_CLI.md](../../docs/TAPEHOST_CLI.md) in the monorepo.

## Publish (maintainers)

From the monorepo root:

```bash
pnpm cli:pack      # dry-run tarball
pnpm cli:publish   # build + npm publish (--access public)
```

Bump `version` in this `package.json` before publishing. When the bash installer changes, edit `scripts/install-cli.sh` and run `pnpm cli:sync-installer` (copies to `apps/tapehost-web/public/cli/install.sh` for production hosting).

**Publish build defaults** (optional): `TAPEHOST_CLI_DEFAULT_API_URL` and `TAPEHOST_CLI_DEFAULT_WEB_URL` at `pnpm cli:build` time override the baked testnet URLs in the npm bundle. Root `pnpm tapehost` uses `TAPEHOST_CLI_DEV=1` for localhost API/web.

### npm registry (first time)

**404 Not Found on `PUT @tapehost/cli`** — npm often returns 404 when the **`@tapehost` organization does not exist** or your user/token is not allowed to publish that scope (not when the package tarball is wrong).

1. Create the org: [npm → Add organization](https://www.npmjs.com/org/create) named **`tapehost`** (or join it if a teammate already created it). Scoped packages require an org or user that owns the `@tapehost` namespace.
2. Confirm access: `npm whoami` and open [npm scope settings](https://www.npmjs.com/settings/tapehost/packages) — your user should appear with publish rights.
3. Turn on **2FA** on your npm account (Profile → Account → “Two-factor authentication”) and choose **Authorization and writes** (not “auth only”) when publishing as a user with password login.
4. Authenticate: set `//registry.npmjs.org/:_authToken` to your granular **Publish** token (see npm token docs), or `npm login` if you use OTP.
5. Retry: `pnpm cli:publish`.

If the name **`tapehost` is taken** on npm by another org, pick another scope (e.g. `@tapeout/cli`) and rename `name` in `package.json` before publishing.

**CI / automation:** use a [granular access token](https://docs.npmjs.com/creating-and-viewing-access-tokens) with **Publish** on `@tapehost/cli`, or a classic automation token if your org policy allows it. Set `NPM_TOKEN` and run `npm publish --access public` from `packages/tapehost-cli` after `pnpm cli:build`.

If you see `403 … Two-factor authentication or granular access token with bypass 2fa enabled`, npm rejected the login session—not the package tarball (build and pack already succeeded).

## Docs

See [`docs/TAPEHOST_CLI.md`](../../docs/TAPEHOST_CLI.md) in the Tapehost repository.