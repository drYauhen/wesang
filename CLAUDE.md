# We Sang — project context

## What this is

Personal links hub for **We Sang** — Eugene's music project (songs made in Suno, AI music videos).
One place for all links: YouTube, TikTok, Suno and other profiles, plus songs (each with its music videos on every platform).

This is a for-fun project to play with technology. Low traffic expected. No deadlines.
The page should be expressive and playful, not a plain link list.

URL: `hi.wesang.workers.dev` (Worker name `hi`, account workers.dev subdomain `wesang` — "hi, we sang"). `sang` is taken by another account. Custom domain maybe later.

Rule: **never hardcode the host.** Use relative URLs in the app and derive the origin from `request.url` in the Worker, so a custom domain can be added without code changes.

## Main idea: interactive views

The same data can be shown in different "views". The user can switch between them.

First view: **disco ball**.
- Low-poly sphere (e.g. icosahedron, ~20–80 big facets), not hundreds of tiny tiles — images must be readable.
- Each facet shows a thumbnail from a song. If there are fewer songs than facets, extra facets are plain mirror.
- Rotate with mouse / touch in any direction, zoom in/out, inertia.
- Hover highlights a facet and shows a tooltip; click opens a popover with the links (rules below).
- Mirror look: environment map, light bloom.

Second view: **wall** — Kling-style masonry (`src/views/wall/`): equal-width columns (min 220px, 2–6 columns, max width 1680px), cards keep the cover's natural proportions (`thumbnailWidth/Height` from the API; measured in the browser when unknown, 3:4 fallback). Title + platform logos over the cover; hover / focus / tap reveals a panel *below* the card (description + link choice) that overlaps the next card instead of pushing it.

Hover preview (wall): the own preview video (`preview_video_key`, MP4/WebM ≤ 20 MB, muted loop) if uploaded, otherwise the item's frames cross-fading (`frame_keys`). Frames are prefetched when a card nears the viewport; the first change comes 150 ms after the pointer arrives, then every *frame speed* (admin → Settings, 5 presets in `FRAME_SPEEDS`). Default frames come from YouTube: every video has three unsigned stills `i.ytimg.com/vi/<id>/{maxres,sd,hq}{1,2,3}.jpg` (~25/50/75 %), copied to R2. YouTube's own animated hover previews need signed URLs — not usable. Downloading videos from YouTube is against its terms, so own videos are exported by hand. Mobile behaviour of previews: to be discussed.

Third view: **list** (plain, accessible). More views later (ideas only, nothing decided).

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

**Songs are the core record.** A song (`items.kind = 'song'`, renamed from `clip` in `0009`) is the global record of one piece of music: title, description (the `{body}` of the description templates), tags, date, cover, hover frames, its links on every platform, its posts on every platform (`posts`), its uploads (`releases.item_id`) and its videos on Google Drive (`song_videos`). Profiles (channel links) are the other kind. Later the song grows: audio releases (DistroKid / HyperFollow links), stats by ISRC…

Routing: React Router 8 (data mode, `createBrowserRouter`; `admin/src/router.tsx` has the route table). `/` items list (`?kind=profile`), `/items/new`, `/items/<id>`, `/items/<id>/<tab>`, `/items/import/<platform>`, `/settings` (OAuth callbacks return to `/settings?connect=<result>`); unknown paths redirect to `/`. `App.tsx` is the shell: loads items + platforms once and shares them with the routes through the outlet context (`useAdmin()` in `adminData.ts`); `RouteViews.tsx` connects the pages to that data and the URL. React Aria's `RouterProvider` (re-exported by `@wesang/ui`) makes every `href` component (LinkButton…) navigate client-side; `/api/*` hrefs stay full page loads (OAuth starts); external URLs (`https:`…) pass `useAppHref` untouched (React Router's `useHref` would make them app paths). No loaders yet — add them if a page needs its own data.

Publish / hide: `items.is_published`. The public API only ever returns published items (hidden = 404). Admin list: Hidden badge + Publish / Hide; editor switch. Manual new items default to published; songs created from a platform ("New song from…") start hidden.

**New song from a platform** (Items → New song ▾ (split button: empty song, or From YouTube / Instagram / TikTok) → `/items/import/<platform>`, `SourcePage`; `admin/worker/sources.ts`, `GET /api/sources/:platform`, `POST /api/sources/:platform/:remoteId`): lists the platform's own videos, the ones no song has yet first and marked **New** ("Only new" filter; known = a post's `remote_id` / link or a song link). Choosing one creates the song (hidden) with everything the platform knows — title, text, date, tags, cover (+ YouTube frames) — plus its link and a **published post** (text as it is, options, account id). YouTube: the connected channel's OAuth token (private / unlisted too), else `YOUTUBE_API_KEY` + the project channel (public only); channels → uploads playlist → videos, 50 per call, 1 quota unit each; Shorts (≤ 3 min and `/shorts/<id>` answers 200 — unofficial) get a YouTube Shorts link. Instagram: `/me/media` (videos = Reels); the title is the caption's first line without hashtags, the song text is the caption without hashtag-only lines, the hashtags become tags; the cover comes from `thumbnail_url` (`*.cdninstagram.com` / `*.fbcdn.net` are importable hosts). TikTok: `POST /v2/video/list/` (public videos only, 20 per call; title = TikTok's title or the caption's first line). A song whose TikTok post was **sent** as a draft and still waits shows up in the list's `waiting`: **Attach to** gives that post the video's link (published + site link) instead of creating a duplicate song. One video per request keeps each call under the Workers subrequest limit. Images of hidden items are still served by `/media` if someone knows the (random UUID) URL.

Only Eugene uses it. Must allow:
- add / edit / delete / reorder links (profiles and songs)
- title, description, platform, URL, thumbnail, date, tags
- upload images
- covers live in R2 (`wesang-media`, binding `MEDIA`), key `items/<id>/<uuid>.<ext>`; own copy = no CORS problems for WebGL textures.
  Both Workers serve them at `/media/<key>` (immutable cache; same small handler in `worker/media.ts` and `admin/worker/media.ts`).
  Upload is checked by magic bytes (JPEG/PNG/WebP/GIF/AVIF), max 5 MB. Deleting an item deletes its images.
- "Fill from link" (admin) fills empty title / description / date and finds a cover; "Fetch from link" under Description replaces it.
  Sources: oEmbed (no keys) for titles and images — YouTube (incl. Shorts / Music; best still `maxresdefault.jpg`), Vimeo (also description + `upload_date`);
  YouTube description + date need the YouTube Data API v3 (`YOUTUBE_API_KEY` secret on the admin Worker, optional — see README).
  TikTok's oEmbed sends only the player HTML since 2026 (no caption / title / thumbnail).
  The Worker imports images only from those platforms' image hosts. Manual upload always overrides.
- covers are shown 3:4 vertical, centered, `object-fit: cover` (YouTube thumbnails are 16:9 — only the centre survives; upload a custom image when that crops badly)
- platform list = `platforms` table; ids match `@wesang/ui` `BrandIcon` ids (logos from Simple Icons, CC0). Unknown ids get a neutral link icon

## Publishing (admin)

**Song page = tabs.** `/items/<id>/<tab>` (`SongPage`): the **We Sang** tab first, on the left and opened by default (`site`: the song itself — the site's title / description / tags, cover, frames, links such as Suno / Spotify, its Drive videos); on the right a tab per **post** (`posts` table, `0010`: the song on one platform — its own title where the platform has one, text, tags, platform options, status `draft` / `sent` / `published`, link, date), and **+ Platform** (adds an empty draft tab). Every panel stays mounted (`TabPanel shouldForceMount`; an inactive one is `inert`, hidden by the UI kit), so unsaved edits survive a switch; a panel's requests (history, the platform check, the Drive videos) wait for its first visit. A tab with unsaved edits shows ● (`onDirtyChange` from `ItemEditor` / `PostPanel`); leaving the song with any asks first (`useBlocker` + a modal; closing the browser tab: `beforeunload`). A draft tab (`PostPanel`): **Copy from ▾** (another tab or the song), its fields (only what the platform has: TikTok / Instagram have no title and no tags field — hashtags are in the text; `PlatformSpec.text`), **Compose from template**, a character counter, the video (one of the song's Drive videos or a local file — see Google Drive below), **Publish on <platform>**, Save draft, Remove tab. A failed publish leaves the tab a draft: publish again from there. Sent / published tabs are read-only ("what went out"). Where `editableAfterPublish` (YouTube; later Facebook / Vimeo): **Edit** reads the video back (`GET /api/items/:id/posts/:platform/remote`: visibility, category, made for kids, schedule come from YouTube, not from our copy) → fields editable → **Update on YouTube** (`POST …/update`, `videos.update`; the text goes as it is). `videos.update` replaces a whole part, so `youtubeUpdateBody` sends the current writable snippet / status fields (language, license, embeddable, synthetic-media flag…) with our changes on top. TikTok / Instagram can never change. **Check:** a published tab compares the post with reality on open (`GET …/check` → `PostCheck`: ok / changed / missing / other-account / unchecked): YouTube — the video exists, `snippet.channelId` is the connected channel, title / tags / visibility / made for kids / description match the post's; Instagram — the media exists, belongs to the connected username, caption matches. "Take YouTube's version" (`POST …/adopt`) pulls title, description, tags and settings in, as they are. Every connection stores its platform account id (`connections.account_id`, `0011`; older ones fill in on first use via `distribute/accounts.ts`), every post the account it went out from (`posts.account_id`; older posts adopt it when a check finds them on the connected account) — a post from another account is flagged. TikTok inbox drafts cannot be read with our scopes. Cost (Oct 2026): all free, nothing is billed — over a limit an API only refuses until it resets. A check = 1 Worker request + a few D1 rows + YouTube `videos.list` (1 unit of 10,000/day per Google Cloud project, shared with the import's API key) or 1 Instagram Graph call (limit ~200/hour); TikTok none. Checks are cached in the browser for 10 min ("Check again" and any change re-check). A YouTube update costs 50 units. A sent TikTok draft takes its public link once posted in the app (→ published + site link). One publish = one upload, so every platform may get its own file. Finished uploads update the post (`recordPost`) and add the public link to the song. Platforms are data: `DISTRIBUTION_PLATFORMS` in `@wesang/shared` (fields, limits, text shape, delivery mode); the tabs render them; a new platform = spec + adapter in `admin/worker/distribute/` + a delivery branch in `admin/src/deliver.ts`.
- Accounts: Settings → Platforms (one list: the global priority by drag, plus Connect / Disconnect on the platforms we publish to, plus ⚙ (`IconButton`) for a platform's own settings in a `Modal` — `PlatformsBlock`, `PlatformSettingsDialog`: the project account (`youtubeChannel`, `instagramAccount` `@name`, `tiktokAccount` by display name — our TikTok scopes give no @username) and the platform's description template (`templates.<platform>`)). Connecting any other account is refused on all three platforms. YouTube via Google OAuth (`distribute/google.ts`), app "We Sang Admin" in Google Cloud project `wesang`, published **In production, unverified** (Google shows "hasn't verified" — Advanced → continue; never submit for verification). Scopes `youtube.upload`, `youtube.readonly`, `youtube.force-ssl` (editing published videos; added Oct 2026 — a channel connected before needs Disconnect → Connect once; an update then answers "reconnect YouTube"). One Google login can own several channels: the sign-in always shows the chooser (`prompt=select_account consent`), and the callback **refuses any channel other than the project channel** (Settings → Platforms → YouTube ⚙) (`youtubeChannel`, matched by handle or `UC…` id; the new token is revoked). The connection shows "title (@handle)". Refresh token encrypted (AES-GCM, `TOKEN_ENCRYPTION_KEY`) in `connections`. Secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY`. Redirect URIs: `https://admin.wesang.workers.dev/api/oauth/google/callback`, `http://localhost:5174/api/oauth/google/callback`. Privacy page for the consent screen: `public/privacy.html` (served at `/privacy`).
- YouTube delivery is browser-direct: the Worker opens the resumable session (metadata, token, `Origin` = admin origin); the browser PUTs the file to the session URL (`admin/src/resumableUpload.ts`: progress, resume via `Content-Range: bytes */size`). No R2, no Worker traffic → free. Short vs regular is YouTube's call (vertical/square ≤ 3 min = Short).
- TikTok via Login Kit (`distribute/tiktok.ts`), app "We Sang Publisher" in TikTok for Developers, used in **Sandbox** only (never submitted for review; only Target users can connect — the We Sang account). Scopes `user.info.basic`, `video.upload`, `video.list` (Display API, added Oct 2026 for "New song from TikTok": the product must be added to the sandbox, and a connection made before needs Disconnect → Connect). Secrets `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` (the sandbox pair). Redirect URI `https://admin.wesang.workers.dev/api/oauth/tiktok/callback` (TikTok wants https, so no local flow). URL prefix `https://hi.wesang.workers.dev/` verified with `public/tiktok<…>.txt` — keep that file. Access token 24 h, refresh token rotates (always store the new one).
- TikTok delivery is server-stream: Content Posting API inbox upload (`/post/publish/inbox/video/init/`, FILE_UPLOAD). The browser sends 10 MB chunks to `PUT /api/releases/:id/tiktok/chunk` (`admin/src/chunkedUpload.ts`), the Worker streams each to TikTok's upload URL (only `*.tiktokapis.com`). Then the page polls the status until `SEND_TO_USER_INBOX`. The draft takes no metadata: caption and privacy are set in the TikTok app. Verified (Oct 2026, sandbox app, no review): the draft arrives as a notification in the app (Inbox → system notifications; it is not in profile Drafts until opened) and can be posted **publicly**.
- Instagram via Instagram API with Instagram Login (`distribute/instagram.ts`): Meta app "We Sang Publisher", use case Instagram API, **Development mode** only (never Go Live / App Review; only accepted Instagram testers can connect). The We Sang account must be professional (Creator). Scopes `instagram_business_basic`, `instagram_business_content_publish`. Secrets `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` (the Instagram app pair from "API setup with Instagram login", not the Meta App ID). Redirect URI `https://admin.wesang.workers.dev/api/oauth/instagram/callback`. Long-lived token: 60 days, refreshed when < 30 days left; unused for 60 days = reconnect.
- Instagram delivery is temporary-url: the browser puts the file into R2 (`distribute/<release>/…`, multipart, 10 MiB parts via `PUT /api/releases/:id/instagram/part`), Instagram fetches it from the public Worker (`PUBLIC_ORIGIN` var + `/media/…`), the page polls the container and the Worker publishes when it is `FINISHED`, then deletes the file (leftovers older than a day are swept on the next upload). **No drafts: the Reel is public immediately.** The caption is the tab's text as it is (≤ 2200 chars, ≤ 30 hashtags).
- **Descriptions are plain text.** A post's description / caption is exactly what goes out: stored, sent, updated, read back and compared as it is (hashtags are part of the text on TikTok / Instagram; only YouTube has a separate tags field). The template — one per platform (Settings → Platforms → ⚙; `templates.<platform>`: `template` with `{title}` `{body}` `{links}` `{hashtags}`, `linkLine` with `{label}` `{url}`; defaults: YouTube without `{hashtags}` since it has a tags field, TikTok / Instagram with; an old single `descriptionTemplate` that differs from the old defaults is their starting point) — is only a writing aid: **Compose from template** in an editable tab (`renderDescription` in `@wesang/shared`) replaces the text with the song's text (We Sang tab) + the song's links minus the platform's own place (`samePlace`: YouTube also drops YouTube Shorts) + the song's tags as hashtags; Undo restores the previous text. TikTok: Copy caption (the inbox takes none). The video comes from the song's Drive folder or a local file, each publish (we never store videos).
- Later: a hint on a tab when the song got a new link after the text was written ("Compose again?"); `containsSyntheticMedia` on upload (AI videos: YouTube's altered-content disclosure); template variants within a platform (clip / short / teaser…) only if one per platform stops being enough.
- Log: `releases` (always of a song; `GET /api/releases?itemId=`) + `release_targets` (status per platform). Cover / frames come later via Fill from link / Fetch missing frames (YouTube needs time to process).

## Statistics (admin)

- **Collection** (`admin/worker/stats/collect.ts`): a Cron Trigger twice a day (`10 0,12 * * *` UTC, `scheduled` in `admin/worker/index.ts`) or Settings → Statistics → **Collect now**. For every published post: a **snapshot of the platform's cumulative totals** (`post_snapshots`, `0013`: views, likes, comments, shares, saves, reach) — **never overwritten**, so a platform's late recount simply lands in the next snapshot: totals stay right, the per-day series is derived when shown (the increase between snapshots). YouTube also gives **real per-day numbers** (`youtube_daily`, YouTube Analytics API, days in Pacific time): the whole history once, then the last 7 days on every run (they settle within ~72 h). Each run is logged (`stats_runs`: per platform posts / collected / without an id / error), bounded to ~38 platform calls (the 50-subrequest limit), least recently collected first.
- **Sources**: TikTok `POST /v2/video/query/` (20 ids per call, totals only, scope `video.list`); YouTube `videos.list` `statistics` (totals, real time) + Analytics `reports` `dimensions=day&filters=video==…` (scope `yt-analytics.readonly`, the **YouTube Analytics API** enabled in the Google Cloud project); Instagram `/{media}/insights` `views,reach,likes,comments,shares,saved` (lifetime only, up to 48 h late, some estimated; permission `instagram_business_manage_insights` added to the Meta app). A connection made before these scopes needs Disconnect → Connect. A TikTok post without a video link (a draft not attached yet) has nothing to read.
- **What the platforms document** (Oct 2026): YouTube Analytics 48–72 h processing, a day query stops at the last complete day; Instagram up to 48 h delay; TikTok nothing official (its Display API guide suggests refreshing every 12 h; counters seem to update in batches). Hence: snapshots twice a day, the last 2–3 days drawn as provisional. History for TikTok / Instagram starts with the first collection (no backfill exists). All free.
- **The song's Statistics** (song page → **Statistics**, shown once a post is published; `SongStatsDialog.tsx`, `GET /api/stats/items/:id` returns each published post's snapshots + YouTube days as stored): number (views / likes / comments / shares), period (7 / 30 / 90 days / all), days / weeks, calendar or **from publish day** (day 1 = each post's own publish day, to compare posts published at different times). A line per platform, switched on / off in the legend, which also shows the platform's current total (the latest snapshot) and the sum in the chart. The series are derived in `admin/src/songStats.ts`: YouTube = its Analytics days; TikTok / Instagram = the increase between the closing snapshots of consecutive days (a decrease = 0; the first snapshot counts as a day only when the post was published that day, else it is the history before collection). The last 3 days are dotted (may change). A table view under the chart. Chart: `LineChart` of `@wesang/ui` (own SVG, crosshair + readout, ← → when focused); colours `--ws-chart-series-1…8` (categorical, validated for the dark surface; a platform's slot = its place in `DISTRIBUTION_PLATFORMS`, the same everywhere).

## Compatibility registry

What each platform we publish to accepts — `packages/shared/src/registry/platform-requirements.json` (+ `platform-requirements.schema.json` for the editor; `requirements.ts`: types, `requirementsFor`, `reviewStatus`, `videoProblems`, `formatBytes` / `formatSeconds`). Base units (bytes, seconds, px, fps, Mbps; aspect ratio = width / height); every limit names a source (official docs) of the platform's `sources`; each platform has `verifiedAt` and `reviewEveryMonths` (6). Used by: the title / description limits of `DISTRIBUTION_PLATFORMS`, the ⚠ on every Drive video (checked against all platforms), the warning in a publish tab. Read-only in the admin: Settings → Platforms → **Requirements** (a table, ↗ per value opens its source, "review due" when overdue). `npm run registry:check` (part of `npm run lint`): every implemented platform has an entry, sources exist, ranges are ordered. **Audit** = Eugene asks Claude Code "audit the platforms": re-read every source, show what changed, update values + `verifiedAt` after his OK, commit — no LLM in the admin, there is no API for platform limits (where a platform reports a limit itself, prefer it: TikTok `creator_info` gives the account's `max_video_post_duration_sec`). Kept in code, not the database: every change is reviewed and versioned with its sources. **A platform is not "available" without its registry entry.**

## Google Drive (admin): the songs' videos

- **Access**: a Google Cloud **service account** (`wesang-drive@…`, project `wesang`, key = admin secret `GOOGLE_DRIVE_SERVICE_ACCOUNT`, scope `drive.readonly`) that Eugene shares **only the root folder** with (Viewer): the app sees that folder and nothing else of the Drive, no consent screen. `admin/worker/drive/google-drive.ts` signs an RS256 JWT with the key (WebCrypto) and exchanges it for a token per request (no cached state). Rejected: `drive.readonly` by OAuth (the whole Drive), `drive.file` + Picker (picked files only; a picked folder does not open its children).
- **Settings → Google Drive**: status ("✓ We Sang · N folders" or what is wrong, e.g. "share it with …"), the service account's address with Copy, ⚙ for the root folder (`driveRootFolder`: a folder link or id). `GET /api/drive/status`, `GET /api/drive/folders`.
- **Layout**: one root folder, inside it **a folder per song** (any files and subfolders; only videos are listed, recursively, bounded to depth 4 / 40 listings for the subrequest limit).
- **Binding is manual and confirmed every time** (`admin/worker/drive/songs.ts`, `SongVideosField` in the We Sang tab → **Videos**): a folder never becomes a song by itself; one folder per song. "Bind a Drive folder…" → choose the folder → its videos **pre-checked** → uncheck what takes no part (e.g. a 4K / 5K master) → **Confirm**. "Edit files…" later: checked = exactly the confirmed files, new files unchecked. Nothing changes without a Confirm. Stored per file id (`song_videos`, `0012`; the song keeps `drive_folder_id` / `drive_folder_name`), so renames keep the binding; `GET /api/items/:id/videos` compares with Drive: `missing`, `changed` (md5). Rows: format · duration · resolution · size (from `videoMediaMetadata`), ⚠ with a tooltip of what does not fit which platform.
- **Player**: ▶ on a bound video (`VideoPlayer.tsx`) → a modal with a `<video>` of the original, streamed by `GET /api/items/:id/videos/:fileId/stream` (`driveStream`: the browser's Range goes to Drive, 206 + Content-Range come back, seeking works; only files bound to that song). A format the browser cannot play (e.g. HEVC in .mov) shows a message; "Open in Google Drive ↗" is always there. Not the Drive preview iframe: it needs the viewer's Google login and third-party cookies.
- **Publishing from Drive**: a draft tab picks its video (`VideoSourcePicker`): one of the song's bound videos — the first that fits the platform is preselected, unfit ones are marked ⚠ and warned about — or "a file from this computer". From Drive the browser only drives the loop (`admin/src/deliver.ts`, `VideoSource`); `admin/worker/distribute/drive-relay.ts` reads each byte range from Drive (`driveRange`) and passes it on: `POST /api/releases/:id/youtube/drive-chunk` (8 MiB into the resumable session; 308 → next offset), `…/tiktok/drive-chunk` (the TikTok chunk plan), `…/instagram/drive-part` (an R2 part, then the usual container). Only a file in `song_videos` of the release's song can be read; ~3 subrequests per chunk. Drive API and Worker traffic are free. Verified on YouTube (Oct 2026).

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
8. The ui package has its own build-ready setup (TS config, entry points). For now the app may consume source directly through Vite; when extracting, add a library build (Vite library mode or tsup) and publish.

Where things go:
- Generic, reusable UI (buttons, inputs, cards, layout, typography, theme) → `@wesang/ui`
- Disco ball and other 3D views → the app (they are product features, not design-system parts). Can become a separate package later if needed.

## Data model

`items`: id, kind (`profile` | `song`), title, description, thumbnail_key (R2) + cover_width / cover_height, frame_keys, preview_video_key, is_published, published_at, tags, sort_order, drive_folder_id / drive_folder_name, created_at, updated_at.
`item_links`: item_id, platform, url, sort_order (nullable, per-item override). One link per platform per item.
`platforms`: id, label, sort_order (global priority).
`posts`: a song on one platform — its own title / description / tags / options, status (`draft` / `sent` / `published`), remote_id / remote_url, published_at, account_id. One per song and platform.
`song_videos`: the Drive files confirmed for a song — file_id, name, path, mime_type, size, duration, width / height, md5, modified_time.
`releases` + `release_targets`: the upload log (one release = one publish, a target per platform with its status, error and result).
`connections`: one connected account per platform — account name and id, encrypted tokens.
`post_snapshots`, `youtube_daily`, `stats_runs`: statistics (see Statistics).
`settings`: key → JSON (below).

Link order rule: links with `item_links.sort_order` first (in that order), then the rest by `platforms.sort_order`. Platforms an item has no link for are skipped. The API returns `item.links` already ordered — `links[0]` is the default everywhere. The admin edits the global priority (Settings → Platforms, drag); per-item override exists in the schema, UI for it is optional/later.

Site settings: `settings` table (key → JSON), defaults in `@wesang/shared` `DEFAULT_SETTINGS`; public `GET /api/settings` returns only `PublicSettings` (what the site uses: `wallFrameSpeed`), admin `GET` / `PUT /api/settings` the whole `SiteSettings` (accounts, templates, Drive root folder…). A new setting = add it to `SiteSettings`, defaults, `settingsFromRows`, `validateSettings` and its place in the admin (the Settings page, or a platform's ⚙ dialog `PlatformSettingsDialog`) — no migration.

Schema: `migrations/0001`–`0013` — `0001` items, `0002` item_links + platforms, `0003` more platforms, `0004` `items.cover_width/cover_height` (read from the file header on upload), `0005` `frame_keys`, `preview_video_key`, `0006` settings, `0007` `is_published`, `0008` `connections`, `releases`, `release_targets`, `0009` `clip` → `song` (a table rebuild that keeps `item_links` / `releases.item_id` via backup tables — D1 cannot turn foreign keys off, and dropping a parent runs its ON DELETE actions), `0010` `posts` (filled from the existing platform links and finished uploads), `0011` `connections.account_id`, `posts.account_id`, `0012` `items.drive_folder_id` / `drive_folder_name`, `song_videos`, `0013` `post_snapshots`, `youtube_daily`, `stats_runs`. `/media` serves byte ranges (video). The public API contract (camelCase, `thumbnailUrl` instead of the R2 key) lives in `@wesang/shared` (`packages/shared`) and is used by the Workers and the apps. Import it only as `@wesang/shared`.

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
6. ✅ Real data on the site: published songs with covers exist (Oct 2026), so the demo data no longer shows. Left: delete the demo fallback (see Notes)
7. ✅ Publishing: songs as the core record, a tab per platform (YouTube, TikTok, Instagram), new song from a platform, checks against the platforms, per-platform settings and templates, the compatibility registry, the songs' videos on Google Drive (binding, player, publishing from Drive)
8. More views, polish; next platforms (Facebook Page, Vimeo); DistroKid stats

## Open questions

Decisions postponed on purpose. Revisit before the step they block.

- **Profiles on the site.** Profiles (channel links) appear only in the list view; the disco ball shows songs only. Where should profiles live — a row of logo buttons in the header, a separate view, tiles on the ball?
- **Songs without a cover on the ball.** Today they get an accent-coloured tile. Alternatives: hide them from the ball, or render the title on the tile.
- **More than 80 songs.** The ball has 80 tiles; extra songs are silently not shown. Options: bigger sphere (detail 2 = 180 tiles, smaller images), pick latest 80, or paging / shuffle.

- **Login methods.** Admin login is Cloudflare identity only. Add One-time PIN and/or Google in Zero Trust and switch the Access policy to "Emails = 4eugene@gmail.com".
- **Custom domain.** Not planned yet. Nothing blocks it as long as the "never hardcode the host" rule holds. When added: route it to Worker `hi` and put Access on it too.
- **Light theme.** Tokens are dark only. Decide whether to add a light mode (`prefers-color-scheme`, separate semantic token set) before the design system grows.

## Notes for later

Not urgent; technical reminders.

- **Remove demo data** (`src/data/demoItems.ts` + the fallback in `App.tsx`): real songs with covers exist now, so it is dead code.
- **Per-item link order UI** in the admin (schema and API already support `item_links.sort_order`).
- **Tests.** None automated yet; checks so far were ad-hoc Playwright / curl scripts. Good first candidates: Vitest for `@wesang/shared` validation and the link-order SQL; a Playwright smoke test for the disco popover and the admin editor.
- **Keep duplicates in sync:** `/media` handler (`worker/media.ts` ↔ `admin/worker/media.ts`), settings reads (`worker/settings.ts` ↔ `admin/worker/settings.ts`), build info in both `vite.config.ts`, devDependency versions in root and `admin/package.json`.
- **Periodic upkeep:** bump `compatibility_date` (both Workers, now 2026-10-06) after reading the changelog; update dependencies (`npx npm-check-updates --workspaces --root`); move to the next Node LTS when it lands (Node 26 LTS is due late Oct 2026).
- **Backups:** D1 Time Travel allows point-in-time restore (`wrangler d1 time-travel`); check retention on the current plan before relying on it. R2 has no versioning here.
- **R2 orphans:** if the DB update fails right after an upload, the new object stays unreferenced (rare). A cleanup script could compare `items/` keys with `thumbnail_key`.
- **Publishing — ideas**, roughly by value (YouTube, TikTok inbox drafts and Instagram Reels work; see the Publishing section):
  - **Cover and frames after the first YouTube upload**: today the song gets them later by hand (Fill from link / Fetch missing frames). Could poll YouTube until processing ends and fetch them automatically.
  - **TikTok draft → its video automatically**: today "Attach to" in New song from TikTok links a posted draft by hand; could match `video.list` by time after the draft was sent.
  - **Audit of all songs at once**: a Settings button running the post check over every published post and listing the problems (batch `videos.list` by 50 ids to save quota).
  - **Instagram safety**: it publishes at once. A confirmation step before Publish on Instagram, and the token expiry (60 days unused) in Settings → Platforms.
  - **Scheduling for TikTok / Instagram**: their APIs have none. Would need our own scheduler (Cron Trigger + the file kept in R2 until then; storage cost).
  - **TikTok without the relay**: check whether TikTok's upload URL allows CORS; if yes, the browser could PUT chunks directly (like YouTube) and skip the Worker.
  - **Next platforms**: Facebook Page (unpublished / scheduled uploads possible; title + description editable later), Vimeo (OAuth, browser-direct upload, privacy). Suno: no API. X: no free tier for new developers since Feb 2026 (~$0.015 per post, ~$0.20 with a link, prepaid) — postponed.
  - **Never needed so far**: TikTok review / production and Meta Go Live / App Review. Revisit only if someone else must connect their account.
  - **R2 leftovers**: incomplete multipart uploads are aborted by R2's default lifecycle (7 days) — check the bucket lifecycle rules if `distribute/` ever grows.
  - **Costs to keep in mind**: R2 egress is free, storage 10 GB free then $0.015/GB-month — never keep original videos (R2 only while Instagram needs a URL). Workers free plan: 10 ms CPU per request; the chunk relays (TikTok, Drive → platforms; pure streaming) fit so far. Paid alternative without own code: cross-posting APIs (Ayrshare, upload-post, Buffer…), ~$20–50/month. A Drive link is no Instagram source URL (interstitial page for large files): Instagram always goes through the temporary R2 file.
- **We Sang tab as the source of truth (intent, Oct 2026 — nothing decided).** The song's own record will likely become the source of knowledge for every platform tab: templates, the tags spread per platform, and what the imports fill in today. Keep new features pointing that way (data flows from the song to the posts, not between posts).
- **Frames captured from our own videos — researched, frozen (Oct 2026).** Possible: the admin's player plays a same-origin stream, so a paused frame can be drawn to a canvas and saved (JPEG / PNG at the video's own resolution). Where it could go: the song's cover and its hover frames on our site (R2) ✅; a YouTube custom thumbnail ✅ for regular videos (`thumbnails.set`, JPEG / PNG ≤ 50 MB, 50 quota units, our scopes suffice; the channel must be phone-verified — "intermediate features" — else 403); YouTube Shorts ❓ (unofficial: settable by API but shown mainly on the channel page / search / embeds; Studio's Shorts thumbnails are YPP-only); YouTube's three auto stills ❌ (generated by YouTube, not replaceable); Instagram ✅ only at publish (`cover_url` or `thumb_offset`, not changeable afterwards); TikTok ❌ for inbox drafts (cover chosen in the app). Idea when unfrozen: "Capture frame" in the player → a strip of frames → Set as cover / Use for hover / Set as YouTube thumbnail / Use as Instagram cover. What we already have: YouTube's three auto stills (`i.ytimg.com/vi/<id>/maxres1–3.jpg`) copied to R2 as hover frames and `maxresdefault.jpg` as the cover — public / unlisted videos only (a private video's images are not reachable).
- **Tags against the registry:** check YouTube tags with `text.tagsTotalChars` (500 in all; commas count, a tag with a space counts two extra quotes) when saving / publishing a YouTube tab; more registry-driven text checks as they appear.
- **DistroKid (Eugene distributes audio there, Musician plan) — findings Oct 2026, nothing built yet.**
  - No public API for artists. DistroKid has an internal / partner API only. Unofficial wrappers (reverse-engineered iOS app) exist — do not use: fragile, likely against the terms, risks the paid account that carries all audio distribution.
  - **Bank export = the useful part.** Bank → "See excruciating detail" → Download (TSV): store, artist, release / track, ISRC, UPC, quantity (streams / downloads), country (`OU` = outside the US), net earnings USD. Lag 45–90 days → monthly picture, not daily. Idea: admin "Stats" section — upload the TSV once a month, store rows in D1 (re-uploading a period must not duplicate), show streams / earnings by track, store, country, month and trends. Free, no API. Needs a real file first to confirm the columns; never commit such files (income data).
  - **HyperFollow pages** (public page per release with links to every store): paste the URL in the admin → add the store links (+ cover) to a song, or create it. Check a real page's structure first.
  - **Not available anywhere:** fresh daily streams live only in Spotify for Artists / Apple Music for Artists — no API. Spotify Web API gives the catalogue (tracks, covers, dates, ISRC), no stream counts; its developer-mode rules were tightened in 2026 — re-check before use.
  - Cross-platform link lookup: Odesli (song.link) API went key-only in 2026 (keyless calls answer 401); alternatives exist (e.g. MusicLink, free tier) — verify before relying on any.
- **YouTube API locally (for debugging the import / fetches):** Eugene can add `YOUTUBE_API_KEY=…` to `admin/.dev.vars` (git-ignored). Claude must never read that file or print the key — only run the dev server that uses it. Without it, YouTube calls locally return the "no key" state.
- **Local dev quirks:** start the public dev server before the admin one (shared local state, SQLite lock on simultaneous start). A root `vite build` leaves `.wrangler/deploy/config.json`; a manual `wrangler deploy` in `packages/ui` then refuses to run — delete that generated file (CI is unaffected).
- **Wall: infinite loading / paging** once there are many songs (today all items load at once).
- **TikTok "Fill from link":** TikTok's oEmbed gives no caption / thumbnail. We have the `video.list` scope now, so a TikTok link of our own account could be filled from it (not built).
- **Hover previews on mobile** (no hover): play when the panel is open after a tap, autoplay in view, or not at all — decide.
- **Cover size from EXIF:** JPEG orientation is ignored when reading the size; a rotated phone photo could get swapped width/height.
- **Storybook as tests:** `@storybook/addon-vitest` can run every story as a browser test (incl. a11y checks) — a cheap way to get the first automated tests.
