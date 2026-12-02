# Tapehost Studio (embedded, no production sidecar)

Studio UI ships as **static assets on tapehost-web** (`/studio/*`). Studio HTTP API runs **inside tapehost-api** at `/api/studio/*` (not a separate service).

## Architecture

| Piece | Location |
|-------|----------|
| Dashboard shell | `tapehost-web` `/studio` — embeds `StudioWorkspace` (no iframe) |
| Studio UI (prod) | Bundled with `tapehost-web` Vite build (`tapehost-studio` sources + CSS) |
| Studio UI (dev) | Same Vite app; optional `tapehost-studio` `next dev` on `:3001` for standalone |
| Studio API | `tapehost-api/server/studio/handlers/*` mounted at `/api/studio/*` via `register-studio-routes.ts` |
| Quota / publish | `builder.*` tRPC + `POST /internal/studio/consume-generation` |

## Local dev

```bash
pnpm stack:dev
```

- UI: `http://localhost:5173/studio` (Studio workspace in dashboard)
- API: browser calls `/api/studio/*` → Vite `/api` → API `:4000` (in-process handlers)

## Production build (web)

```bash
pnpm --filter tapehost-web build
```

Optional legacy static export: `pnpm --filter tapehost-studio build:static` then `node apps/tapehost-web/scripts/copy-studio-static.mjs`.
API deploy runs normal `tapehost-api` build (esbuild bundles studio route code).

## Env

### `apps/tapehost-studio/.env.local`

- `NEXT_PUBLIC_TAPEHOST_STUDIO_API_PREFIX=/api/studio`
- `OPENROUTER_API_KEY`, `SANDBOX_PROVIDER`, Vercel/E2B sandbox tokens
- `TAPEHOST_API_URL` — for standalone `next dev` on `:3001`
- `TAPEHOST_STUDIO_INTERNAL_TOKEN`, `TAPEHOST_STUDIO_ORGANIZATION_ID`

### `apps/tapehost-api`

- `TAPEHOST_STUDIO_INTERNAL_TOKEN`
- `OPENROUTER_API_KEY` (optional; studio handlers read env at runtime)
- `TAPEHOST_STUDIO_SKIP_AUTH=1` — local only, disables session gate on `/api/studio`

## Auth

`/api/studio/*` requires a valid Tapehost session (same cookies as the dashboard). Internal quota consume stays on `/internal/studio/consume-generation`.

## Flow

1. Dashboard → `StudioWorkspace` component (same origin, shared session).
2. Generate → `/api/studio/generate-ai-code-stream` on tapehost-api.
3. Publish → `onPublish` → `builder.publish` → GitHub + deployment queue.