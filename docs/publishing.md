# Publishing (admin)

## The song page

`/items/<id>/<platform>/<post>` (`SongPage`).

- **Tabs**: **We Sang** first (`site`: the song itself — title, description, tags, cover, frames, links, Drive videos), then **one tab per platform** the song has posts on, and inside it **a sub-tab per post** (`posts`, several per song and platform). `/items/<id>/<platform>` opens the platform's newest post.
- **The tabs are icons, all to the left** (a house for We Sang, the platform's logo), each named by a tooltip — `Tab tooltip` of `@wesang/ui`: after a pause on hover (none while the pointer only passes; once one shows, its neighbours at once), on keyboard focus, Escape hides it — and for screen readers by a visually hidden label.
- **A post**: its own title (where the platform has one), text, tags, options, status `draft` / `sent` / `published`, link, date, its video (`video_file_id` + `video_name`), and our **label** ("Teaser", "Clip v2"; empty → `#1`, `#2`…; on publish it takes the video's free marks, `[Video, Teaser, 9x16]` → `Teaser`).
- **+ Platform** adds the first post on a platform, **+ <Platform> post** (e.g. + TikTok post) another one there, both filled from the song.
- Every panel stays mounted (`TabPanel shouldForceMount`, inactive = `inert`), so unsaved edits survive a switch; a panel's requests wait for its first visit. A tab with unsaved edits shows ●; leaving the song asks first (`UnsavedGuard.tsx`: `useBlocker`, `beforeunload`), also via the title's song switcher or Close.
- **Save saves the current tab and stays**; Close leaves.

## A post's life

- **Draft** (`PostPanel`): **Fill from the song**, the platform's fields (`PlatformSpec.text`: TikTok / Instagram have no title or tags field), a character counter, the video (a Drive video of the song or a local file — [google-drive.md](google-drive.md)), **Publish on <platform>**, Save draft. A failed publish leaves a draft.
- **Drafts by default wherever the platform has them** (Eugene: every post is looked at before it goes public): YouTube Private, TikTok the inbox, Facebook `DRAFT`; Instagram has none (a trial reel is the closest).
- **A second yes**: Publish asks in a modal when the post would be public at once (`publicAtOnce`: Instagram always; YouTube Public without a schedule; Facebook "Public right away"), when the video does not fit the platform (`sourceProblems`: the registry's limits, by Drive's facts or the local file's), or when its cover has other proportions than the video. Cancel is the default.
- **One publish = one upload** (`releases` + `release_targets`, `GET /api/releases?itemId=`; a target knows its post, `release_targets.post_id`). A finished upload updates the post (`recordPost`) and adds the public link to the song. The cover and frames come later (Fill from link / Fetch missing frames: YouTube needs time).
- **Published**: read-only ("what went out"). **Show this one on the site** makes its link the song's link on that platform (one per platform; a new post never replaces it by itself).
- **Edit** where `editableAfterPublish` (YouTube): reads the video back (`GET …/remote`), then **Update on YouTube** (`videos.update`; `youtubeUpdateBody` sends the current writable fields with our changes, since the API replaces a whole part). TikTok / Instagram can never change. A published YouTube video's file can never be replaced.
- **⋯ menu** (each confirmed): Remove draft…, Remove from the song… (forgets it here, with its statistics; it stays on the platform), **Back to draft…** (`{ status: 'draft' }`: a sent post that never showed up, or a published one gone from the platform — the server asks the platform again first; remote id, link, date, video facts, site link and statistics go; published again from the draft), **Delete on YouTube…** (`videos.delete`, 50 units; then a draft the same way). TikTok cannot delete through the API; Facebook can (not built). The tab remounts on a new status, so these report in a toast.

### The check

A published tab compares the post with the platform on open (`GET …/check` → `PostCheck`: ok / changed / missing / other-account / unchecked; cached 10 min in the browser).

- YouTube: the video exists, is the connected channel's (`snippet.channelId`), title / tags / made for kids / description match. A visibility changed on YouTube (sent private, made public by hand) is taken into the post's settings (`privacy`, `publishAt`), not reported; a public video's publish time becomes YouTube's `snippet.publishedAt` (when it was made public). The statistics runs do the same for every YouTube post (`followYoutube`). It also reads the frame and length once (`part=contentDetails,fileDetails`, `youtubeShape`, kept in `posts.remote_video`). **Take YouTube's version** (`POST …/adopt`) pulls their text and settings in.
- Instagram: the media exists, belongs to the connected username, the caption matches.
- TikTok: a **sent** draft is followed by its `publish_id` (`status/fetch`): `PROCESSING_*` = TikTok still takes the file (sending again only adds a second draft), `SEND_TO_USER_INBOX` = in the inbox, `PUBLISH_COMPLETE` with `publicaly_available_post_id` = posted publicly → the post becomes **published** with its link (`share_url`) and the song's link. A published post: `video/query` by id; the caption is compared by words (TikTok drops line breaks). What the app sets (AI label, cover…) cannot be read.
- Facebook: see Facebook below.
- Every connection stores its account id (`connections.account_id`), every post the account it went out from (`posts.account_id`); a post from another account is flagged.
- Every check stores the post's **visibility** (`checkAndRecord`, `posts.visibility`) for the songs list's filters.
- Cost: all free (an API over its limit only refuses until it resets). YouTube `videos.list` 1 unit of 10,000 a day (shared with the import's API key), an update 50; Instagram ~200 calls an hour; TikTok per-minute limits.

### Published by hand

The TikTok inbox upload is unreliable and TikTok's caption, cover and AI label are set by hand anyway, so a TikTok video is usually posted in the TikTok app. The tab gives the caption to copy and the checklist.

**Already on <Platform>?** (`PostFinder.tsx`, `GET …/posts/:postId/find`, `postCandidates` in `sources.ts`) — on a draft or sent tab of a platform whose spec is `findable` (YouTube, TikTok, Instagram): the account's videos on no song (the same listing as New song → From a platform), those with the song's title in their title or caption first, then the 10 newest others. For a video posted by hand, or one uploaded before the app. **Take it** saves link and id; TikTok and Instagram also take the caption (what went out), YouTube keeps the tab's text (the check shows what differs: Take YouTube's version, or Update). TikTok lists public videos only, YouTube private and unlisted too when connected. Not listed: paste its link in the field below (any platform's draft, or a sent post). Such a post gets `source` `hand`, then lives like any published post. A pasted Instagram link has no media id: its check cannot read it. Facebook: not built (no listing yet). A new platform: give it a listing in `platformVideos` and `findable: true`.

## Comments

A post's first comment (`PostComment.tsx`, `admin/worker/comments.ts`, rules in `packages/shared/src/comments.ts`; brief [2026-11-18-comments](briefs/2026-11-18-comments.md)):

- **The song's list** (`items.comments`, the package's `song.comments`, We Sang → **Comments**): as many as needed, discussed with Eugene before an agent writes them ([contract](../media-kit/app/contract.md#comments)). Load from the package and new songs from a folder take it.
- **The post's comment** (`posts.comment`): picked from the list (first words, and where each is already used), edited for the post, saved apart from its text (`PUT …/comment`). **Copy** for posting by hand; the length against the platform's `commentChars` (registry; only Instagram's is known, else the app's 2,000).
- **On the platform** (`posts.comment_id`, `comment_at`, `comment_by`): **Post on YouTube** (`commentThreads.insert`, 50 units; `…/comment/send`) → `app`; the daily pass (queue job `comments`, `findComments`, at most 15 videos, 1 unit each) finds the channel's own comment under public YouTube posts → `found` (its text becomes the post's when none was chosen); **Mark as posted** (`…/comment/posted`) → `hand`, for TikTok, Instagram, Facebook. Pinning has no API anywhere: always Eugene's, in the platform's app or Studio.
- **Attention → comment-missing** (a task): a public post on YouTube, TikTok, Instagram or Facebook, published 12 hours ago or more (`COMMENT_WAIT_HOURS`), the app knowing no comment; not for comments turned off (made for kids, Instagram's Allow comments off).
- `songs.json`: each post's `comment` and `commentPostedAt`.
- Not built yet: posting on Instagram and Facebook (their comment permissions need a reconnect), checking that a posted comment is still there.

## Texts and templates

- **Descriptions are plain text**: exactly what goes out is stored, sent, updated, read back and compared (TikTok: by words). Hashtags are part of the text on TikTok / Instagram / Facebook; YouTube has a tags field too, and its text carries the same hashtags.
- **One mechanism fills a tab from the song**: `assemblePost` (`@wesang/shared`) — **Fill from the song** (an editable tab), **Refresh draft** (a draft's ⋯; Undo restores), **+ Platform**, **Refresh drafts…**. It takes the saved song as the post's video takes it (`songForVideo`: the song's text for that video, else its own — [song-package.md](song-package.md) → Texts for videos), its title (where there is a title field), the template filled with the song's text and links (minus the platform's own place, `samePlace`) and its tags as `#CamelCase` hashtags (up to the registry's limit), the tags field, the languages. Data flows from the song to the posts; tabs never copy from each other. The song's text carries no links or calls to action: they are the template's.
- **The template**, one per platform (Settings → Platforms → ⚙, `templates.<platform>`): `template` with `{title}` `{body}` `{song}` `{links}` `{hashtags}` `{more}`, `linkLine` with `{label}` `{url}`, and `title` (with a hook: `{title}` `{hook}`, default `{title} — {hook}`; [song-package.md](song-package.md) → Hooks). Defaults (`defaultTemplate`): YouTube `{body} {song} {links} {hashtags}`; TikTok / Instagram / Facebook `{title} {body} {more} {hashtags}` (`{links}` only where links are clickable, `PlatformSpec.text.linksClickable`). ⚙ has "Use the default"; a stored template equal to an old default (`previousDefaults`) counts as not chosen.
- **`{song}`** is "Full song: <link>" (the link line) to the song on YouTube, its Art Track ([admin.md](admin.md) → Release); empty until it is known. Only YouTube's videos template has it: links are clickable there and the viewer stays on YouTube.
- **`{more}` is the closing line for what the clip is**: each post has **What this clip is** (`posts.clip_kind`, `CLIP_KINDS`: the whole song / a teaser of the song / a teaser of the full video; a video marked `Teaser` starts as a teaser of the song). Settings → **Calls to action** holds one line per kind (`closingLines`), shared by every platform.
- **YouTube Shorts have their own template** (`templates.youtube-shorts`, default `{body} {more} {hashtags}`: links are not clickable in Shorts). A YouTube tab uses it when its video is a Short (`isYoutubeShort`: vertical or square, ≤ 3 min — by Drive's facts or the `9x16` mark; a published post by YouTube's own report). Choosing another video or kind re-fills a text still as the template made it; a hand-edited text stays.
- TikTok: Copy caption (the inbox takes none).

## Platforms

Platforms are data: `DISTRIBUTION_PLATFORMS` in `@wesang/shared` (fields, limits, text shape, delivery). A new platform = spec + adapter in `admin/worker/distribute/` + a delivery branch in `admin/src/deliver.ts`.

**Settings → Platforms** (`PlatformsBlock`): the global priority (drag), Connect, Disconnect… (⋯), and ⚙ (`PlatformSettingsDialog`) with the project account, the description template and **New tabs start with** (`postDefaults.<platform>`; never a schedule). Connecting any account other than the project's is refused. Tokens are encrypted in `connections` (AES-GCM, `TOKEN_ENCRYPTION_KEY`).

### YouTube

- Google OAuth (`distribute/google.ts`), app "We Sang Admin" in Google Cloud project `wesang`, **In production, unverified** (Advanced → continue; never submit for verification). Scopes `youtube.upload`, `youtube.readonly`, `youtube.force-ssl`. The sign-in always shows the account chooser; the callback refuses any channel but the project's (`youtubeChannel`, by handle or `UC…` id). Secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Redirect URIs: `https://admin.wesang.workers.dev/api/oauth/google/callback`, `http://localhost:5174/api/oauth/google/callback`. Privacy page: `public/privacy.html` (`/privacy`).
- **Delivery, browser-direct**: the Worker opens the resumable session; the browser PUTs the file (`resumableUpload.ts`, resumable). No R2, no Worker traffic. Short or not is YouTube's call.
- Options: **Altered or synthetic content** (`containsSyntheticMedia`, on by default), languages (`VIDEO_LANGUAGES`; "Not set" keeps YouTube's), **Notify subscribers** and **Add to playlist** (one more playlist for this upload, `playlistItems.insert` after it, 50 units; the role playlists below fill by themselves). Studio only: comments, age restriction, remix, end screens, cards, a Short's **Related video** (a clickable link under the handle; its picker offers the channel's videos, not the songs' Art Tracks — checked 2026-11-04).

### YouTube playlists

The channel's playlists by role (Settings → **YouTube playlists**, `youtubePlaylists`; rules in `packages/shared/src/playlists.ts`, the sync in `admin/worker/playlists.ts`):

- **Music videos**: every published YouTube video of a song that is public and not a Short (YouTube's own frame and length, `posts.remote_video`, asked once when unknown). Part of a song is fine.
- **Discography**: every song's Art Track (`items.youtube_track`, [admin.md](admin.md) → Release): DistroKid's singles in one playable list.
- **Choosing a playlist** reads it first (`POST /api/playlists/preview`): its size, how many videos belong there, what using it would add, by song. A role not chosen yet proposes the channel's playlist named for it (music videos; discography / all songs). Saved only by **Use this playlist**, which syncs at once.
- **The sync** (`syncPlaylists`, queue job `playlists`) reads each role's playlist and adds what belongs there and is missing, at most 15 a run (50 quota units each; reads 1 per 50). Never removes, never reorders: the order is the playlist's own sorting in Studio. Runs after a statistics run (a video turned public), an Art Track found or pasted, a YouTube post checked public, the daily pass, and **Sync now**.
- The last sync is kept in the settings key `youtubePlaylistState` (each playlist's videos, YouTube's refusals). A refusal, or a playlist gone from the channel, is an Attention problem (**playlist-missing**); a video not added yet only waits for the next run.
- A Short's **Related video** stays a Studio job (no API field).

### TikTok

- Login Kit (`distribute/tiktok.ts`), app "We Sang Publisher", **Sandbox** only (never submitted for review; only target users connect). Scopes `user.info.basic`, `video.upload`, `video.list`. Secrets `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`. Redirect URI `https://admin.wesang.workers.dev/api/oauth/tiktok/callback` (https only: no local flow). URL prefix `https://hi.wesang.workers.dev/` verified with `public/tiktok<…>.txt` — keep that file. Access token 24 h; the refresh token rotates (always store the new one).
- **Delivery, server-stream**: inbox upload (`/post/publish/inbox/video/init/`, FILE_UPLOAD); the browser sends 10 MB chunks to `PUT /api/releases/:id/tiktok/chunk` (`chunkedUpload.ts`), the Worker streams each to TikTok (only `*.tiktokapis.com`); the page polls until `SEND_TO_USER_INBOX`. The draft arrives as a notification in the app and can be posted publicly. It takes no metadata, so the tab shows a checklist for the TikTok app (`PlatformSpec.appSteps`). Direct Post would take metadata but needs an audit — not used. Usually posted by hand instead (see above).

### Instagram

- Instagram API with Instagram Login (`distribute/instagram.ts`), Meta app "We Sang Publisher", **Development mode** only (never Go Live / App Review). The account must be professional (Creator). Scopes `instagram_business_basic`, `instagram_business_content_publish`. Secrets `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` (the Instagram app pair, not the Meta App ID). Redirect URI `https://admin.wesang.workers.dev/api/oauth/instagram/callback`. Long-lived token: 60 days, refreshed when < 30 days left.
- **Delivery, temporary URL**: the browser puts the file into R2 (`distribute/<release>/…`, multipart, 10 MiB parts), Instagram fetches it from the public Worker (`PUBLIC_ORIGIN` + `/media/…`); the page polls the container, the Worker publishes when `FINISHED` and deletes the file (leftovers older than a day are swept on the next upload). **No drafts: the Reel is public at once.**
- Options (all at creation): main feed, **Made with AI** (`is_ai_generated`, on by default; final), audio name (empty = the song's title; one rename allowed), cover frame (`thumb_offset`), the post's **video cover** (below), up to 3 collaborators, trial reel. **Allow comments** off = `comment_enabled=false` right after publishing. App only: library music, hiding likes, remix, sharing to Facebook.
- **A post's video cover** (`VideoCoverChoice.tsx`, `posts.cover_file_id`): on the tab of a platform in `VIDEO_COVER_PLATFORMS` (Instagram so far) **Use a cover**, off by default, then one of the chosen video's covers ([google-drive.md](google-drive.md)); another video drops it. Other proportions than the video (`sameAspect`, 1 %) are said and confirmed at publish. The container route copies it from Drive into the release's temporary files and sends it as `cover_url` (wins over `thumb_offset`); no longer the video's, not a JPEG or over 8 MB → the publish stops with the reason (`tempCover` in `releases.ts`).

### Facebook Page

- **Facebook Login for Business** (`distribute/facebook.ts`), the same Meta app (Development mode), configuration "We Sang Admin" (`pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `read_insights`): the dialog takes `config_id`, not scopes. Vars `FACEBOOK_APP_ID`, `FACEBOOK_CONFIG_ID` (`admin/wrangler.jsonc`), secret `FACEBOOK_APP_SECRET`. Redirect URI `https://admin.wesang.workers.dev/api/oauth/facebook/callback` (no local flow).
- The callback takes a long-lived user token, then the **project Page** (`facebookPage`: `hi.wesang` or id) — from `me/accounts`, else from the token's granular scopes (`debug_token`), else by name — and stores its Page token (no expiry). Disconnect revokes the app's permissions. The Graph API Explorer cannot issue a token for an app with a configuration.
- **Delivery, temporary URL**: `video_reels` `upload_phase=start`, an R2 multipart file (parts from the browser or from Drive), then `…/facebook/transfer` asks `rupload.facebook.com` to fetch it (`file_url`; Facebook's crawler must be allowed: `public/robots.txt`; sending the bytes ourselves hung). The page polls `…/facebook/status`; when uploaded, `upload_phase=finish` with `video_state` **DRAFT** (default) / SCHEDULED (10 min – 29 days) / PUBLISHED, the description, **Made with AI** (on by default); the temporary file is deleted. The Page token never reaches the browser.
- A draft or a schedule makes the post **sent**; the check (`checkFacebookSent`) makes it published with its link (`permalink_url`) once it is public. A published post: the video exists, is the Page's, the description matches. Reels: 3–90 s, 9:16, 30 API posts per Page a day.

## Link platforms

`LINK_PLATFORMS` (`packages/shared/src/links.ts`): HyperFollow, SoundCloud, X — places a song lives on that we cannot publish to (X's API is paid: posted by hand or by an agent). No templates, drafts, uploads or statistics. **The database is the main copy of these links**; a page is made by hand or by an agent, the app keeps, checks and shows it.

- **A link is a `published` post** (one per song and platform) with `source` / `added_by`. It comes in:
  - by hand: **+ Platform → <name> (a link)** (`POST /api/items/:id/links`, `LinkDialog`): stored without its query (`normalizeLink`: only a song's page on the platform's hosts — the artist page `hyperfollow.com/wesang` is no song's); the song's site link is added if there is none;
  - from the song's package (`links`; [song-package.md](song-package.md));
  - **found by the title**: the dialog looks first (`GET …/links/guess`, `guessSongLink`: `songSlug` of the title under the project's path, `hyperfollow.com/wesang/`, `soundcloud.com/we-sang/`); and once a day by itself (`searchMissingLinks`, daily pass): every song with no page there, the never-tried first, at most 10 a pass, 4 s apart, stopping at a refusal (settings key `linkSearch`); found → added at once (`source` `search`, `added_by` `auto-search`). A song whose link was removed by hand is never searched again.
- **X: several posts a song** (`multiple`): a post per clip, each a tab under X with its label (as the platforms we publish to), **+ X post** for the next. Added only by hand or by an agent (MCP `add_post_link`, source `agent`): no page to guess, not in the package. The link is kept as `https://x.com/<account>/status/<id>` (`path`; twitter.com, mobile, `/photo/1` and the query dropped). The song's site link is the first post; ⋯ **Show this post on the site** picks another, and removing the shown one moves it to the oldest left. A post gone is its own Attention key (`page-gone:<song>:x/<post id>`).
- **The tab** (`LinkPanel`): where it came from, Open, the check, **History** (`link_log`, [data-model.md](data-model.md)); ⋯ **Change link…** (the song's link follows) and **Remove from the song…**. **Nothing is removed automatically.**
- **The check** (`admin/worker/links.ts`, `pageState`; as `WeSangLinkCheck/1.0`, never as a browser):
  - SoundCloud by its oEmbed (200 there, 404 gone); X by `publish.x.com/oembed` (the same; `publish.twitter.com` only redirects there);
  - HyperFollow by the page at `hyperfollow.com/<artist>/<song>`, redirects not followed (200 there, a redirect home = gone). That is the address we keep: `distrokid.com/hyperfollow/…` answers a Worker 403, so such a link is turned into it.
  - Anything else (a 403 from bot protection) is `unchecked`, **never gone**. There / gone land in `posts.visibility` (`public` / `gone`).
- **A HyperFollow page is read** (`readPage`, one GET ≤ 512 KB): the YouTube video's id, the bio (300 characters), the store links (names folded: `apple&#x20;music` = `applemusic`). Kept in the post's options (`pageReadAt`, `pageVideo`, `pageBio`, `pageStores`, `pageStoresSeen` — when a store first turned up, `withStoresSeen`; `pageStoresDoubled` — a store with two buttons, or two buttons to one address; `pageReading`) and shown under **On the page**: video, bio, the expected stores ✓ / ✕ / ×2 (Spotify, Apple Music, YouTube Music, Deezer, Amazon Music, iTunes) and any others. The check says: ✓ complete (video and bio, the song's own public YouTube video); … unfinished; ≠ another video, or the song's video not public. Missing stores are listed, not a state; a store twice is listed and makes it ≠. A page without `.youtubeEmbed iframe` in its CSS = the format changed: nothing kept.
- **When**: on opening the tab (cached 10 min). SoundCloud and X also after every statistics run. HyperFollow in the daily pass (`checkUnfinishedPages`, cron `40 6 * * *`): unfinished pages and pages missing a store daily (weekly once past Attention's wait), complete ones monthly (`isDuePage`, `COMPLETE_DAYS`, `OVERDUE_DAYS`); at most 7 a pass, 4 s apart, stopping on 403 / 429 (`PostCheck.refused`). By request: the tab, or **Check HyperFollow pages…** on the songs list (`LinkPagesCheck.tsx`: unfinished or all, one every 4 s, Stop).

## The songs registry (`songs.json`)

`_WeSang/songs.json` (`admin/worker/drive/songs-registry.ts`; shape `SongsRegistry` in `packages/shared/src/songs-registry.ts`; [contract](../media-kit/app/contract.md) → The songs registry): what the app knows about every song, for the library's agents — title, folder, on the site; the release (codes and the stores' facts, Apple's first); the published posts (platform, url, label, visibility, dates, the texts as published, a HyperFollow page's reading); the site links no post holds; attention.

- Written by the app only: after the daily pass, after an agent's tool changed something or codes were found (both through the queue `admin-jobs`), and **Settings → Google Drive → Write now…** (`WriteRegistryDialog.tsx`: offers a fresh statistics run first). Read first, written in place only when something changed (`updatedAt` aside).
- Found by name (root → `_WeSang` → `songs.json`). The service account cannot create files: Eugene created it and shared it as Editor, that file alone (`updateFileText`, scope `drive`; everything else `drive.readonly`).
- Each song's record stands alone, so it can become a file per song if it grows.
