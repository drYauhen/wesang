# Admin

Separate Worker `admin` (workspace `admin/`) at `admin.wesang.workers.dev`, protected as a whole by Cloudflare Access (Zero Trust team `late-darkness-8fb3`). The Worker also verifies the Access JWT (`admin/worker/access.ts`: signature, issuer, audience + `ADMIN_EMAILS`), fails closed. `ctx.access` is not used: it is not passed to Workers with static assets. Local dev: `DEV_ADMIN_EMAIL` in `admin/.dev.vars`, honoured on localhost only. Same D1 database; migrations stay in the root `migrations/`. The public Worker `hi` has no write endpoints at all.

Login: Cloudflare identity for now (more methods: see [open-questions.md](open-questions.md)).

**Songs are the core record.** A song (`items.kind = 'song'`, renamed from `clip` in `0009`) is the global record of one piece of music: title, description (the `{body}` of the description templates), tags, date, cover, hover frames, its links on every platform, its posts on every platform (`posts`), its uploads (`releases.item_id`) and its videos on Google Drive (`song_videos`). Profiles (channel links) are the other kind. Later the song grows: audio releases (DistroKid / HyperFollow links), stats by ISRC…

Routing: React Router 8 (data mode, `createBrowserRouter`; `admin/src/router.tsx` has the route table). `/` items list (`?kind=profile`), `/items/new`, `/items/<id>`, `/items/<id>/<tab>`, `/items/<id>/<tab>/<post>`, `/items/import/<platform>`, `/settings` (OAuth callbacks return to `/settings?connect=<result>`); unknown paths redirect to `/`. `App.tsx` is the shell: loads items + platforms once and shares them with the routes through the outlet context (`useAdmin()` in `adminData.ts`); `RouteViews.tsx` connects the pages to that data and the URL. React Aria's `RouterProvider` (re-exported by `@wesang/ui`) makes every `href` component (LinkButton…) navigate client-side; `/api/*` hrefs stay full page loads (OAuth starts); external URLs (`https:`…) pass `useAppHref` untouched (React Router's `useHref` would make them app paths). No loaders yet — add them if a page needs its own data.

**A new item's editor shows the same blocks as an existing one's** (cover, hover preview, a song's Drive videos): they hang on the item's id, so what is chosen before the first save waits (`pendingMedia.ts`: the cover file over the link's preview, the preview video, the folder + checked files) and is applied right after it; failures there are not fatal (the item exists; redo the step).

The item editor (a profile, or a new item) works the same way: **Save saves and stays**, Close leaves, unsaved edits ask before leaving (`UnsavedGuard`).

Publish / hide: `items.is_published`. A hidden item may have no title (a new song starts empty: Items → **New song** creates it at once, hidden, and opens its page; the admin shows "Untitled song"); publishing needs one (the form's rule, and `PUT /api/items/:id/published` answers 409). The public API only ever returns published items (hidden = 404). Admin list: Hidden badge + Publish / Hide; editor switch. Manual new items default to published; songs created from a platform ("New song from…") start hidden.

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
  YouTube description + date need the YouTube Data API v3 (`YOUTUBE_API_KEY` secret on the admin Worker, optional — see the [README](../README.md)).
  TikTok's oEmbed sends only the player HTML since 2026 (no caption / title / thumbnail).
  The Worker imports images only from those platforms' image hosts. Manual upload always overrides.
- covers are shown 3:4 vertical, centered, `object-fit: cover` (YouTube thumbnails are 16:9 — only the centre survives; upload a custom image when that crops badly)
- platform list = `platforms` table; ids match `@wesang/ui` `BrandIcon` ids (logos from Simple Icons, CC0). Unknown ids get a neutral link icon
