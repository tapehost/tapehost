# Clean dev slate

Use this when you want an **empty database** and a **fresh testnet L2 parity stack** so operator publishing does not reuse legacy containers/tokens from an old DB or contract deployment. After redeploy, operator wallets need **mainnet-matched OKB** for first container (open + tapeout + transistor).

## 1. Reset and migrate database

```bash
pnpm db:reset    # empty local Postgres (requires Docker + Supabase CLI)
pnpm db:migrate  # full Drizzle migration history
```

Or run the partial automation:

```bash
pnpm dev:clean-slate   # db:reset + db:migrate, then prints harness / env steps
```

## 2. Point API at local Postgres

```bash
pnpm db:status
```

Set `DATABASE_URL` in `apps/tapehost-api/.env` from the DB URL (remove Neon URLs). Example:

```text
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55422/postgres
```

## 3. Redeploy testnet harness

Requires funded deployer key / RPC as you use today for testnet deploys:

```bash
go run ./apps/deweb-deployer/cmd/deweb-deployer deploy-testnet
```

Updates `apps/testnet-contracts/config/addresses.testnet.json`.

## 4. Rebuild publish binary (if Go changed)

```bash
pnpm build:go
```

## 5. Run the stack

```bash
pnpm stack:dev
```

Sign in → fresh operator wallet → deploy. Until the first successful publish, plans stay **new-per-deployment** (no stale reuse rows in DB).

## What this fixes / does not fix

- **Fixes**: stale operator reuse snapshots, mismatched token ownership vs new operator wallet, polluted queue rows tied to old harness addresses.
- **Does not fix**: same-commit redeploy dedup (separate feature). On-chain sites from an **old** harness remain on that harness until you migrate or ignore them.