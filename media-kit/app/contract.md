# What the We Sang app reads from this folder

The contract between the media library (`WeSang_Media`) and the We Sang app: the only rules the app's code relies on. **This folder (`_WeSang/app/`) is generated from the app's repository — do not edit it here**: a changed rule means changed code, so it is changed in the repository and synced. Everything else in `_WeSang/` is the library's own and is edited in place; those docs link here instead of repeating these rules.

## The root

- **Every folder in the root is a song.**
- **A name starting with `_` or `.` is ignored** — folders and files, at any level (root folders, a song's subfolders, its files). `_WeSang/` is the service folder; `_` parks anything.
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
    "language": "en"
  },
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
| `song.tags` | | **at most 5** (the app refuses more), by importance; words or phrases without `#` |
| `song.language` | | BCP-47 of the title and text (`en`) |
| `song.audioLanguage` | | BCP-47 of what is sung, if it differs |
| `updatedAt`, `updatedBy` | | when and who (`claude-app`, `claude-code`, `eugene`, or the agent's name) |

### What the app does with it

The package fills the song's record in the app; every platform's post is built from that record:

- the description goes inside each platform's template (set in the app, per platform), which adds the title where the platform has no title field (TikTok, Instagram, Facebook), the song's links where they are clickable (YouTube) — elsewhere a closing line for what the post's clip is (the whole song: `More songs and videos on my profile.`; a teaser of the song: the full song is on the profile; a teaser of the full video: it is on the YouTube channel), chosen per post in the app —, and the hashtags; so the description never says what the clip is (a song, a teaser, a video);
- the title, where a template puts it at the top of a caption, is ended like a sentence (`Starlight` → `Starlight.`; `Why?`, `And then…` stay);
- tags become YouTube's tags field, or `#Hashtags` elsewhere: words joined, each capitalised, anything but letters and digits removed (`progressive rock` → `#ProgressiveRock`; `7/8` → `#78`);
- the languages become YouTube's language and audio language;
- the platforms' limits (caption length, at most 5 hashtags on Instagram…) are applied by the app.

## Videos

- When a song is created from its folder, **all** its videos are bound (a master or an outtake is unchecked later in the app).
- Video files are found **anywhere inside the song folder** (subfolders up to 4 levels deep) and bound one by one **by file id**: renames and moves inside the song folder keep the binding.
- **Name:** `<song> [<Role>, <mark>, <mark>…].<ext>` — inside the brackets the **role comes first**, then free marks, separated by commas. A post's default label is the marks without the aspect: `Starlight [Video, Teaser, 9x16].mp4` → `Teaser` (a mark like `9x16` is dropped).

## Covers

- **A picture whose role is `Cover`** (`<song> [Cover].jpg`, `<song> [Cover, Square].png`…), anywhere in the song folder up to 2 levels deep (usually `Image/`), is the song's cover: when a song is created from its folder, the app takes it (the first by name if there are several — and says so), brings it to at most 1024 px and stores it. It warns when the picture is not a square of at least 1024 px (2048 × 2048 is the library's standard).
- Names starting with `_` or `.` are ignored here too: park an old cover as `_old cover.png`, not as a second `[Cover]`.
