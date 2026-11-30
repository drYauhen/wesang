# Workflow: what follows a step

What has to happen in the We Sang app after something is done outside it (by Eugene or by an agent), so nothing is left hanging. For each step:

- **Required**: Eugene presses something in the app (the app cannot see it, or will not do it by itself).
- **By itself**: the app picks it up; how long it takes.
- **Good practice**: not needed, but closes it sooner or more surely.

Asked "what now?" after one of these steps, answer from here. An agent connected to the app (the MCP server `we-sang`: `list_songs`, `song_status`, `list_profiles`, `list_tags`, `update_tag_library`, `import_tag_library`, `add_post_link`, `check_link_page`, `sync_posts`, `load_package`, `load_package_links`, `find_codes`, `take_cover`, `bind_video_covers`, `check_song_folder`, `create_song_from_folder`) does what its tools can instead of asking Eugene to press it — see The app first, below, for when it cannot; the tools that change something have `songs.json` written right after (within a minute; its `updatedAt` tells when). To see what is still open, read `_WeSang/songs.json` (see the end). Connecting to it: [mcp.md](mcp.md).

The app's daily pass runs at 06:40 UTC: the due HyperFollow pages are read, new songs' packages are read for the day their release was submitted, the stores are asked about the releases, the songs' missing pages are searched, the codes of released songs without them are looked for, then `songs.json` is written. So whatever the pass picks up is in `songs.json` the same morning.

A work in progress: steps are added as they come up. A step not listed here: ask Eugene, then add it.

## The app first (Eugene, 2026-11-04)

The app is being built and tested now, and agents are its first users: **every gap an agent meets is a bug or a missing feature to find, not something to get around.**

- **Whatever the app knows or can find, take it through the app.** A song's state, its release codes, its stores, its link pages: `song_status` (or `songs.json`) first, then the tool that does the job (`find_codes`, `check_link_page`, `load_package_links`…). Not from the web, a store's site or a dashboard (DistroKid, Deezer, HyperFollow) when the app has a tool for it.
- **When the app cannot do it, stop and discuss it with Eugene before any other step.** The server not available, a tool missing, a call failing, an answer that looks wrong or stale, a job no tool covers: never skip the step; say what was needed, which tool, and what happened (the error as given), so it can be fixed. Until then the step is Eugene's, in the app; go another way (the browser, a manual step) only after he says so. A silent workaround hides the bug the testing is for.
- **A tool named in these docs but missing from the agent's tools:** the session holds an old tool list. Say so: Eugene reconnects the connector (the server may already have it), or a new chat picks it up.
- **A post's visibility in the app may be behind** (the statistics run asks twice a day): Eugene often makes a post public by hand on the platform. Before telling him a post is private, a draft or in the inbox, `sync_posts` (the song, the platform) asks the platforms now.
- **The browser stays for what lies outside the app by design:** filling the DistroKid and SoundCloud upload forms, editing HyperFollow pages. Their results go back through the app (the package, then `load_package_links`, `check_link_page`, `find_codes`).
- Seen 2026-11-04: an agent read the ISRC from DistroKid instead of stopping on a missing `find_codes` (an old tool list).

## Waiting for Google Drive (Eugene, 2026-11-06)

The library lives on Google Drive. An agent writes or renames a file on the Mac's Drive folder; the app reads the library through Drive. The two are not the same moment: Drive for desktop uploads the change, and until it has, the app still sees the old file. Seen many times: `load_package_links` answering `nothingNew` and `check_song_folder` showing the old package right after a write (Same Direction, 2026-11-06: about half a minute).

- **After writing, renaming or moving anything in the library, wait about 30 seconds before the app tool that reads it:** `check_song_folder`, `create_song_from_folder`, `load_package`, `load_package_links`, `bind_video_covers`, `take_cover`. A big file (a video, a WAV) can take longer.
- **Then check that the app sees the new state**, not only that the call worked: `check_song_folder` shows what the app reads; `load_package` / `load_package_links` show the change you made. An answer that shows nothing new or the old values right after a write is the sync, not "done": wait another 30 seconds and call again.
- **Up to about 2 minutes** (3–4 tries). Still old after that: stop and tell Eugene what you wrote and what the app still shows (Drive for desktop may be paused or offline: `media_doctor` on the Mac checks it).
- Never report a step as done from an answer that shows the old state.
- **The other way too:** what the app writes (`songs.json`) appears on the Drive folder within a minute (its `updatedAt` tells when), and an admin page that is already open shows a change made through MCP only after a reload.

## The healthy order for a new song

The automation works best when a song moves along one chain, each link before the next:

1. **The song's folder in the library, complete**: the package (description, tags, hooks), at least one video, the `[Cover]` ([song-folder.md](../docs/song-folder.md), [song-package.md](../docs/song-package.md)).
2. **The release submitted to DistroKid** — always the first step outward —, and its day written into the package (below).
3. **The song created in the app** from its folder (below): from then on the app follows it by itself — its HyperFollow and SoundCloud pages, the stores, Attention when something is late — and `songs.json` has it.
4. **Then everything else**: SoundCloud, finishing the HyperFollow page (when Attention says `page-ready`), the posts on the platforms.

**For an agent, before any step of the chain** (a SoundCloud upload, a HyperFollow edit, a post…): check the links before it — `check_song_folder` (the folder, and whether the song is in the app), `song_status` once it is. If one is missing, say so plainly before going on ("all set, but the folder has no video"; "the song is not in the app yet: create it first?"). **Not a blocker:** Eugene may skip a link on purpose; nothing is skipped without being said.

## A song's folder ready (package, video, cover)

- **Required:** the song is created in the app: **New song → From a Drive folder** in the admin, or **an agent connected to the app:** `create_song_from_folder` with the folder's name. Hidden from the site, nothing published; it takes the package, binds all the folder's videos, takes the `[Cover]`, the package's links. Until the song exists, the app knows nothing of it: no page is looked for, no store is asked, no clock runs, and `songs.json` does not list it.
- **Good practice:** finish the folder first — a description and tags in the package, a cover (a video folder: a thumbnail, [video-folder.md](video-folder.md)), at least one video (hooks are optional). **An agent calls `check_song_folder` first** and tells Eugene what its `missing` lists before creating; it is not a condition: if Eugene says go, the song is created as it is and filled later (Load from the package, Edit files…, Cover).
- **By itself:** nothing; the app does not create songs on its own.
- **Refused:** a song with that title or that folder already in the app (no duplicates), or a package that cannot be used (fix it first: the error says where).

## A track uploaded to SoundCloud

- **Required:** nothing, when the track's address is `soundcloud.com/we-sang/<slug>` and the slug is the song's title as the app has it (lower case, no accents or apostrophes, other characters → `-`).
- **By itself:** the daily pass finds the page by the song's title and adds the link (at most 10 songs a pass, so a bigger batch takes more days).
- **Good practice:** add the link to the song's package (`links`), as [SoundCloud.md](../docs/publishing/SoundCloud.md) says. Then it does not depend on the title matching. **Load from the package → Links** in the app brings it in at once.
- **An agent connected to the app:** after writing the package, `load_package_links` brings the link in at once; a song not in the app yet is created instead (`create_song_from_folder` takes the package's links too).
- **Then required:** the slug differs from the title, the song is not in the app yet (the pass only looks for songs that exist there), or its SoundCloud link was once removed by hand (never looked for again). Then the link goes in by **Load from the package → Links** or **+ Platform → SoundCloud**.

## A HyperFollow page made (DistroKid makes it with the release)

- **Required (Eugene, 2026-11-08): add the release to the two hand-made pages as soon as its release page exists** — not later with the video: the **full catalogue** `hyperfollow.com/wesangreleases` (under its date, newest first) and **Latest releases** on the artist page `hyperfollow.com/wesang` (the six newest). DistroKid never updates them by itself. How: [HyperFollow.md → Page types](../docs/publishing/HyperFollow.md#page-types-who-makes-what). Found missing on 2026-11-08: six releases (2026-11-01 to 11-07) had never been added.
- **Required for the link:** nothing, when the address is `hyperfollow.com/wesang/<slug>` with the slug made from the song's title as above.
- **By itself:** the daily pass finds the page and adds the link. Then, while the page has no video or no bio, it is read every day (at most 7 pages a pass) until it has both.
- **Good practice:** the link in the package (`links`), as for SoundCloud. **An agent connected to the app** then finishes it at once: `load_package_links` adds the link and reads the page.

## A HyperFollow page updated (video, bio, stores)

- **By itself:** if the page was unfinished (no video or no bio), the daily pass reads it the next morning. If it is missing a store (DistroKid's stores come in over days), the pass reads it every day until every expected store is there; after that, once a month.
- **DistroKid first (Eugene, 2026-11-09):** DistroKid fills the page by itself — Spotify, Apple Music and iTunes with the page, **Amazon Music days later** — and an edit made while it still works ends in doubled links. **Nothing on the page is edited until DistroKid's four links are all there** (Amazon Music last); the app's Attention waits the same way. Amazon Music still missing after the wait: a red flag for DistroKid (Attention's `store-late` says so) — tell Eugene, never add it by hand.
- **When:** Attention's `page-ready` says the page can be finished now (DistroKid done, every store, a YouTube video, a description): one edit adds the video, the bio and our store links (YouTube Music, Deezer). Without a video yet, `page-link` alone asks for the store links.
- **Where the links come from:** `song_status` (or `songs.json`) → `release`: YouTube Music in `youtubeMusic`, Deezer in `stores`; the video among the song's public YouTube `links`; the bio from the package's description. No store's site is searched. Spotify, Apple Music, Amazon Music and iTunes are DistroKid's own: never added by hand.
- **Required:** if the page was already complete and nothing is missing (a new video, a new bio): such a page is never read again by itself. Open the song's HyperFollow tab (it reads the page), or **Check HyperFollow pages… → All** on the songs list for many. **An agent connected to the app (MCP `we-sang`) does it itself:** `check_link_page` with the song's title (`songs.json` is written right after). So an agent that changed a page ends with that call, and the step is closed.

## A song posted on X or Kling

X and Kling (a short on Kling) are posted by hand or by an agent (the app has no access of its own); each post of a song (one per clip) is a link in the app.

- **An agent that posted it:** at once `add_post_link` — the song's title, `platform` `x` or `kling`, the post's link (`https://x.com/<account>/status/<id>`; Kling's share link `https://kling.ai/app/ai-shorts-video/ai-shorts-video/<id>`), and `label`: which clip (as the song's other posts name it: Teaser, Full clip…). The app adds it to the song's tab and writes `songs.json`. The same link twice is only reported.
- **Eugene posted it:** the song's page → **+ Platform → X / Kling** (the first post) or **+ X post / + Kling post** in its tab, the link and the label.
- **By itself:** the app checks X posts with the statistics (twice a day); a post deleted on X shows in Attention (`page-gone`). Kling posts are never checked (Kling cannot be asked): a Kling post deleted stays in the app until removed by hand. Nothing finds a post by itself: a post not added is unknown to the app.
- Not in the package: X and Kling posts are not `links` there.

## A folder's profile chosen (`song.profile`)

- **Required: with Eugene.** From `list_profiles`, the profile that fits what the folder holds (a song that leads; a video with an unreleased song; a video with a score; a video alone); a case none fits: propose a new one to Eugene, use the closest meanwhile ([contract.md](contract.md#profiles)).
- Write `song.profile` into the package and the texts by the profile's `writing` rules; then the package goes in as any change does (below).
- Changing later (the song released and leading: `song`): the same, then Load from the package.
- **A folder whose video leads**, step by step: [video-folder.md](video-folder.md).

## Comments for a song (`song.comments`)

- **Required: Eugene first.** Ask what he wants to say under the song's posts; offer your own variants on top of his (a moment of making the clip, a take on the song's situation…), in the voice of [content-guide.md](../docs/content-guide.md#comments). Write into the package only the ones he approved; never add or change comments on your own.
- Then the package goes in as any change does (below): `load_package`, or **Load from the package**.
- **Before proposing more:** `songs.json` → each post's `comment` and `commentPostedAt` says which ones are already out where.
- **Then Eugene's:** on each post's tab he picks one, posts and pins it (or **Post on …** on YouTube, Instagram, Facebook), and marks it posted where the app cannot see it (TikTok). A post public for 12 hours without one is a task in Attention (`comment-missing`).

## The song's package written or changed (texts, hooks, links)

- **Required:** **Load from the package** on the song's page (texts into the We Sang tab, links under Links), then **Refresh drafts** for the platform drafts. The app never reads a package by itself.
- **An agent connected to the app:** `load_package` with the song's title shows what changes — the song's fields and each draft (`handEdited`: Eugene's edits there would be replaced), from → to. Show it to Eugene; after his yes, call it again with `apply` and the `fingerprint` it gave (`keepDrafts` for drafts he keeps). It refuses if anything changed in between: show again. The title is never changed (`titleInPackage`: Eugene renames in the app). Mention that a draft open in the admin with unsaved edits would overwrite this on its Save.

## A song's cover made or replaced (`[Cover]`)

- **Required:** the app does not take a new `[Cover]` by itself (only a song created from its folder gets one). An agent connected to the app calls `take_cover` with the song's title **when Eugene asks** (it replaces the app's cover; `file` picks one of several); otherwise Eugene uploads it on the song's We Sang tab (Cover).

## Video covers made (`[CoverVideo, 9x16]`…)

- **Optional:** a video may have none, one or several. **A cover belongs to a video:** name it for its video (`[CoverVideo, 9x16]` → every 9x16 video; `[CoverVideo, Teaser, 9x16]` → `[Video, Teaser, 9x16]`), and bind the video first.
- **Required, for a song already in the app:** bind them. An agent connected to the app calls `bind_video_covers` with the song's title (each video gets the covers named for it; the videos stay as they are; it lists a cover named for no video — tell Eugene); otherwise Eugene checks them under the video in the song's We Sang tab → Videos → **Edit files…**. A song created from its folder after the covers were made has them already.
- Nothing more: a post uses a cover only when Eugene picks it on the platform's tab.

## A release submitted to DistroKid

- **Required:** the day it was submitted goes into the song's package: `"release": { "submittedOn": "YYYY-MM-DD" }` (Eugene's time zone), the day Eugene pressed submit. The agent preparing the form writes it then ([DistroKid.md](../docs/publishing/DistroKid.md)); a release submitted without an agent: Eugene, or an agent asked afterwards, writes it. It starts the clock for the stores: the app warns when a store is late.
- **By itself:** the daily pass reads the packages of new songs (not in any store yet) and keeps the day; any read of the package (Load from the package, `load_package_links`) keeps it too. The song's We Sang tab shows it under Release.

## A release out (ISRC and UPC exist)

- **By itself:** the app looks for a released song's codes on Deezer (every morning, and right after an agent creates the song) and takes them when one release answers; then it asks the stores (Deezer, Apple Music) daily until the release is in both, then monthly. Until the codes are there, `release` in `songs.json` is `null` (and a SoundCloud form has no store facts).
- **By itself too:** the song on YouTube (its Art Track on the "- Topic" channel, `release.youtube`), found by its title the same way, then added to the channel's Discography playlist (Settings → YouTube playlists). A public YouTube video of a song that is not a Short goes into the Music videos playlist the same way. Nothing to press; the playlists' order is set in YouTube Studio.
- **Not to wait for the morning:** an agent connected to the app calls `find_codes` with the song's title (codes and the song on YouTube; it answers with the song's `release` as of now); without one, Eugene presses **Find codes → Use these → Save** on the song's We Sang tab.
- **Required only when several releases answer** (the codes are not taken then, `find_codes` says so): Eugene picks them in the app, as above.
- **Good practice:** **Check the stores** right after a manual Save: the song's page shows the stores at once.

## The tag library improved (`tags.json`)

- **Required: Eugene's yes** to what changes. **An agent:** starts from `list_tags`, writes the whole file into `_WeSang/tags/`, then `import_tag_library`: shows the changes to Eugene, imports after his yes ([tags.md](tags.md)). Without an agent, Eugene imports it: **Tags → Import tags.json…**
- A few approved tags (no category changes) need no file: `update_tag_library`, the same two steps.
- **By itself:** after the import every tags field and `list_tags` have the new library; songs keep their tags (one left out of the library shows as unknown).

## Reading what is still open (`songs.json`)

- `attention`: what should have happened by now and did not, as the app's Attention bar shows it — a store late after the release was submitted (`store-late`), a store's link ours to add to the HyperFollow page (`page-link`, only once DistroKid is done with it), a store on the page twice (`page-double`: remove ours, keep DistroKid's, then `check_link_page`), the page missing or unfinished (`page-late`), a page gone (`page-gone`), the HyperFollow page ready to be finished — every store, a YouTube video and a description are there, the page still lacks the video or the bio (`page-ready`, a task: [HyperFollow.md](../docs/publishing/HyperFollow.md), then `check_link_page`), no submission day to count from (`no-date`), a post out without its first comment (`comment-missing`, a task: Eugene's, see Comments for a song). Each `message` says what; tell Eugene, or fix what is yours to fix (a missing link on a page, a `release.submittedOn` to write). A line Eugene marked known is left out.
- `release: null`: the codes are not in the app (see A release out).
- A HyperFollow link whose `page` has no video or no bio, or is missing a store: the page is not finished, or was not read since it changed.
- No `soundcloud` / `hyperfollow` link for a released song: not uploaded, or not picked up yet (see above).
- `visibility: gone`: the platform no longer has it. Tell Eugene; the app never removes a link by itself.
