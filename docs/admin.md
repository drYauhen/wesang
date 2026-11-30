# Admin

Worker `admin` (workspace `admin/`) at `admin.wesang.workers.dev`. Only Eugene uses it. Same D1 database as the site; migrations in the root `migrations/`. The public Worker `hi` has no write endpoints.

## Access

- The whole Worker is behind Cloudflare Access (Zero Trust team `late-darkness-8fb3`; login: Cloudflare identity, more methods in [open-questions.md](open-questions.md)). The Worker also verifies the Access JWT (`admin/worker/access.ts`: signature, issuer, audience, `ADMIN_EMAILS`) and fails closed. `ctx.access` is not used: Workers with static assets do not get it.
- Local dev: `DEV_ADMIN_EMAIL` in `admin/.dev.vars`, honoured on localhost only.
- **Session end:** every API request carries `X-Requested-With: XMLHttpRequest`, so Access answers 401 instead of redirecting; requests also use `redirect: 'manual'`. A 401 or a redirect → `sessionEnded()` (`session.ts`) → the **Your session has ended** modal: Sign in again (reloads; unsaved edits ask first) or Sign in in a new tab (keeps the edits). Chunked uploads do the same.

## Agents (MCP)

`/mcp` (`admin/worker/mcp.ts`; MCP SDK `WebStandardStreamableHTTPServerTransport`, stateless, JSON answers) lets agents press the admin's buttons. Why and what next: [the brief](briefs/2026-11-02-agents-talk-to-the-app.md); how agents use it: [workflow.md](../media-kit/app/workflow.md); how they connect: [mcp.md](../media-kit/app/mcp.md).

- **Who gets in** (`requireAgent` in `access.ts`, `/mcp` only):
  - the admin's email — the **Claude desktop app's** connector signs in so, by OAuth through Access (Eugene logs in once in the browser; its calls are logged as his);
  - an **Access service token** (`wesang-agents`; the Access application has a Service Auth policy): its JWT's `common_name` must be in the secret `ADMIN_SERVICE_TOKENS`. `requireAdmin` wants an email, so the token opens nothing else. Clients send `CF-Access-Client-Id` / `CF-Access-Client-Secret` from Eugene's environment (`WESANG_ACCESS_CLIENT_ID`, `WESANG_ACCESS_CLIENT_SECRET`); Claude Code: `.mcp.json`.
- **Tools** (each reuses the route's code):
  - `list_songs`; `song_status` — a song's `songs.json` record as of now.
  - `list_profiles` — the folder profiles registry ([profiles.md](profiles.md)); reads only.
  - `list_tags` — the tag library as `tags.json` ([tags.md](tags.md)); reads only.
  - `update_tag_library` — tags added, edited or removed one by one (`planTagChanges`, the rest and the categories kept): without `apply` the diff, `stillUnknown` and a fingerprint; with `apply` + the fingerprint (after Eugene's yes) the library is replaced by the result, the one before kept as a version (Restore undoes it).
  - `import_tag_library` — a whole `tags.json` from `_WeSang/tags/<file>` (`planTagImport`), the same two steps and write as `update_tag_library`; categories change this way.
  - `check_link_page` — re-reads a HyperFollow / SoundCloud page or an X post (`post`: its label or link), as its tab does.
  - `add_post_link` — + Platform → (a link) / + X post (`addNewLink`): an agent hands over a post it made (X, Kling: right after posting, with the clip's label; source `agent`); checked at once (Kling: never). The same link twice, or a second page of a one-page platform, is only reported.
  - `load_package` — Load from the package + Refresh drafts (`admin/worker/drive/package-load.ts`): without `apply` shows the changes (fields, drafts with `handEdited`, new links) and a `fingerprint`; with `apply` + that fingerprint writes them, refused when the plan changed since. Drafts only (hand-edited too, unless `keepDrafts`); the title only reported.
  - `load_package_links` — Load from the package → Links (`applyPackageLinks`): new links added and read; a changed one is only reported.
  - `sync_posts` — each post's check (`checkAndRecord`) for the posts that went out, of a song and/or a platform: visibility now, a sent post found posted; differences reported, never written. `SYNC_PER_CALL` (8) a call, then `remaining` + `after` to go on.
  - `find_codes` — `findMissingCodes` and `findMissingTracks` for one song (see Release); what the song has is left as it is.
  - `check_song_folder` — reads only: what a library folder would give a new song, and `missing` (what good practice still wants).
  - `create_song_from_folder` — New song from a folder, on the server (`admin/worker/drive/new-song.ts`): hidden, filled from the package, all videos bound (`bindSongVideos`) with the covers named for each, the `[Cover]` at 1024 px (Images binding, `shrinkCoverBytes`), the package's links taken in and read, then the codes looked for (queued). Refused for a song or folder already in the app, or an unusable package.
  - `bind_video_covers` — each bound video's covers set to the folder's `[CoverVideo…]` named for it (`bindVideoCoversByName`); lists covers named for no video.
  - `take_cover` — only on Eugene's request: the song's cover replaced by its folder's `[Cover]` (`coverFromFolder`).
- Nothing is published, replaced (except `take_cover`, and `load_package` after Eugene's yes; `sync_posts` keeps what the platforms say, as a check does) or removed; a song is created hidden.
- A tool that changed something has `songs.json` written after it, through the queue `admin-jobs` (`admin/worker/jobs.ts`; never from local dev) — see [development.md](development.md) → Subrequests.

## Songs

A song (`items.kind = 'song'`) is the core record of one piece of music: title, description (the `{body}` of the templates), tags (from the tag library — [tags.md](tags.md)), date, cover, hover frames, links, posts (`posts`), uploads (`releases.item_id`), videos on Drive (`song_videos`). The other kind, `profile`, is unused ([ideas.md](ideas.md) → Profiles).

### The songs list

- A row (`SongSummary.tsx`, also the song switcher's item): small cover, title (one link; muted when hidden), 👁 when on the site, the platforms' icons, ⋯ with **Hidden on the site** (a toggle) and Delete….
- Publish / hide: `items.is_published`. A hidden song may have no title ("Untitled song"); publishing needs one (`PUT /api/items/:id/published` answers 409). The public API returns published items only. Manual new items default to published; songs from a platform or a folder start hidden.
- **Find a song** (`SearchField`, `titleMatches` in `songFilters.ts`): narrows the list as you type, by the title (case, accents, punctuation aside), with the quick filters; kept in the URL (`?q=`). The song switcher (the song page's title) has the same field at its top (`MenuButton` `search`): it takes the focus, Enter opens the first match.
- **Quick filters** (`songFilters.ts`, `FilterChip`): a chip per publishing platform and per link platform; a press steps off → **Not public on X** → **Public on X** → off; several combine; kept in the URL (`?not-public=youtube&public=instagram`). "Public" = a post there is public as the platform last said (`postVisibility`: `posts.visibility` from a check or the statistics run, else what we sent); anything else is "not public", and each row says why. Reads `GET /api/post-reach` (no platform calls). Drag still works when filtered.

### The song's editor

- Routing: React Router 8 (`admin/src/router.tsx`): `/`, `/items/new`, `/items/<id>`, `/items/<id>/<tab>`, `/items/<id>/<tab>/<post>`, `/items/import/<platform>`, `/settings` (OAuth callbacks return to `/settings?connect=<result>`). `App.tsx` loads items and platforms once (`useAdmin()`); React Aria's `RouterProvider` makes `href` components navigate client-side; `/api/*` hrefs are full page loads; external URLs pass `useAppHref` untouched.
- **Save saves and stays**, Close leaves, unsaved edits ask before leaving (`UnsavedGuard`). Main actions sit in `StickyActions` (float at the window's bottom until the form's end is in view); the button with unsaved edits shows the dot (`Button isDirty`). A new long form does the same.
- A new song's editor shows the same blocks as an existing one's: what is chosen before the first save waits in `pendingMedia.ts` (cover, preview video, Drive folder and files) and is applied right after it.

### New song

Songs → **New song** (`NewSongDialog.tsx`): from a Drive song folder (the usual way) or empty; ▾ From YouTube / Instagram / TikTok.

- **The folder list**: not in the app yet on top (latest changed first); already in the app folded below — **bound** to a song (by folder id: Open song only) or with the **same title** as an unbound song (`sameTitle`: Open song, or Create anyway). Each row shows a cover: a bound folder its song's small cover, the others their `[Cover]` as Drive's thumbnail (`GET /api/drive/song-folders/covers`, `folderCoverFiles`: one listing for 40 folders; `GET /api/drive/thumbnails/:fileId?v=<modifiedTime>` proxies Drive's `thumbnailLink` at 96 px, browser-cached for a week). Nothing is stored.
- **From a folder** (`songFromFolder.ts`, in the browser): `GET /api/drive/folders/:folderId/contents` → the song created hidden from the package (else the folder's name) → bound with all its videos and the covers named for each → the first `[Cover]` (`GET /api/items/:id/drive-cover/:fileId`) brought to 1024 px and uploaded. Then **toasts**: what was filled, and what to check (several or small covers, several or no videos, no or invalid package, video covers named for no video, a failed step — the song stays).
- **From a platform** (`SourcePage`, `admin/worker/sources.ts`): lists the platform's own videos, the ones no song has first (**New**). Choosing one creates the song (hidden) with what the platform knows — title, text, date, tags, cover (+ YouTube frames) — plus its link and a published post.
  - YouTube: the channel's OAuth token (private / unlisted too), else `YOUTUBE_API_KEY` + the project channel (public only); Shorts (≤ 3 min and `/shorts/<id>` answers 200) get a Shorts link.
  - Instagram: `/me/media`; title = the caption's first line without hashtags, hashtags → tags, cover from `thumbnail_url`.
  - TikTok: `POST /v2/video/list/` (public only). A song whose TikTok draft still waits shows under `waiting`: **Attach to** gives that post the link instead of a duplicate song.
  - One video per request (subrequest limit).

## The song's release

We Sang tab → **Release** (`ReleaseField.tsx`, `admin/worker/release.ts`).

- **Codes**: ISRC (the recording) and UPC (the release) from DistroKid, normalized (`QT6HY2614304`; 12–13 digits).
- **Find codes**: the song's title among the artist's releases on Deezer (Settings → **Stores** → Deezer artist, `deezerArtist`, ours `413525481`; Deezer's search misses a new artist with a common name, the album list does not) — releases titled like the song, else the newest ten opened — listed with cover, type, date, codes and label; **Use these** fills the form, Save keeps them. Only once the release is on Deezer.
- **Codes by themselves** (`findMissingCodes`, queue job: after the daily pass, after `create_song_from_folder`, and the tool `find_codes`): a song out (a submission day or a HyperFollow page) without codes is looked for among releases titled like it; one pair → saved and the stores asked; several → left for Find codes; none → tried the next day. At most 5 a run.
- **Check the stores**: Deezer `track/isrc:<ISRC>` and Apple `itunes.apple.com/lookup?upc=<UPC>` (US store; asked from the browser by `askApple` and sent along — Apple has refused the Worker with 403). The answer is kept on the song (`items.release_check`, per store: found, title, artist, small cover hot-linked, link, and the facts for `songs.json`: release title, type, date, genre, length, explicit) and shown at once. New codes drop it.
  - **Copyright** (read-only): Apple's `copyright` line, else Deezer's album label; one value for the song.
  - **First seen** (`firstSeenAt`, `withFirstSeen`): when a check first found a store after an earlier one had not.
  - **Use as cover** next to a store makes its cover the song's (imported at 1024 px).
- **Song on YouTube** (`items.youtube_track`): the release's Art Track — the video YouTube makes from what DistroKid delivers, on the artist's "- Topic" channel (merged into the Official Artist Channel; YouTube Music plays the same id). Pasted (a link or the id), or found by its title: **Find on YouTube**, and by itself (`findMissingTracks`, queue job `find-tracks`: after the daily pass and `create_song_from_folder`; in `find_codes` too) for songs out without it — YouTube Data API `search.list` on the Topic channel (Settings → **Stores** → YouTube Topic channel, `youtubeTopicChannel`), 100 quota units each, at most 3 a run; kept only when one video carries the title. A YouTube description links to it (`{song}`); `songs.json` gives it as `release.youtube` and `release.youtubeMusic` (`music.youtube.com/watch?v=…`, the HyperFollow page's YouTube Music link). Amazon Music and Spotify links: no source (no public API; song.link's API closed its keyless access, Oct 2026).
- **Asked again by itself** (`checkReleases`, daily pass): every song with codes, daily while a store lacks the release, weekly once past Attention's wait, then monthly (`FOUND_DAYS`). When Apple refuses, its last answer is kept.
- **Submitted to DistroKid** (read-only, `items.release_submitted_on`): the package's `release.submittedOn`, taken whenever the app reads the package (`songPackage`) and by the daily pass for new songs not in any store yet (`readSubmissionDays`, 10 a pass). Attention's clock starts there.
- Spotify needs keys for a code lookup — not used. The release's HyperFollow page: [publishing.md](publishing.md) → Link platforms.

## Attention

A bar under the header (`AttentionBar.tsx`, `GET /api/attention`, `admin/worker/attention.ts`) for what should have happened by now and did not. The rules live in `packages/shared/src/attention.ts`, so the bar, `songs.json` and `song_status` say the same.

- **The clock**: the submission day, else the earliest release date a store reports (`releaseStart`); the wait is **Settings → Attention → Wait (days)** (`attention.graceDays`, default 5).
- **Problems** (`critical`), past the wait:
  - **store-late** — an expected store (the HyperFollow page's six) without the release, asked of the store itself where it can be (Deezer and Apple by the codes, iTunes by Apple's answer, YouTube Music by a found Art Track; `STORE_CHECKS`), else known from the page's links (Amazon Music: no public API; YouTube Music while no Art Track is found);
    DistroKid's own links (`StoreSpec.byDistributor`: Spotify, Apple Music, iTunes with the page, Amazon Music days later) missing from the page: a store-late of its own — check the release in DistroKid, never add it by hand;
  - **page-link** — the store has it, the page does not link it (YouTube Music, Deezer: ours to add); only once DistroKid's links are all on the page (`distributorDone`), so we never edit a page DistroKid is still filling;
  - **page-late** — no HyperFollow page, or an unfinished one (once DistroKid is done).
- **At once**: **page-gone** — a HyperFollow / SoundCloud link whose visibility is `gone`; **page-double** — a store on the HyperFollow page twice (ours added before DistroKid's own came): remove ours.
- **At once**: **playlist-missing** — YouTube refused to add a song's video or Art Track to its role playlist, or the playlist is gone from the channel ([publishing.md](publishing.md) → YouTube playlists).
- **A task** (`warning` when the bar has only tasks): **page-ready** — the release is in every expected store (DistroKid's links all on the page), there is a public YouTube video of the song and a description, but the page lacks the video or the bio; our missing store links join the same edit. It replaces page-late and page-link while it holds.
- **A task** too: **comment-missing** — a post public for 12 hours without its first comment ([publishing.md](publishing.md) → Comments).
- **Quiet, at the end**: **no-date** — codes or a HyperFollow page but no day to count from.
- Song names are links. A line goes when fixed, or by **⋯ → Known, don't show…** (keys `<kind>:<song>:<store or page>` in the settings key `attentionKnown`; agents do not see it either); **Settings → Attention** lists them with **Show again**. The bar folds (▾, this browser).
- The song's page shows its own lines under Release; both read one copy (`attentionStore.ts`), refreshed on a page change, a return to the tab, and when the song changes.
- Past the wait, the daily pass asks about a missing store or an unfinished page weekly instead of daily (`OVERDUE_DAYS`).

## Publishing reminders

A bar under the header when a platform went quiet or got too much today; rules in Settings → Publishing reminders — [posting-cadence.md](posting-cadence.md) → The reminder.

## Dangerous actions

In a ⋯ menu (`MoreMenu`), in the danger colour (`MenuItem isDanger`, trash `Icon` for a delete), apart from toggles (`MenuSection` + `MenuSeparator`), always confirmed (`ConfirmModal.tsx`, Cancel focused). Today: Delete… (songs list), Remove the cover…, Remove frames…, Remove video… (Preview), Unbind folder… (Videos), Disconnect… (Settings → Platforms), a post's actions ([publishing.md](publishing.md)). Removing a row while editing a form is editing, not one of these.

## Covers and images

- Stored in R2 (`wesang-media`, binding `MEDIA`), key `items/<id>/<uuid>.<ext>`, served by both Workers at `/media/<key>` (immutable; same handler in `worker/media.ts` and `admin/worker/media.ts`). Own copies: no CORS trouble for WebGL. Images of hidden items are served too (random UUID keys).
- Upload checked by magic bytes (JPEG / PNG / WebP / GIF / AVIF), max 5 MB; at most 1024 px (`coverImage.ts` in the browser, JPEG ~0.86; `shrinkCoverBytes` on the server). Deleting an item deletes its images. A click on the preview opens the stored cover with its size.
- Square, like a release's (the admin and the site's details show them 1:1, `object-fit: cover`; the wall keeps a cover's own proportions).
- **Small covers**: every stored cover (`storeCover`) gets a 128 px WebP copy (`makeSmallCover`, Images binding `IMAGES`; `items/<id>/<uuid>-small.webp`, `items.cover_small_key`). Lists show it as `Thumbnail` (`smallCoverUrl`: the copy, else the cover). A failed copy leaves NULL; Songs → **Make small covers (n)** fills the gaps. `Thumbnail` states (`data-state`): loading, loaded, empty, error.
- **Fill from link** fills an empty title / description / date and finds a cover; **Fetch from link** replaces the description. oEmbed without keys (YouTube incl. Shorts / Music, best still `maxresdefault.jpg`; Vimeo with description and date); YouTube's description and date need `YOUTUBE_API_KEY` (optional). TikTok's oEmbed gives no caption or thumbnail. Images are imported only from those platforms' hosts. A manual upload always wins.
- Platforms = the `platforms` table; ids match `BrandIcon` ids (Simple Icons, CC0); unknown ids get a link icon.
