# We Sang

Links hub for the We Sang music project. Cloudflare Workers + React + Vite.

## Layout

- `/` — app (Worker in `worker/`, site in `src/`)
- `admin/` — admin app + Worker at admin.wesang.workers.dev (behind Cloudflare Access)
- `packages/ui` — `@wesang/ui` design system (DTCG tokens → CSS variables via Style Dictionary, React Aria components); Storybook catalogue at https://ui.wesang.workers.dev
- `packages/shared` — `@wesang/shared` data contract and validation
- `migrations/` — D1 schema, shared by both Workers

## First run

```sh
nvm use                      # Node 24 LTS (.nvmrc)
npm ci
npm run db:migrate:local     # local D1 schema
npm run db:seed:local        # local test data
npm run dev                  # public site
```

## Scripts

- `npm run dev` — build tokens, start Vite dev server (Worker runs in workerd)
- `npm run build` — build tokens, typecheck app + ui, build
- `npm run tokens` — rebuild `packages/ui/dist/tokens.css`
- `npm run lint` — Oxlint (whole repo)
- `npm run db:migrate:local` / `db:migrate:remote` — apply `migrations/` to local / production D1
- `npm run db:seed:local` — reset local test data (`db/seed.sql`)
- `npm run dev -w @wesang/admin` / `npm run build -w @wesang/admin` — the admin app
- `npm run storybook -w @wesang/ui` — design system catalogue on http://localhost:6006 (`build-storybook` for the static build)
- `npm run deploy` — build and `wrangler deploy` (manual; normally Workers Builds deploys)

## Admin locally

1. `admin/.dev.vars`: `DEV_ADMIN_EMAIL=you@example.com` (bypasses Access on localhost only).
2. Start the public app first (`npm run dev`), then the admin (`npm run dev -w @wesang/admin`, port 5174). Both share the local D1 state; starting them at the same moment can hit a SQLite lock.

## Deploy

Workers Builds deploys every push to `main`: the public site to https://hi.wesang.workers.dev and the admin to https://admin.wesang.workers.dev, the Storybook to https://ui.wesang.workers.dev (watch paths keep each build to its own changes). Other branches get Preview URLs. Schema changes: run `npm run db:migrate:remote` before pushing. The page footer shows the commit SHA of the build you are looking at.
