# Song cover vs video images

Status: **done** (2026-11-04, audit with Eugene) — the split holds and lives elsewhere now: the song cover is the folder's square `[Cover]` (media-kit/app/contract.md; stored at 1024 px; an existing song takes it by `take_cover`), video covers are `[CoverVideo, <aspect>]` in the library (Drive `_WeSang/docs/images.md`), the app's use of them is the next step. What the public site shows: [open-questions.md](../open-questions.md) (the site waits). Kept for the record.

## The idea

A We Sang song has two sides: the **audio** (the release in the stores) and its **videos** (one or more clips, each posted on several platforms). Their pictures are different things and must not be mixed:

- **Song cover**: square, belongs to the audio. It lives on the We Sang tab (the song's own record), as the release's cover in the stores. This is the current Cover field: Upload image, or Use as cover from Deezer / Apple in the Release block.
- **Video image** (a thumbnail / start frame): in the video's own proportions, belongs to one post on one platform. It lives on that platform's tab, next to the post. Several videos of a song → several images.

They do not have to match. The song's cover is not necessarily a frame of any video.

## What is wrong now

Off Duty's cover is a YouTube thumbnail (1280×720) imported through "Use link preview". By the new meaning it is a video image of the YouTube post, not a song cover. Off Duty is not in the stores, so it has no song cover yet.

## What the platforms allow (to verify before building)

- YouTube: custom thumbnail via `thumbnails.set` (the channel must be verified by phone; at most 2 MB; 1280×720 recommended).
- Instagram: a frame by time (`thumb_offset`, already in the tab as the cover frame) or an image (`cover_url`).
- TikTok: a frame by time (`video_cover_timestamp_ms`), most likely no image upload.
- Facebook Reels: unknown, check.

The source of these images on Drive: the song folder's `Image/` (a role like `[Thumbnail]`, see Drive `_WeSang/docs/song-folder.md`).

## Open questions

- What the site shows for a song (wall, list, details): the song cover, a video image, or something made for it.
- What the disco ball uses: undecided. Probably not the cover as it is. Maybe a smaller copy, maybe something else.
- The stored size of a song cover (around 1000 px was suggested; the site serves the stored file as is).
- First step when this is agreed: a pictures section in the YouTube tab (the main platform for now).
