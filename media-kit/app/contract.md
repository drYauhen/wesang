# What the We Sang app reads from this folder

The contract between the media library (`WeSang_Media`) and the We Sang app: the only rules the app's code relies on. **This folder (`_WeSang/app/`) is generated from the app's repository — do not edit it here**: a changed rule means changed code, so it is changed in the repository and synced. Everything else in `_WeSang/` is the library's own and is edited in place; those docs link here instead of repeating these rules.

## The root

- **Every folder in the root is a song.**
- **A name starting with `_` or `.` is ignored** — folders and files, at any level (root folders, a song's subfolders, its files). `_WeSang/` is the service folder; `_` parks anything.
- The app reads one file of the service folder: **`_WeSang/hook-kinds.json`**, the dictionary of hook kinds (see [Hooks](#hooks)).
- The app writes one file of the service folder: **`_WeSang/songs.json`**, what it knows about every song (see [The songs registry](#the-songs-registry)). Nothing else in the library is written by the app.
- The app binds a song to its folder by the folder's id: renaming the folder, or anything inside it, keeps the binding. Moving a song folder out of the root breaks the app's access.

## The package

- **The song package is a JSON file without brackets in its name, at the top of the song folder.** If there are several, the one named after the folder (`The Last Time/The Last Time.json`) wins, else the newest.
- Plain JSON (not a Google Doc), at most 256 KB, valid against [`song-package.schema.json`](song-package.schema.json). A new one starts from [`Song.json`](Song.json) (`<song>` → the title).
- The folder's name is never used as the title; the title comes from the package.

### Fields (version 1)

```json
{
  "version": 1,
  "song": {
    "title": "Faster Than Light",
    "description": "1970s Grand Prix. He is still deciding how to begin, but she already knows the ending. She reads every move before it's made. Retro pop.",
    "tags": ["retro pop", "vintage racing", "70s fashion", "girl band"],
    "language": "en",
    "hooks": [
      { "kind": "genre", "text": "70s retro pop" },
      { "kind": "story", "text": "she knows the ending before he starts" }
    ],
    "comments": [
      "Took eleven tries to get that overtake on the last corner right.",
      "She knew from the first lap. Did he?"
    ]
  },
  "links": [
    { "platform": "hyperfollow", "url": "https://hyperfollow.com/wesang/faster-than-light", "addedBy": "eugene" }
  ],
  "release": { "submittedOn": "2026-10-24" },
  "updatedAt": "2026-10-26T12:00:00Z",
  "updatedBy": "claude-app"
}
```

| Field | | What |
| --- | --- | --- |
| `version` | required | `1` |
| `song.title` | required | the real title, punctuation included ("Mr. Handyman") |
| `song.description` | | the text about the song, and only that: plain text, **no links, no calls to action** ("link in bio", "full version on…"), no hashtags |
| `song.summary` | | a one- or two-sentence version; reserved, not used yet |
| `song.tags` | | **at most 5** (the app refuses more), by importance; words or phrases without `#`; chosen from the app's tag library (MCP `list_tags`, see [tags.md](tags.md)) — one not in it is allowed (the app marks it unknown), so coin one only when nothing fits |
| `song.language` | | BCP-47 of the title and text (`en`) |
| `song.audioLanguage` | | BCP-47 of what is sung, if it differs |
| `song.hooks` | | additions to the title for the platforms, `{ "kind", "text" }`, **the first is the default** — see [Hooks](#hooks) |
| `song.profile` | | **what the folder is**: a profile id from [`profiles.json`](profiles.json) (`song`, `video-with-song`, `video-with-score`, `video`…). Chosen with Eugene; its `writing` rules say what the description, tags and hooks describe — see [Profiles](#profiles). Left out: the folder keeps its profile (a new one: `song`) |
| `song.comments` | | **first comments** for the song's posts, as many as it needs (usually 1–5, at most 20): plain texts, lived remarks, not marketing ([content-guide.md](../docs/content-guide.md#comments)). **Discussed with Eugene and written only once he approved them**: never added or rewritten on an agent's own, not even while changing the description or hooks. Each post picks one in the app; Eugene posts and pins it — see [Comments](#comments) |
| `videoTexts` | | texts for the song's videos when a clip tells a story of its own: `{ "label", "marks", "description"?, "tags"?, "hooks"? }`, at most 10 — see [Texts for videos](#texts-for-videos) |
| `links` | | the song's pages on **link platforms** — made by hand or by an agent, outside the app — `{ "platform", "url", "addedBy"?, "addedAt"? }`, at most one per platform — see [Links](#links) |
| `release.submittedOn` | | the day the release was **submitted to DistroKid** (`YYYY-MM-DD`, Eugene's time zone) — not the stores' release date. Written when it is submitted (by the agent preparing the form, or by hand); the app takes it by itself and counts from it how long the stores take — see [workflow.md](workflow.md) → A release submitted |
| `updatedAt`, `updatedBy` | | when and who (`claude-app`, `claude-code`, `eugene`, or the agent's name) |

### What the app does with it

The package fills the song's record in the app; every platform's post is built from that record:

- the description goes inside each platform's template (set in the app), which adds the title where the platform has no title field (TikTok, Instagram, Facebook), the song's links where they are clickable (YouTube) or else a closing line inviting to the profile (per kind of clip, chosen per post), and the hashtags; so the description never carries links or calls to action, and never says what the clip is;
- the title takes the post's hook (by default the song's first) through the platform's title template, by default `{title} — {hook}`: `Faster Than Light — 70s retro pop`; it is YouTube's title, and the first line of a caption elsewhere; a post may choose another hook, or none;
- the title, where a template puts it at the top of a caption, is ended like a sentence (`Starlight` → `Starlight.`; `Why?`, `And then…` stay);
- tags become `#Hashtags` at the end of the text on every platform — YouTube too, videos and Shorts, where they also fill its tags field: words joined, each capitalised, anything but letters and digits removed (`progressive rock` → `#ProgressiveRock`; `7/8` → `#78`);
- the languages become YouTube's language and audio language;
- the platforms' limits (caption length, at most 5 hashtags on Instagram…) are applied by the app.

## Texts for videos

`song` is about **the song itself**: what the audio pages (SoundCloud, HyperFollow), the site and the stores say. When a clip tells a story of its own (Faster Than Light: the song is a woman who reads her man's every move, the clip a 1970s Grand Prix), its text goes in `videoTexts`, and `song` stays about the song:

```json
"videoTexts": [
  {
    "label": "Grand Prix clip",
    "marks": [],
    "description": "A 1970s Grand Prix, and every man on the track works to keep her behind…",
    "tags": ["retro pop", "grand prix", "motorsport", "girl power", "female vocals"],
    "hooks": [{ "kind": "story", "text": "last on the grid, first at the flag" }]
  }
]
```

- **`marks`** say which videos it is for, by their file names ([Videos](#videos)), as video covers do: every mark must be in the video's name (`["Teaser"]` → `<song> [Video, Teaser, 9x16].mp4`); **empty = every video** of the song. Case does not matter. No two texts with the same marks.
- A post takes the text whose marks are all its video's, **the one with the most marks**; none fits → `song`. A post with no video yet takes the one for every video.
- **`description`, `tags`, `hooks`**: as in `song` (the same rules: no links or calls to action, at most 5 tags, hook kinds from the dictionary). Left out → the song's. At least one of them.
- **`label`**: ours, to tell the texts apart (at most 40 characters); never sent.
- No `videoTexts` → every video takes `song`, as before. The title and the languages are the song's, always.

## Links

Where the song lives that the app does not publish to itself: a page someone made by hand or an agent made (no API of ours). The app keeps these links, checks that the pages are there and shows them on the site; it never edits the pages.

- **`platform`** is one the app knows: `hyperfollow` (the release page, `https://hyperfollow.com/wesang/<song>`; a `distrokid.com/hyperfollow/…` link is taken as that address — record the `hyperfollow.com` one), `soundcloud` (the track, `https://soundcloud.com/<artist>/<track>`). The artist's own page (`hyperfollow.com/wesang`) is no song's. Another platform, a second link for one, or a link that is not a song's page → the package is refused.
- **`url`**: the song's own page, as it opens; a query (`?utm…`) is dropped.
- `addedBy` / `addedAt`: who made the page or found the link, and when (else the package's `updatedBy`).
- **The app's database is the main copy** of these links. Load from the package in the app shows each: new (added at once when applied), the same, another page than the song's (replaced only when Eugene ticks it), or only in the app (kept: **a link left out of the package is never removed**). Removing a link is done by hand in the app.
- Platforms the app publishes to itself (YouTube, TikTok, Instagram, Facebook) are not listed here: the app knows their links from publishing.
- **X and Kling posts are not listed here either**: a song has a post per clip there, and each goes into the app right after it is posted — MCP `add_post_link` (see [workflow.md](workflow.md) → A song posted on X or Kling).

## The songs registry

**`_WeSang/songs.json` is written by the app only, from its database; never edit it** (it is overwritten). It holds what the app knows about each song and the library does not: the release as the stores have it, where the song is published, and the texts exactly as published (assembled from the package by the app's templates). Read it instead of searching the web — for a song's video or page, or to fill in an upload form (SoundCloud's metadata: ISRC, barcode, label, ℗ line, release date, genre…). To add a link the app does not know, list it in the song's package (`links`, above); a post on X or Kling: `add_post_link`.

```json
{
  "version": 1,
  "note": "Written by the We Sang app …",
  "updatedAt": "2026-11-02T06:40:00Z",
  "songs": [
    {
      "title": "I’m Ready",
      "folder": "I'm Ready",
      "onSite": true,
      "release": {
        "isrc": "QTA872617618",
        "upc": "700200698860",
        "copyright": "℗ 2026 13601550 Records DK",
        "label": "13601550 Records DK",
        "releaseTitle": "I'm Ready - Single",
        "recordType": "single",
        "releaseDate": "2026-10-27",
        "genre": "Pop",
        "durationMs": 214840,
        "explicit": false,
        "stores": [{ "store": "apple", "url": "https://music.apple.com/us/album/…", "firstSeenAt": "2026-10-28T06:40:12Z" }, { "store": "deezer", "url": "https://www.deezer.com/track/…" }],
        "checkedAt": "2026-11-02T18:00:00Z"
      },
      "links": [
        {
          "platform": "youtube",
          "url": "https://www.youtube.com/watch?v=…",
          "label": "Teaser",
          "visibility": "public",
          "checkedAt": "2026-11-02T00:10:00Z",
          "publishedAt": "2026-10-31T18:50:48Z",
          "title": "I’m Ready — …",
          "description": "…",
          "tags": ["…"],
          "hook": "genre"
        },
        { "platform": "hyperfollow", "url": "https://hyperfollow.com/wesang/im-ready", "visibility": "public", "page": { "videoId": "…", "bio": "…", "stores": ["spotify", "applemusic"], "storesSeen": { "applemusic": "…" }, "doubled": ["amazonmusic"], "readAt": "…" } }
      ]
    }
  ]
}
```

- `songs`: every song in the app, in its list's order; `folder` is the song folder's name here (null = none bound), `onSite` whether the site shows it. **Each song's record stands on its own**: read only the song you work on (find it by `folder` or `title`).
- `release`: null until the song has an ISRC or a UPC. The rest comes from the app's last check of the stores (Apple Music first, then Deezer; every store gets it from DistroKid) — `checkedAt` null = never checked, and any field may be null when no store said it. `copyright` is the full ℗ line, `label` the label alone. `youtube`: the song on YouTube (its Art Track), once found; `youtubeMusic`: the same track on YouTube Music. **A HyperFollow release page's store links come from here, not from the stores' sites**: YouTube Music from `youtubeMusic`, Deezer from `stores`; Spotify, Apple Music, Amazon Music and iTunes are DistroKid's own, never added by hand (see [workflow.md](workflow.md) → A HyperFollow page updated). The app asks the stores every day until the release is in each, then once a month. A store's `firstSeenAt`: when the app first found it there after an earlier check had not (absent = it was there at the first check).
- `links`: each published post (YouTube, TikTok, Instagram, Facebook, HyperFollow, SoundCloud, X, Kling): `platform`, `url`, `label` (which clip, when there are several), `visibility` as last checked (`public`, `private`, `unlisted`, `gone`…) and when, `publishedAt`; for the platforms the app publishes to, the texts as published — `title` (YouTube's; elsewhere the title is the caption's first line), `description` (the whole caption), `tags`, `hook` (the hook's kind the title uses); for a read page (HyperFollow), `page`: its video, bio and store links when last read, `storesSeen`: when a store's link first turned up after an earlier reading lacked it, and `doubled`: the stores on the page twice (one is to be removed). Then the song's other links for the site (`platform`, `url`).
- `attention`: what should have happened by now and did not, `{ kind, message }` (see [workflow.md](workflow.md) → Reading what is still open); absent = nothing.
- A field with nothing to say is left out. New fields may be added (the same `version`); `version` changes only when a field changes its meaning or goes.
- Written after the app's daily pass, after an agent's tool changed something (within a minute), and on request in the app — only when something changed.

## Profiles

- [`profiles.json`](profiles.json) (schema [`profile-registry.schema.json`](profile-registry.schema.json); MCP `list_profiles`) lists what a folder can be. Each profile has `when` (when to choose it), `lead` (what the texts describe: the song or the video), `music` (`song`, `score`: made for the video only, `none`), `release` (`expected` / `never`), `cover` (`expected`: a square `[Cover]`, the release's art; `thumb`: a square `[Cover, Thumb]`, only the app's thumbnail, desirable; `none`: no square picture; video covers stay optional in every case), `platformsOff` and `writing` (the rules for the description, tags and hooks).
- **Choose with Eugene**: tell him what the folder holds (a video, a score, a song…) and which profile fits; write it as `song.profile`. Then write the texts by its `writing` rules — a `video` lead describes the video's story and look, not the music.
- **The registry is the app's**; its master is in the app's repo. A case no profile fits, or a profile that needs changing: work it out with Eugene — as a proposal (`_WeSang/docs/agent-recommendations.md`) or, when he asks, as an edit of the copy here. Either way it counts only after Claude Code has checked it and taken it into the app; the next sync then replaces this copy. Meanwhile use the closest existing profile.
- `songs.json` gives each song's `profile`.
- **What the app follows so far:** `check_song_folder` lists a missing `[Cover]` for `cover: expected`, a missing thumbnail as desirable for `thumb`, nothing for `none`, and no `release.submittedOn` of `release: never`; a `release: never` song has no ISRC / UPC or Art Track looked for (`find_codes` refuses). The rest is planned.
- Setting up a folder whose video leads: [video-folder.md](video-folder.md).

## Comments

- The list is the song's, not a clip's: every post (any platform, any clip) picks one of them in the app and may edit it for that post. The app shows where each is already used, so a comment is not pinned twice on one platform.
- The app never writes a comment into the package and never posts one by itself: Eugene chooses it on the post, then posts and pins it (pinning has no API on any platform); on YouTube, Instagram and Facebook the app can post it for him (**Post on …**).
- A post public for 12 hours without its comment is a task in the app's Attention (`comment-missing`). On YouTube, Instagram and Facebook the app finds the account's own comment under the post by itself (the daily pass); on TikTok Eugene marks it posted.
- `songs.json` gives each post's `comment` and `commentPostedAt`: read them before proposing new comments, so they do not repeat.

## Hooks

A hook is an optional addition to the song's title on the platforms, so an abstract title says what it is or why to click (`Dead` → `Dead — a 60s girl-group ballad`). The song's own title stays clean (the site, the stores).

- **Optional:** a package may have no `hooks`, or an empty list; then posts carry the title alone.
- **Each hook is of a kind, and every kind comes from one dictionary:** `_WeSang/hook-kinds.json`. The app refuses a package whose hook has a kind the dictionary does not have. A new kind is added to the dictionary first, with why it exists; then songs may use it.
- **At most one hook of each kind per song.** The kind is the hook's id: a post remembers which kind it uses, so editing a hook's text, or reordering, keeps every post's choice.
- **Order = preference:** the first hook is every new post's default.
- `kind`: lowercase letters, digits, hyphens (`genre`, `era-and-style`), never `none`; `text`: at most 100 characters, without the separator (the template adds it). YouTube's whole title is at most 100 characters.

The dictionary:

```json
{
  "version": 1,
  "kinds": [
    { "id": "genre", "name": "Genre & era", "purpose": "What it sounds like and when: for search, and for people who browse by style.", "example": "70s retro pop" }
  ]
}
```

`id`, `name` (shown in the app) and `purpose` (why such hooks exist, when to write one) are required; `example` is optional. No file = no kinds yet (a package with hooks is refused).

## Videos

- When a song is created from its folder, **all** its videos are bound (a master or an outtake is unchecked later in the app).
- Video files are found **anywhere inside the song folder** (subfolders up to 4 levels deep) and bound one by one **by file id**: renames and moves inside the song folder keep the binding.
- **Name:** `<song> [<Role>, <mark>, <mark>…].<ext>` — inside the brackets the **role comes first**, then free marks, separated by commas. A post's default label is the marks without the aspect: `Starlight [Video, Teaser, 9x16].mp4` → `Teaser` (a mark like `9x16` is dropped).

## Covers

- **A picture whose role is `Cover`** (`<song> [Cover].jpg`, `<song> [Cover, Square].png`…), anywhere in the song folder up to 2 levels deep (usually `Image/`), is the song's cover (`[Cover, Thumb]` too: a folder whose profile has `cover: thumb` holds only a thumbnail, at least 1024 px; `cover: none`: no picture): when a song is created from its folder, the app takes it (the first by name if there are several — and says so), brings it to at most 1024 px and stores it. It warns when the picture is not a square of at least 1024 px (2048 × 2048 is the library's standard).
- The same picture is the folder's thumbnail in the app's New song list, before the song exists (Drive's own small picture of it).
- The role must be exactly `Cover`: `[CoverVideo, 9x16]` is a different role (a video's cover, below), while `[Cover, Video, 9x16]` is a song cover, since the role ends at the first comma.
- Names starting with `_` or `.` are ignored here too: park an old cover as `_old cover.png`, not as a second `[Cover]`.

## Video covers

- **A picture whose role is `CoverVideo`** (`<song> [CoverVideo, 9x16].jpg`, `[CoverVideo, Teaser, 9x16]`…), anywhere in the song folder up to 2 levels deep, is a video cover. **A cover belongs to a video** (not to the song): no video bound, no covers. Optional; a video may have several, and one picture may serve several videos.
- **Which video, by the name:** every mark of the cover must be one of the video's — `[CoverVideo, 9x16]` goes with every `9x16` video, `[CoverVideo, Teaser, 9x16]` only with `[Video, Teaser, 9x16]`, a cover with no marks with every video. The app binds them so by itself when the song is created from its folder and by an agent's `bind_video_covers`; in the files dialog Eugene may bind any cover to any video. A cover named for no video is not bound (the app says so). Bound by Drive file id (a rename keeps it); a cover gone from the folder shows as missing.
- Bound is not used: a platform's post takes one of its video's covers only when Eugene picks it there (off by default; Instagram so far). Its proportions are compared with the video's when the post is published (a mismatch asks for a confirmation), not when it is bound. Instagram takes a JPEG of at most 8 MB.
