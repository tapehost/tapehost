# ADR 011: Org-first, serverless-only control plane

## Status

Accepted — supersedes [ADR 010](./010-account-project-centric.md).

## Context

Tapehost is a **serverless** product: Git or CLI → build worker → DeWEB publish. The Savvie stack (environments, servers, compose, managed DBs, Docker) is out of scope. Tenancy reverts to **(A) org-first**: every user gets a default organization at signup; the session always carries `activeOrganizationId`.

## Decision

- **Organizations required**: signup bootstraps a default org + owner member (skipped for invitation / SSO paths).
- **`project.organizationId` NOT NULL**; RBAC is org-scoped via membership.
- **Deploy unit**: `project` → `deployment.projectId` only; queue jobs use `applicationType: "project"`.
- **API surface**: minimal tRPC routers (user, org, project, deployment, git providers, operator wallet, CLI device, settings).
- **Web**: project-centric routes only; no environment/service tree.

## Consequences

- Personal “null org” projects and account-first sessions are removed.
- DB reset + migrations `0223`–`0224` enforce org and project FKs on deploys.
- Classic self-hosted Docker product is not supported in this repository.