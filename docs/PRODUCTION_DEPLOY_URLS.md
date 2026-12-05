# Production URLs (post-merge checklist)

Canonical hostnames: [`config/tapehost-production-origins.json`](../config/tapehost-production-origins.json). App code mirrors those strings in CLI `production-origins.ts`, `tapehost-public-links.ts`, and `tapehost-public-urls.ts` (API/server).

After merging URL changes:

## Vercel domains

| Project | Production domain |
|---------|-------------------|
| tapehost-web | `tapehost.com` |
| tapehost-api | `api.tapehost.com` |
| tapehost-browser | `browser.tapehost.com` |
| tapehost-docs | `docs.tapehost.com` |

Remove legacy testnet hostname aliases from Vercel (no redirects).

## Env (`.env.deploy.local` → sync scripts)

```bash
TAPEHOST_PUBLIC_URL=https://tapehost.com
BETTER_AUTH_URL=https://tapehost.com
TAPEHOST_API_URL=https://api.tapehost.com
TAPEHOST_TAPE_LINK_BASE=https://browser.tapehost.com
```

```bash
./scripts/vercel-env-sync-api.sh
./scripts/vercel-env-sync-web.sh
```

Redeploy all four Vercel projects.

## OAuth / GitHub App

- `{TAPEHOST_PUBLIC_URL}/api/auth/callback/github`
- `{TAPEHOST_PUBLIC_URL}/api/auth/callback/google`
- GitHub App setup URL and webhooks on `https://tapehost.com`

## Workers

`TAPEHOST_API_URL=https://api.tapehost.com` on deployment-worker and build-service.

## CLI (npm)

Bump `packages/tapehost-cli/package.json` version, then `pnpm cli:publish`.

## Smoke

- `https://tapehost.com/health`
- Sign-in on `https://tapehost.com`
- Publish → link opens `https://browser.tapehost.com/...`
- `curl -fsSL https://tapehost.com/cli/install.sh | bash`