# We Sang

Links hub for the We Sang music project. Cloudflare Workers + React + Vite.

## Layout

- `/` — app (Worker in `worker/`, site in `src/`)
- `admin/` — admin app + Worker at admin.wesang.workers.dev (behind Cloudflare Access)
- `packages/ui` — `@wesang/ui` design system (DTCG tokens → CSS variables via Style Dictionary, React Aria components)
- `packages/shared` — `@wesang/shared` data contract and validation
- `migrations/` — D1 schema, shared by both Workers

## Requirements

Node 24 LTS (`.nvmrc`): run `nvm use` before working.

## Scripts

- `npm run dev` — build tokens, start Vite dev server (Worker runs in workerd)
- `npm run build` — build tokens, typecheck app + ui, build
- `npm run tokens` — rebuild `packages/ui/dist/tokens.css`
- `npm run lint` — Oxlint
- `npm run deploy` — build and `wrangler deploy` (manual; normally not needed)

## Admin locally

1. `admin/.dev.vars`: `DEV_ADMIN_EMAIL=you@example.com` (bypasses Access on localhost only).
2. Start the public app first (`npm run dev`), then the admin (`npm run dev -w @wesang/admin`, port 5174). Both share the local D1 state; starting them at the same moment can hit a SQLite lock.

## Deploy

Workers Builds deploys every push to `main`: the public site to https://hi.wesang.workers.dev and the admin to https://admin.wesang.workers.dev (watch paths keep each build to its own changes). Other branches get Preview URLs. Schema changes: run `npm run db:migrate:remote` before pushing. The page footer shows the commit SHA of the build you are looking at.
