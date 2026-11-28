# Vercel Git autodeploy (tapehost-api + tapehost-web)

Monorepo: one GitHub repo, **two Vercel projects** with different root directories.

| Project | Root directory (Vercel dashboard) | Production branch |
|---------|-----------------------------------|-------------------|
| `tapehost-api` | `apps/tapehost-api` | `main` |
| `tapehost-web` | `apps/tapehost-web` | `main` |

## One-time: connect GitHub to Vercel

1. Log in as **tapehost45-1957** at [vercel.com](https://vercel.com).
2. **Team settings → Authentication** → connect **GitHub**.

**Accounts (this setup):**

| Service | Account |
|---------|---------|
| Vercel team | **tapehost45** (`tapehost45-1957`) — tapehost45@gmail.com |
| GitHub repo | **`tapehost/tapehost`** — GitHub user **`tapehost`** (your personal GitHub) |

Vercel and GitHub emails do **not** need to match. They **do** need a shared **GitHub identity**:

- On **tapehost45’s Vercel team**, the **GitHub Login Connection** must be the GitHub user that can read **`tapehost/tapehost`** — usually link **`tapehost`** (repo owner), **or** link another GitHub user and add that user as a **collaborator** on the private repo.

### Private repo `tapehost/tapehost` (required)

If CLI says *"you have access to the repository if it's private"*:

1. Open [github.com/apps/vercel](https://github.com/apps/vercel) → **Configure**.
2. Under **Organization access**, grant **tapehost** (not only your user).
3. **Repository access** → **All repositories** or explicitly **`tapehost/tapehost`**.
4. Save, then retry `vercel git connect` or connect in the Vercel project **Settings → Git** UI.

Dashboard connect (often easier for monorepos): **tapehost-api** → Settings → Git → **tapehost/tapehost**, root **`apps/tapehost-api`**, production branch **`main`**. Repeat for **tapehost-web** with root **`apps/tapehost-web`**.
3. Repo **`tapehost/tapehost`** — `origin` → `https://github.com/tapehost/tapehost.git`.
4. For each project under **Settings → General → Root Directory**: set **`apps/tapehost-api`** or **`apps/tapehost-web`** (required for monorepo Git builds).

Per project: **Settings → Git** → Connect repository → select **`tapehost/tapehost`**, set root directory as above, enable **Production Deployments** on push to `main`.

CLI (after GitHub is connected to the Vercel team):

```bash
printf 'y\n' | vercel git connect https://github.com/tapehost/tapehost.git --cwd apps/tapehost-api
printf 'y\n' | vercel git connect https://github.com/tapehost/tapehost.git --cwd apps/tapehost-web
```

## Stable API URL for web rewrites

Web `vercel.json` proxies `/api/*` to **`https://tapehost-api.vercel.app`**.

On project **tapehost-api**: **Settings → Domains** → add **`tapehost-api.vercel.app`** (or the team default production URL) so rewrites stay valid after Git deploys.

After custom DNS: point `api.testnet.tapehost.com` at the API project and update web rewrites to that host.

## Env vars

Production secrets live on **tapehost-api** only (synced via `scripts/vercel-env-sync-api.sh`). Redeploy after changing env.

**tapehost-web**: client `VITE_*` only if needed; no database secrets.

## Cron (not Vercel Cron)

Use host **crontab** — see `scripts/crontab-tick.example`.

## Push → deploy

**Hobby + split identities:** direct `git push origin main` from a machine logged in as a GitHub user *other than* the user linked on the Vercel team may **not** start a production build. Use the PR workflow instead: your account pushes a branch and opens a PR; user **`tapehost`** merges on GitHub. See [`vercel-pr-deploy-workflow.md`](vercel-pr-deploy-workflow.md).

After `tapehost` merges to `main`, Vercel Git should build both projects (when paths under each root change — `ignoreCommand` in each `vercel.json`).

Optional bypass: Vercel **Deploy Hooks** + GitHub Actions on `push` to `main` (same doc).