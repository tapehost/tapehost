# ADR 010: Account-first, project-centric deploys

## Status

**Superseded** by [ADR 011](./011-org-first-serverless-only.md) (org-first tenancy).

Originally accepted — hard cut (DB reset). No legacy `environment` / `application` deploy path.

## Context

Tapehost is serverless-first (Git/CLI → build worker → DeWEB). Personal **accounts** own projects; **organizations** are optional for sharing and RBAC.

## Decision

- **`user`** is the account. Signup does **not** create an organization.
- **`project`** is the deployable unit: source, build config, and env vars live on `project`.
- **`deployment`** references **`projectId`** (not `applicationId` for new deploys).
- **`project.ownerUserId`** is required; **`project.organizationId`** is optional (`NULL` = personal).
- Product surface: **project → deployments** (no env/services tree in v1).
- Compose, managed DBs, Docker-on-server: **deferred** (tables may remain but unused).

## Consequences

- Session may have no `activeOrganizationId` for personal work.
- API keys, Git, CLI, gas preflight use **`projectId`**.
- Orgs: invite → member; org-scoped projects set `organizationId` on create.