# We Sang — project context

## What this is

Personal links hub for **We Sang** — Eugene's music project (songs made in Suno, AI music videos).
One place for all links: YouTube, TikTok, Suno and other profiles, plus songs (each with its music videos on every platform).

This is a for-fun project to play with technology. Low traffic expected. No deadlines.
The page should be expressive and playful, not a plain link list.

URL: `https://wesang.app` (custom domain, Cloudflare Registrar, route in `wrangler.jsonc`) and `hi.wesang.workers.dev` (Worker name `hi`, account workers.dev subdomain `wesang` — "hi, we sang"; still enabled). `sang` is taken by another account. Static pages without JS: `/privacy`, `/terms`, `/wepin` (WePin, the owner's read-only Pinterest desktop app — used for its Pinterest developer app registration).

Rule: **never hardcode the host.** Use relative URLs in the app and derive the origin from `request.url` in the Worker, so a custom domain can be added without code changes.

## Docs map

This file = the core: what the project is, the working rules, the stack. The details live in `docs/` — **read the doc a task touches before working on it** (not all of them every time).

| Doc | What it covers |
| --- | --- |
| [docs/site.md](docs/site.md) | The public site: views (disco ball, wall, list), the view registry, interaction rules |
| [docs/admin.md](docs/admin.md) | The admin Worker: Access, routing, items, publish / hide, new song from a platform, covers |
| [docs/publishing.md](docs/publishing.md) | The song page tabs, posts, YouTube / TikTok / Instagram (OAuth, delivery, checks, updates), templates |
| [docs/statistics.md](docs/statistics.md) | Collection (Cron, snapshots, YouTube days) and the song's Statistics |
| [docs/posting-cadence.md](docs/posting-cadence.md) | How often to publish per platform (research, Nov 2026): what the platforms say, the data, the publishing reminder built on it (a bar in the admin, rules in Settings) |
| [docs/registry.md](docs/registry.md) | The compatibility registry of platform limits and its audit |
| [docs/google-drive.md](docs/google-drive.md) | The songs' videos on Google Drive: service account, binding, player, publishing from Drive |
| [media-kit/app/contract.md](media-kit/app/contract.md) | **The contract with the media library** (Drive `WeSang_Media`): the only rules the code relies on — `_` / `.` ignored, where the package is, its fields v1, video names. Synced to Drive as `_WeSang/app/` (`npm run media-kit:sync`); change it together with the code |
| [media-kit/app/workflow.md](media-kit/app/workflow.md) | **What follows a step** done outside the app (a SoundCloud upload, a HyperFollow page, a package, a release): what Eugene must press, what the app picks up by itself, good practice; how to read what is still open in `songs.json`. Synced to Drive with the contract; answers "what now?". Keep it true when the app's passes change |
| [media-kit/app/mcp.md](media-kit/app/mcp.md) | **Connecting agents to the app's MCP servers** (`we-sang` on the admin, `wesang-local` on the Mac): who gets in (Access login / service token), each client's config, packaging in a plugin, troubleshooting, Eugene's side. Synced to Drive with the contract; keep it true when the tools or the access change |
| [media-kit/app/tags.md](media-kit/app/tags.md) | **Tags for the library's agents**: how the app keeps the tag library, tagging a song, improving the library through `tags.json` (`list_tags` → a whole file → Eugene imports). Synced to Drive with the contract; keep it true when the tag code changes |
| [media-kit/app/video-folder.md](media-kit/app/video-folder.md) | **A video folder, step by step, for the library's agents**: choosing the profile with Eugene, the folder, the package written by the profile, the shorter chain into the app, what the app does not do yet. Synced to Drive with the contract; keep it true when the app starts following profiles |
| Drive `WeSang_Media/_WeSang/` (not in the repo) | **The library's own docs** (folder layout, writing the package, content guide, images, DistroKid, HyperFollow, SoundCloud…), edited in place on Drive; index: `~/Library/CloudStorage/GoogleDrive-*/My Drive/WeSang_Media/_WeSang/README.md`. Read when a task touches the songs' files or texts; write there only when asked |
| [packages/local-mcp/README.md](packages/local-mcp/README.md) | **Local MCP server on the Mac** (`wesang-local`, started by the Claude desktop app): media library jobs that need macOS apps — `upscale_cover` (Upscayl + sips), `media_doctor`. Narrow tools, no free shell, no dependencies |
| [docs/profiles.md](docs/profiles.md) | Folder profiles: what a folder is (song, video with a song / score, video), the registry `profiles.json` (part of the app, master in the repo, a Drive edit reviewed before it is taken in), `song.profile`, `list_profiles` |
| [docs/tags.md](docs/tags.md) | The tag library: categories, `tags.json` export / import with an agent, `list_tags`, the Tags page, a song's tags field |
| [docs/song-package.md](docs/song-package.md) | The chain package → song (We Sang tab, the master record) → platform drafts: Load from the package, Refresh drafts |
| [docs/accessibility.md](docs/accessibility.md) | WCAG 2.2 AA: keyboard and focus, names and roles, links (inline / standalone / another site), colour and motion, live changes, sizes; the checklist for a new component |
| [docs/data-model.md](docs/data-model.md) | Tables, link order, settings, migrations history |
| [docs/development.md](docs/development.md) | Upkeep, duplicates to keep in sync, local dev quirks, backups |
| [docs/open-questions.md](docs/open-questions.md) | Product decisions postponed on purpose |
| [docs/watchlist.md](docs/watchlist.md) | Questions to re-check from time to time (platform rules that may change): when, how, last result. “What is due on the watchlist?” |
| [docs/ideas.md](docs/ideas.md) | Ideas, research findings, notes for later — nothing decided |
| [docs/briefs/](docs/briefs/) | Briefs from discussions in the Claude app |

**Working across the Claude app and Claude Code.** The repo is the shared memory: chats and app memory are invisible to Claude Code. Discussions in the Claude app end as a brief in `docs/briefs/<date>-<topic>.md` with a status: `draft` (thinking) → `agreed` (ready to build) → `done` (built, facts moved into the docs). Claude Code implements an `agreed` brief, then updates the docs and sets the brief to `done`. **This file and `docs/*.md` = how things are now; briefs = decisions, intentions, open discussions.** The Claude app only writes files; commits are made by Eugene or Claude Code.

When a change makes a doc wrong, update that doc in the same commit. A new topic gets its own doc + a row in the map.

**Docs stay short (Eugene, 2026-11-04; every agent — Claude, Codex, ChatGPT…).** Write what a reader needs to act, nothing more: how it works now, not how it came to be. Short paragraphs or bullets under headings; one fact in one place — link to it instead of repeating it. No narration, no "seen on…" stories unless they explain a rule. Not sure something belongs in the docs: ask Eugene before writing it.

## Working notes

- Eugene is a senior UX/UI engineer (design systems, React, React Aria, DTCG tokens). No need to explain basics.
- Eugene writes in Russian. Reply in Russian. Code, comments, commits, docs in English.
- Prefer small steps. Explain decisions briefly before big changes.
- Keep things simple; this is a hobby project, but architecture should stay clean.
- **Never read `admin/.dev.vars`** or print its values (`YOUTUBE_API_KEY` and other local secrets) — only run the dev server that uses it. Secrets are set by Eugene (`npx wrangler secret put`), never sent in chat.

## Stack

- **Cloudflare Workers with static assets** (created with `create-cloudflare`, React + Vite template)
- **Node 24 LTS** (`.nvmrc`), npm workspaces
- **React + TypeScript 7 + Vite**
- **D1** (SQLite) — data
- **R2** — images
- **Workers + Hono** — public Worker `hi`: read-only `/api/*` + `/media/*`; admin Worker `admin`: everything that writes
- **Cloudflare Access** — protects the whole admin Worker. No custom auth code (only JWT verification).
- **3D:** Three.js via React Three Fiber + drei (`useTexture`, `Environment` / `Lightformer`), @react-three/postprocessing for bloom; own rotation controls (free rotation, no poles), R3F raycasting for hover/click
- **Linters:** Oxlint (TS / React) and Stylelint (CSS: classes only); `npm run lint` runs both
- **Design system catalogue:** Storybook 10 (react-vite) in `packages/ui` → https://ui.wesang.workers.dev (public, static assets only, Worker `ui`). Stories live next to components (`*.stories.tsx`), `src/stories/` has Introduction and the Tokens page (generated from the DTCG JSON). Addons: docs (autodocs for every component), a11y (axe). New component = add a story
- Deploy: Workers Builds — push to `main` builds and deploys both Workers; other branches get Preview URLs. Repo: `github.com/drYauhen/wesang`
  - `hi`: root directory `/`, build `npm run build`, deploy `npx wrangler deploy`, watch paths include `*`, exclude `admin/*`
  - `admin`: root directory `admin`, build `npm run build`, deploy `npx wrangler deploy`, watch paths include `admin/*, packages/*, package-lock.json`
  - `ui`: root directory `packages/ui`, build `npm run build-storybook`, deploy `npx wrangler deploy`, watch paths include `packages/ui/*, package-lock.json`
  - a workspace installed on its own gets only its own deps → each app declares its build tools (vite, typescript, wrangler…) in its own `devDependencies`
  - local `npm run deploy` (root or `-w @wesang/admin`) still works
- Footer shows build info (commit SHA, branch, build time) baked in at build time — use it to check that a deploy reached the browser

Database workflow:
- D1 database `wesang`, binding `DB`. Schema changes = new file in `migrations/`.
- Local: `npm run db:migrate:local`, then `npm run db:seed:local` for test data (`db/seed.sql`, local only).
- Remote: `npm run db:migrate:remote` **before** pushing code that needs the new schema. Workers Builds does not run migrations.
- Production: export a backup first and check the file exists before `db:migrate:remote`.

## Design system — architecture rule

The design system lives inside this repo for now, but it must be **ready to extract** into a separate npm package later without refactoring.

Structure (npm workspaces; the app stays at the repo root):

```
/                     public app (Worker in worker/, site in src/)
admin/                admin app + Worker (separate workspace)
migrations/           D1 schema for both Workers
packages/
  shared/             @wesang/shared — data contract (types + tiny helpers), used by Workers and apps
  ui/                 @wesang/ui — design system
    package.json      own name, version, "exports", peerDependencies (react, react-dom)
    src/
      tokens/         DTCG-format JSON tokens (source of truth)
      components/     React components (React Aria based where it makes sense)
      index.ts        public API
```

Root `package.json` has `"workspaces": ["packages/*", "admin"]`.

Hard rules:
1. The app imports the design system **only** as `@wesang/ui` (and documented subpaths). Never relative paths into `packages/ui`.
2. `packages/ui` **never** imports anything from the app. No app data, no API calls, no project-specific content.
3. Everything public is exported through `package.json` `"exports"`. Anything not exported is private.
4. `react` and `react-dom` are `peerDependencies` of `@wesang/ui`, not dependencies.
5. Tokens are DTCG JSON (2025.10 object values: colors `{colorSpace, components, hex}`, dimensions/durations `{value, unit}`) → built to CSS custom properties (`--ws-*`) with Style Dictionary 5. Components use only token variables, no hardcoded colors / sizes.
6. **Styles hang on classes only** (design system and apps): no tag selectors (`& p`, `.list li`, `img.x`), no ids. Every styled element gets its own class; states go on attributes of that same element (`.ws-tab[data-selected]`). The base layer (`:root`, a `body` reset) is the only exception, each tag rule marked `/* stylelint-disable-next-line selector-max-type -- base layer */`. Elements we cannot give a class (the R3F `<canvas>`) are styled through their container. Enforced by Stylelint (`stylelint.config.mjs`: `selector-max-type: 0`, `selector-max-id: 0`), part of `npm run lint`.
7. **Modals** (`Modal` of `@wesang/ui`): always a × in the top right corner (built into the component, closes like Escape); the actions at the bottom — an editing modal: Save + Cancel, a read-only one: Close.
8. **Components adapt to their container, not the screen.** Layouts that hold content (a list row, a card, a page heading, a column) declare `container-type: inline-size` and components inside respond with `@container`; `@media` is only for page-level layout tied to the viewport (and `prefers-*`). A list may move into a dropdown or half of a split screen tomorrow.
9. **Dynamic text on one line never widens its row:** titles, names, labels go through `TruncatedText` of `@wesang/ui` (keeps the end — 12, 6 or no characters by the container's width — with one "…", full text as a tooltip when cut); every flex / grid ancestor on the way has `min-width: 0`. Headings and descriptions may wrap instead.
10. **Content on its way is shown, not left blank:** a `Skeleton` of `@wesang/ui` (shimmer, a slow pulse with reduced motion; colours and speed are tokens) in the place and shape of what comes. A component that loads something itself tells its states apart — loading, loaded, empty (nothing there: a normal end, a quiet sign) and error (should be there, did not come: a different sign, the reason on hover) — as `Thumbnail` does (`data-state`).
11. **Accessibility: WCAG 2.2 AA** for every component and both apps — the rules and the checklist for a new component in [docs/accessibility.md](docs/accessibility.md). **Links are `Link` of `@wesang/ui`, never a raw `<a>`**: navigation is a link, an action a `Button`; `variant="inline"` inside a sentence, the default `standalone` for a name the layout presents as a link; another site opens in a new tab and says so by itself.
12. The ui package has its own build-ready setup (TS config, entry points). For now the app may consume source directly through Vite; when extracting, add a library build (Vite library mode or tsup) and publish.

Where things go:
- Generic, reusable UI (buttons, inputs, cards, layout, typography, theme) → `@wesang/ui`
- Disco ball and other 3D views → the app (they are product features, not design-system parts). Can become a separate package later if needed.

## Roadmap (rough)

**Built (Oct–Nov 2026):** the site with real songs (disco ball, wall, list); the admin with songs as the core record; publishing to YouTube, TikTok, Instagram and Facebook from Drive videos, with checks, templates and the compatibility registry; statistics; the song package → song → drafts chain; link platforms (HyperFollow, SoundCloud) and `_WeSang/songs.json`; the MCP server for the library's agents; Attention; video covers (Instagram).

**Next — the admin, its MCP tools and the songs' workflow first; the public site much later** (Eugene, 2026-11-04):
- video covers for YouTube / Facebook when Eugene uses them, DistroKid stats (Bank export) — [docs/ideas.md](docs/ideas.md);
- Facebook statistics, next platforms (Vimeo);
- the periodic checks in [docs/watchlist.md](docs/watchlist.md);
- later: more views, polish.
