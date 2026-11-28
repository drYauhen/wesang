# A video folder: when the folder is not a song

How to set up a folder whose video leads: a video with an unreleased song, a video with a score, a video with no music. Everything else is as for a song ([contract.md](contract.md), [workflow.md](workflow.md), `../docs/song-folder.md`, `../docs/content-guide.md`); this page says only what differs. The app still calls the folder a song.

## 1. Choose the profile with Eugene

- `list_profiles` (MCP `we-sang`; the same as [`profiles.json`](profiles.json)). Tell Eugene what the folder holds (the video, what sound it has, whether its music may be released one day) and which profile fits:
  - `video-with-song`: our song as the soundtrack, not released (maybe later);
  - `video-with-score`: music made only for this video, never released on its own;
  - `video`: no music of ours.
- None fits: say why, use the closest one, and propose a new profile to Eugene ([contract.md → Profiles](contract.md#profiles)). Never invent an id: the app refuses a package with a profile not in the registry.

## 2. The folder

- Laid out as a song's folder (`../docs/song-folder.md`): the package, `Video/` (`<title> [Video, Original, 9x16].mp4`…), `Image/` with video covers (`[CoverVideo, 9x16]`) if there are any — optional and rare; a square **thumbnail** for the app, desirable (the profile's `cover: thumb`): `<title> [Cover, Thumb].jpg`, at least 1024 px, no upscale to 2048 (a square crop of a frame is fine) — not a release cover ([images.md](../docs/images.md)), `[Notes].md` for what the agent should know.
- `Audio/`, `[Lyrics]`, `[Style]` only when there is a song (`video-with-song`).

## 3. The package

Start from [`Song.json`](Song.json); `song.profile` is the profile's id. Then write by the profile's `writing` rules:

- **`song.title`**: the video's title.
- **`song.description`**: the video — its story, characters, look. Not the music: with a score, at most a mention as the soundtrack. Same form rules as any description (no links, no calls to action, no hashtags).
- **`song.tags`** (at most 5): the video's genre, story and visual style. **No music tags** for `video-with-score` and `video`; for `video-with-song`, a music genre only when the song is a reason to watch.
  - `list_tags` first. The library is built around music; if it has no categories for video yet (e.g. `video-genre`, `visual-style`), say so to Eugene and propose them as a whole `tags.json`, imported after his yes with `import_tag_library` ([tags.md → Improving the library](tags.md#improving-the-library-a-whole-file): `update_tag_library` does not add categories). Meanwhile coined tags are allowed (marked unknown in the app).
- **`song.hooks`**: kinds from `../hook-kinds.json` about the video's story and style (`story`, `tease`); `genre` only for the video's genre, never a music genre the video does not lead with.
- **`song.comments`**: as for a song — discussed with Eugene first ([workflow.md → Comments](workflow.md#comments-for-a-song-songcomments)).
- **Leave out**: `release` (nothing goes to DistroKid), `links` to HyperFollow or SoundCloud.
- Propose the texts to Eugene before writing them; validate against [`song-package.schema.json`](song-package.schema.json).

## 4. Into the app

- **The chain is shorter**: the folder → the song in the app → the posts. No DistroKid, no HyperFollow, no SoundCloud (the profile's `platformsOff`): do not prepare, upload or ask about them.
- `check_song_folder` (it follows the profile: no `release.submittedOn` asked of a video folder, a missing thumbnail listed as desirable only), then (Eugene's yes) `create_song_from_folder` (no codes looked for); wait for Drive after writing ([workflow.md → Waiting for Google Drive](workflow.md#waiting-for-google-drive-eugene-2026-11-06)). A package changed later: `load_package`.
- Then Eugene publishes from the app (TikTok, YouTube, Instagram, Facebook as he chooses).

## What the app does not do yet

The app follows the profile in the folder check and the release lookups (no ISRC / UPC on Deezer, no Art Track; `find_codes` refuses). Elsewhere **not yet** (planned): it still offers every platform's tab, and a post's closing line may speak of a song — Eugene picks a fitting one per post. Release checks stay quiet without `release` and codes. If anything in the app treats this folder as a song where it should not, tell Eugene: it is a gap to fix, not to work around ([workflow.md → The app first](workflow.md#the-app-first-eugene-2026-11-04)).
