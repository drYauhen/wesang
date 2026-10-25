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
- `npm run lint` — Oxlint (TS / React) and Stylelint (CSS: classes only, no tag or id selectors)
- `npm run db:migrate:local` / `db:migrate:remote` — apply `migrations/` to local / production D1
- `npm run db:seed:local` — reset local test data (`db/seed.sql`)
- `npm run dev -w @wesang/admin` / `npm run build -w @wesang/admin` — the admin app
- `npm run storybook -w @wesang/ui` — design system catalogue on http://localhost:6006 (`build-storybook` for the static build)
- `npm run deploy` — build and `wrangler deploy` (manual; normally Workers Builds deploys)

## Admin locally

1. `admin/.dev.vars`: `DEV_ADMIN_EMAIL=you@example.com` (bypasses Access on localhost only).
2. Start the public app first (`npm run dev`), then the admin (`npm run dev -w @wesang/admin`, port 5174). Both share the local D1 state; starting them at the same moment can hit a SQLite lock.

## YouTube API key (optional)

"Fill from link" takes titles and covers from oEmbed without any key, but YouTube descriptions and publish dates need the YouTube Data API v3 (free, 10 000 units a day; one lookup = 1 unit).

1. https://console.cloud.google.com/ → create a project (e.g. `wesang`).
2. *APIs & Services → Library* → **YouTube Data API v3** → **Enable**.
3. *APIs & Services → Credentials* → **Create credentials → API key**. Edit it: *API restrictions* → **Restrict key** → only YouTube Data API v3. (No application restriction: the call comes from Cloudflare servers.)
4. Give it to the admin Worker as a secret — never in code or chat:
   - `cd admin && npx wrangler secret put YOUTUBE_API_KEY` and paste the key at the prompt, **or**
   - dashboard: *Workers & Pages → admin → Settings → Variables and Secrets → Add → Secret* `YOUTUBE_API_KEY`.
5. Local dev: add `YOUTUBE_API_KEY=…` to `admin/.dev.vars`.

Secrets survive deploys, nothing else to change.

## Admin secrets

Set with `cd admin && npx wrangler secret put <NAME>` (never in code or chat); the setup of each is in CLAUDE.md.

| Secret | For |
| --- | --- |
| `TOKEN_ENCRYPTION_KEY` | encrypting the platforms' tokens in D1 (AES-GCM key, base64) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | YouTube (Google OAuth) |
| `YOUTUBE_API_KEY` | optional: YouTube descriptions / dates in "Fill from link", public videos without a connection |
| `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | TikTok (the sandbox pair) |
| `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` | Instagram (the Instagram app pair, not the Meta App ID) |
| `GOOGLE_DRIVE_SERVICE_ACCOUNT` | Google Drive: the service account's JSON key (`… < key.json`) |

`npx wrangler secret list` (in `admin/`) shows which are set, without the values.

## Deploy

Workers Builds deploys every push to `main`: the public site to https://hi.wesang.workers.dev and the admin to https://admin.wesang.workers.dev, the Storybook to https://ui.wesang.workers.dev (watch paths keep each build to its own changes). Other branches get Preview URLs. Schema changes: run `npm run db:migrate:remote` before pushing. The page footer shows the commit SHA of the build you are looking at.
