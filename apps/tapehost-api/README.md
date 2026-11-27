# tapehost-api

Single Express backend for the TapeOut stack: HTTP entry in `src/`, shared server code in `server/` (auth, db, services, jobs).

- Dev: `pnpm dev` (port 4000) — loads `apps/tapehost-api/.env`
- `GET /health`
- `ALL /api/auth/*` — Better Auth from `server/lib/auth.ts`
- `/api/trpc` — stub until the app router is mounted

Set `BETTER_AUTH_URL=http://localhost:5173` for the Vite app. Use `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `TAPEHOST_RUNTIME=serverless` from your Tapehost env.