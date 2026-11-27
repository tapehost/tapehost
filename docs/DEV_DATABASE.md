# Local database (Supabase CLI + Drizzle)

Tapehost uses **Postgres** with **Drizzle** as the schema source of truth. The Supabase CLI runs **only** the local Postgres Docker stack — not Supabase Auth, RLS, or `supabase/migrations`.

## Prerequisites

- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)
- Docker

## Lifecycle scripts (repo root)

| Script | Purpose |
|--------|---------|
| `pnpm db:start` | Start local Supabase (Postgres on **55422**) |
| `pnpm db:stop` | Stop containers |
| `pnpm db:reset` | Wipe local data volume |
| `pnpm db:status` | Print connection strings for `.env` |
| `pnpm db:migrate` | Apply Drizzle SQL in `apps/tapehost-api/drizzle/` |
| `pnpm db:push` | `drizzle-kit push` (dev schema drift) |

## `DATABASE_URL`

**Local** (default in `apps/tapehost-api/.env.example`):

```text
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55422/postgres
```

No SSL for `127.0.0.1` / `localhost` (see `server/db/postgres-connect.ts`).

**Hosted Supabase** (later):

- **Runtime** (`DATABASE_URL`): transaction pooler (port 6543, `?pgbouncer=true` when required).
- **DDL** (`DRIZZLE_DATABASE_URL` or auto-resolve in `drizzle-url.ts`): direct `db.<project-ref>.supabase.co:5432`.

**Neon**: still supported; pooler hostnames are resolved to direct endpoints for drizzle-kit where applicable.

## Ports

Configured in `supabase/config.toml` (**55421** API, **55422** DB) to avoid clashing with other local Supabase projects (e.g. paidaid on 5532x).