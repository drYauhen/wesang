# We Sang

Links hub for the We Sang music project. Cloudflare Workers + React + Vite.

## Layout

- `/` — app (Worker in `worker/`, site in `src/`)
- `packages/ui` — `@wesang/ui` design system (DTCG tokens → CSS variables via Style Dictionary, React Aria components)

## Requirements

Node 24 LTS (`.nvmrc`): run `nvm use` before working.

## Scripts

- `npm run dev` — build tokens, start Vite dev server (Worker runs in workerd)
- `npm run build` — build tokens, typecheck app + ui, build
- `npm run tokens` — rebuild `packages/ui/dist/tokens.css`
- `npm run lint` — Oxlint
- `npm run deploy` — build and `wrangler deploy` (manual; normally not needed)

## Deploy

Workers Builds deploys every push to `main` to https://hi.wesang.workers.dev. Other branches get Preview URLs. The page footer shows the commit SHA of the build you are looking at.
