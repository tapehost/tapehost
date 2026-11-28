# Vercel deploys when `main` is updated by the linked GitHub user

## The problem

| Account | Role |
|---------|------|
| **tapehost45-1957** | Vercel (Hobby) — owns the projects |
| **`tapehost`** on GitHub | Owns **`tapehost/tapehost`** |
| Your day-to-day GitHub user | Commits from your machine / Cursor |

On **Hobby**, Git-triggered production deploys are reliable when the **GitHub user connected to the Vercel team** is the one whose activity updates **`main`** (merge or push). Pushing **`main` directly** with a *different* GitHub identity (or a local `git config` that does not match the Vercel GitHub app install) often yields **no build** or stuck **UNKNOWN** deployments.

You do **not** need every commit on a branch to be authored as `tapehost`. You need **`tapehost` to land the merge on `main`**.

## Recommended workflow (PR → merge as `tapehost`)

```mermaid
flowchart LR
  A[Your account: branch + push + open PR] --> B[Review / CI optional]
  B --> C[tapehost account: Merge PR on GitHub]
  C --> D[Push to main]
  D --> E[Vercel Git builds api + web]
```

### One-time setup

1. **Vercel team** (**tapehost45-1957**) → **Settings → Authentication** → GitHub login must be user **`tapehost`** (or whichever user owns the repo and installed [github.com/apps/vercel](https://github.com/apps/vercel) on **`tapehost/tapehost`**).
2. **`tapehost/tapehost`** → add your personal GitHub user as **collaborator** (Write).
3. **Branch protection on `main`** (recommended):
   - Require pull request before merging
   - Restrict who can push to `main` → **`tapehost` only**
   - Your account still pushes **feature branches**
4. **Vercel project root directories** (already required for the monorepo):
   - `tapehost-api` → `apps/tapehost-api`
   - `tapehost-web` → `apps/tapehost-web`

### Day-to-day (you / agent on your machine)

```bash
git checkout -b deploy/serverless-$(date +%Y%m%d)
# ... commits with your normal git user.name / user.email ...
git push -u origin HEAD
gh pr create --base main --title "…" --body "…"
```

Do **not** `git push origin main` from this machine unless you are authenticated to GitHub **as `tapehost`**.

**Agent rule:** Never commit or push directly to `main`. Always `git checkout -b fix/...`, push the branch, `gh pr create`, then `gh auth switch -u tapehost` and `gh pr merge`.

### Merge (must be **`tapehost`**)

In a browser, log into **github.com as `tapehost`**, open the PR, merge (squash, merge commit, or rebase — all emit a **`push` to `main`** and should trigger Vercel).

CLI equivalent (only when `gh auth login` is the **`tapehost`** profile):

```bash
gh auth switch   # select tapehost
gh pr merge <number> --merge   # or --squash
```

After merge, check **Vercel → tapehost-api / tapehost-web → Deployments** (production, building → ready).

### “Ignored Build Step” / deployment canceled

In each project’s **Ignored Build Step**, Vercel **skips** the deploy when the command exits **0**. We previously used `git diff --quiet HEAD^ HEAD .` from the app root: a merge that only changed `plan.md` or `scripts/` had **no diff under `apps/tapehost-api`**, so the build was **canceled** even though production had never built successfully with the fixed root directory. **`ignoreCommand` was removed** so every `main` deploy runs a full build.

### Squash vs merge commit

- **Squash and merge**: one new commit on `main`; **author** on GitHub may still show the PR opener; Vercel cares about the **webhook `push` on `main`**, not local `git config` on feature branches.
- **Create a merge commit**: same for Vercel — a push to `main` after merge by `tapehost`.

If deploys still do not fire after **`tapehost` merges**, use the fallback below (deploy hooks).

## Fallback: Deploy Hooks (any pusher on `main`)

Bypasses “who merged” quirks: any successful update to `main` can call a hook.

1. Vercel → **tapehost-api** → **Settings → Git → Deploy Hooks** → create hook for branch **`main`** → copy URL → GitHub repo **Secrets** → `VERCEL_DEPLOY_HOOK_API`.
2. Repeat for **tapehost-web** → `VERCEL_DEPLOY_HOOK_WEB`.
3. Add workflow (optional): `.github/workflows/vercel-deploy-hooks.yml` — on `push` to `main`, `curl` both hooks.

Hooks use the **Vercel project’s** linked repo ref; they do not need Hobby Pro or a second Vercel member.

## Local git (optional)

Keep your normal identity for feature work:

```bash
git config user.name "Your Name"
git config user.email "you@personal.example"
```

Only use **`tapehost`** credentials when you intentionally push or merge to **`main`** (usually you won’t — merge in the GitHub UI as `tapehost` instead).

## Agent / Cursor note

Automated **`git push origin main`** from the dev machine should stop after this policy is in place. The agent should:

1. Commit on a branch
2. Push the branch
3. Open a PR (`gh pr create`)
4. Ask you to **merge as `tapehost`** (one click), or use deploy hooks if configured

## Checklist after merge

```bash
curl -fsS https://tapehost-api-tapehost45-1957.vercel.app/health
curl -fsS -o /dev/null -w '%{http_code}\n' https://tapehost-web-tapehost45-1957.vercel.app/
```

Update `TAPEHOST_API_URL` / `BETTER_AUTH_URL` / `TAPEHOST_PUBLIC_URL` on the API project once production URLs or custom domains are final.