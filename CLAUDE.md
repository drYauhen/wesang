# We Sang — project context

## What this is

Personal links hub for **We Sang** — Eugene's music project (songs made in Suno, AI music videos).
One place for all links: YouTube, TikTok, Suno and other profiles, plus individual clips.

This is a for-fun project to play with technology. Low traffic expected. No deadlines.
The page should be expressive and playful, not a plain link list.

URL: `hi.wesang.workers.dev` (Worker name `hi`, account workers.dev subdomain `wesang` — "hi, we sang"). `sang` is taken by another account. Custom domain maybe later.

Rule: **never hardcode the host.** Use relative URLs in the app and derive the origin from `request.url` in the Worker, so a custom domain can be added without code changes.

## Main idea: interactive views

The same data can be shown in different "views". The user can switch between them.

First view: **disco ball**.
- Low-poly sphere (e.g. icosahedron, ~20–80 big facets), not hundreds of tiny tiles — images must be readable.
- Each facet shows a thumbnail from a clip. If there are fewer clips than facets, extra facets are plain mirror.
- Rotate with mouse / touch in any direction, zoom in/out, inertia.
- Hover highlights a facet and shows its title. Click opens the link (YouTube etc.).
- Mirror look: environment map, light bloom.

Later: other views (ideas only, nothing decided).

Rule: **data is view-agnostic**. A view is just a component that receives the list of items.

How views are built (`src/views/`):
- `registry.ts` lists views (`id`, `label`, lazy component). Add a view = new folder `src/views/<id>/` with a default-exported component taking `ViewProps { items }`, then register it. Views are code-split (Three.js loads only for the disco view).
- The current view lives in `?view=<id>` (default view has no param). `ViewSwitcher` hides itself while only one view exists.
- Shared, view-independent item UI (e.g. `ItemSummary` for tooltips) lives in `src/components/`.
- Every view must stay usable without a mouse: the disco view has a keyboard / screen reader fallback list.

Interaction rules agreed for the disco ball: auto-rotation on by default (off with `prefers-reduced-motion`), stops while a tile is hovered or a popover is open; hover → Tooltip after ~400 ms (info only, `ItemSummary`); click / tap → Popover (`ItemDetails`) with a SplitButton "Open on <default platform>" + menu of the other platforms. Always a popover, even with one link. Drags never count as clicks. Using a link closes the popover.

## Admin

Separate Worker `admin` (workspace `admin/`) at `admin.wesang.workers.dev`, protected as a whole by Cloudflare Access (Zero Trust team `late-darkness-8fb3`). The Worker also verifies the Access JWT (`admin/worker/access.ts`: signature, issuer, audience + `ADMIN_EMAILS`), fails closed. `ctx.access` is not used: it is not passed to Workers with static assets. Local dev: `DEV_ADMIN_EMAIL` in `admin/.dev.vars`, honoured on localhost only. Same D1 database; migrations stay in the root `migrations/`. The public Worker `hi` has no write endpoints at all.

Login: Cloudflare identity for now; One-time PIN / Google to be added in Zero Trust (policy should be "Emails = 4eugene@gmail.com").

Only Eugene uses it. Must allow:
- add / edit / delete / reorder links (profiles and clips)
- title, description, platform, URL, thumbnail, date, tags
- upload images
- covers live in R2 (`wesang-media`, binding `MEDIA`), key `items/<id>/<uuid>.<ext>`; own copy = no CORS problems for WebGL textures.
  Both Workers serve them at `/media/<key>` (immutable cache; same small handler in `worker/media.ts` and `admin/worker/media.ts`).
  Upload is checked by magic bytes (JPEG/PNG/WebP/GIF/AVIF), max 5 MB. Deleting an item deletes its images.
- "Fill from link" (admin): oEmbed without API keys — YouTube (incl. Shorts / Music; best still `maxresdefault.jpg`),
  TikTok, Vimeo → title + preview image; the Worker imports the image only from those platforms' image hosts.
  Manual upload always overrides it.
- covers are shown 3:4 vertical, centered, `object-fit: cover` (YouTube thumbnails are 16:9 — only the centre survives; upload a custom image when that crops badly)
- platform list = `platforms` table; ids match `@wesang/ui` `BrandIcon` ids (logos from Simple Icons, CC0). Unknown ids get a neutral link icon

## Stack

- **Cloudflare Workers with static assets** (created with `create-cloudflare`, React + Vite template)
- **Node 24 LTS** (`.nvmrc`), npm workspaces
- **React + TypeScript 7 + Vite**
- **D1** (SQLite) — data
- **R2** — images
- **Worker API** — `/api/*` public read, `/api/admin/*` write
- **Cloudflare Access** — protects `/admin` and `/api/admin/*`. No custom auth code.
- **3D:** Three.js via React Three Fiber + drei (`OrbitControls`, raycasting), postprocessing for bloom
- **Linter:** Oxlint
- Deploy: Workers Builds — push to `main` builds and deploys both Workers; other branches get Preview URLs. Repo: `github.com/drYauhen/wesang`
  - `hi`: root directory `/`, build `npm run build`, deploy `npx wrangler deploy`, watch paths include `*`, exclude `admin/*`
  - `admin`: root directory `admin`, build `npm run build`, deploy `npx wrangler deploy`, watch paths include `admin/*, packages/*, package-lock.json`
  - a workspace installed on its own gets only its own deps → each app declares its build tools (vite, typescript, wrangler…) in its own `devDependencies`
  - local `npm run deploy` (root or `-w @wesang/admin`) still works
- Footer shows build info (commit SHA, branch, build time) baked in at build time — use it to check that a deploy reached the browser

## Design system — architecture rule

The design system lives inside this repo for now, but it must be **ready to extract** into a separate npm package later without refactoring.

Structure (npm workspaces; the app stays at the repo root):

```
/                     app (Worker + React site + admin)
packages/
  shared/             @wesang/shared — data contract (types + tiny helpers), used by Workers and apps
  ui/                 @wesang/ui — design system
    package.json      own name, version, "exports", peerDependencies (react, react-dom)
    src/
      tokens/         DTCG-format JSON tokens (source of truth)
      components/     React components (React Aria based where it makes sense)
      index.ts        public API
```

Root `package.json` has `"workspaces": ["packages/*"]`.

Hard rules:
1. The app imports the design system **only** as `@wesang/ui` (and documented subpaths). Never relative paths into `packages/ui`.
2. `packages/ui` **never** imports anything from the app. No app data, no API calls, no project-specific content.
3. Everything public is exported through `package.json` `"exports"`. Anything not exported is private.
4. `react` and `react-dom` are `peerDependencies` of `@wesang/ui`, not dependencies.
5. Tokens are DTCG JSON (2025.10 object values: colors `{colorSpace, components, hex}`, dimensions/durations `{value, unit}`) → built to CSS custom properties (`--ws-*`) with Style Dictionary 5. Components use only token variables, no hardcoded colors / sizes.
6. The ui package has its own build-ready setup (TS config, entry points). For now the app may consume source directly through Vite; when extracting, add a library build (Vite library mode or tsup) and publish.

Where things go:
- Generic, reusable UI (buttons, inputs, cards, layout, typography, theme) → `@wesang/ui`
- Disco ball and other 3D views → the app (they are product features, not design-system parts). Can become a separate package later if needed.

## Data model (draft)

`items`: id, kind (`profile` | `clip`), title, description, thumbnail_key (R2), published_at, tags, sort_order, created_at, updated_at.
`item_links`: item_id, platform, url, sort_order (nullable, per-item override). One link per platform per item.
`platforms`: id, label, sort_order (global priority).

Link order rule: links with `item_links.sort_order` first (in that order), then the rest by `platforms.sort_order`. Platforms an item has no link for are skipped. The API returns `item.links` already ordered — `links[0]` is the default everywhere. The admin edits the global priority; per-item override exists in the schema, UI for it is optional/later.

Change freely while building — this is a starting point.

Implemented in `migrations/0001_create_items.sql`. The public API contract (camelCase, `thumbnailUrl` instead of the R2 key) lives in `@wesang/shared` (`packages/shared`) and is used by the Workers and the apps. Import it only as `@wesang/shared`.

Database workflow:
- D1 database `wesang`, binding `DB`. Schema changes = new file in `migrations/`.
- Local: `npm run db:migrate:local`, then `npm run db:seed:local` for test data (`db/seed.sql`, local only).
- Remote: `npm run db:migrate:remote` **before** pushing code that needs the new schema. Workers Builds does not run migrations.

## Working notes

- Eugene is a senior UX/UI engineer (design systems, React, React Aria, DTCG tokens). No need to explain basics.
- Eugene writes in Russian. Reply in Russian. Code, comments, commits, docs in English.
- Prefer small steps. Explain decisions briefly before big changes.
- Keep things simple; this is a hobby project, but architecture should stay clean.

## Roadmap (rough)

1. ✅ Workspace setup + `packages/ui` skeleton + tokens pipeline
2. ✅ First deploy to `hi.wesang.workers.dev` + Workers Builds
3. ✅ D1 schema + public read API
4. ✅ Disco ball view with static test data (demo items in `src/data/demoItems.ts`)
5. ✅ Admin + R2 uploads + Cloudflare Access: items CRUD, links per platform, global platform priority, covers (upload / oEmbed import). Per-item link order: schema ready, no UI
6. Connect disco ball to real data — mostly automatic: demo data shows only while no clip has a cover. Remove the demo fallback once real content exists
7. More views, polish

## Open questions

Decisions postponed on purpose. Revisit before the step they block.

- **Login methods.** Admin login is Cloudflare identity only. Add One-time PIN and/or Google in Zero Trust and switch the Access policy to "Emails = 4eugene@gmail.com".
- **Custom domain.** Not planned yet. Nothing blocks it as long as the "never hardcode the host" rule holds. When added: route it to Worker `hi` and put Access on it too.
- **Light theme.** Tokens are dark only. Decide whether to add a light mode (`prefers-color-scheme`, separate semantic token set) before the design system grows.
