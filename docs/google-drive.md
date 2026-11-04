# Google Drive (admin): the songs' videos

## Access

- A Google Cloud **service account** (`wesang-drive@…`, project `wesang`, key = admin secret `GOOGLE_DRIVE_SERVICE_ACCOUNT`, scope `drive.readonly`). Eugene shares **only the root folder** with it (Viewer): the app sees that folder and nothing else, no consent screen.
- One write, scope `drive`: `_WeSang/songs.json`, the only file it is Editor of ([publishing.md](publishing.md) → songs registry).
- `admin/worker/drive/google-drive.ts` signs an RS256 JWT (WebCrypto) and exchanges it for a token per request.
- Rejected: `drive.readonly` by OAuth (the whole Drive), `drive.file` + Picker (a picked folder does not open its children).
- **Settings → Google Drive**: status ("✓ We Sang · N folders" or what is wrong), the service account's address (Copy), ⚙ for the root folder (`driveRootFolder`: a link or id), **Write now…** for `songs.json`.

## Layout

- One root folder, **a folder per song** inside it. What the code reads: [media-kit/app/contract.md](../media-kit/app/contract.md); the library's own layout and names: Drive `_WeSang/docs/song-folder.md`.
- **Names starting with `_` or `.` are skipped** everywhere (`isIgnored`): `_WeSang/` is the service folder; `_` parks anything.
- Videos are listed recursively (`folderVideos`, depth 4, 40 listings); pictures to depth 2 (`folderImages`, with width / height).

## Binding

`admin/worker/drive/songs.ts`; We Sang tab → **Videos** (`SongVideosField`).

- **Manual and confirmed**: a folder never becomes a song by itself; one folder per song. "Bind a Drive folder…" → the folder → its videos pre-checked → uncheck what takes no part (a 4K master) → **Confirm**. "Edit files…" later: the confirmed files checked, new ones not. Exceptions: New song from a folder and an agent's `create_song_from_folder` bind all videos at once ([admin.md](admin.md) → New song, Agents).
- **Video covers** (`[CoverVideo…]`) belong to a video: listed under each video, disabled while it is unchecked; a new folder checks the ones named for it (`coversByName`: every mark of the cover is one of the video's), a bound folder the confirmed ones; any cover may go with any video (`song_video_covers`; the PUT's `covers`: video id → cover ids). Proportions are compared only when a post is published.
- **Stored by Drive file id** (`song_videos`; the song keeps `drive_folder_id` / `drive_folder_name`), so renames keep it. Moving a song folder out of the root breaks access.
- `GET /api/items/:id/videos` compares with Drive: `missing`, `changed` (md5 differs from the confirmed one), and refreshes the stored facts (name, path, size, duration). The stored size is what the relay checks ranges against.
- Rows: format · duration · resolution · size, ⚠ with what does not fit which platform.
- The song's cover from the folder's `[Cover]`: `GET /api/items/:id/drive-cover/:fileId` (only a cover of the bound folder).

## Player

▶ on a bound video (`VideoPlayer.tsx`): a `<video>` of the original, streamed by `GET /api/items/:id/videos/:fileId/stream` (`driveStream`: Range goes to Drive, 206 back, seeking works; only the song's bound files). A format the browser cannot play shows a message; "Open in Google Drive ↗" is always there. Not Drive's preview iframe: it needs the viewer's Google login.

## Publishing from Drive

- A draft picks its video (`VideoSourcePicker`): a bound video (the first that fits is preselected; unfit ones ⚠) or a file from the computer.
- The browser drives the loop (`admin/src/deliver.ts`); `admin/worker/distribute/drive-relay.ts` reads each range from Drive (`driveRange`) and passes it on: `…/youtube/drive-chunk` (8 MiB into the resumable session), `…/tiktok/drive-chunk`, `…/instagram/drive-part` and `…/facebook/drive-part` (parts of the temporary R2 file).
- Only a file bound to the release's song can be read; ~3 subrequests a chunk. Drive and Worker traffic are free.
