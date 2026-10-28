# Images of a song

A song has two kinds of pictures, and they are different things:

- **The cover** — square, belongs to the song's audio (the release in the stores, the song on the We Sang site). One per song.
- **Video images** (thumbnails, start frames) — in the video's own proportions, belong to one post of one video on one platform. A song with several videos can have several.

They do not have to match: the cover is not necessarily a frame of a video.

## The cover

| | |
| --- | --- |
| Where | `<song>/Image/` |
| Name | `<song> [Cover].jpg` (`.jpeg` / `.png` are fine too) |
| Shape | **square**, the subject centred (the system may crop a little to fill) |
| Size | **2048 × 2048** — the master kept on Drive. The system stores its own smaller copy (1024 px) for the site |
| Format | JPEG, quality ~90 (≈ 1–2 MB at 2048). PNG only when it must be lossless |
| How many | one `[Cover]` per song. Older versions or drafts: rename with `_` in front (`_old cover.png`) or remove them |

If the source is smaller than 2048 (a store cover is 1000–3000, a picture from an image model often ~1024), upscale it: [`../tools/upscale-cover.sh`](../tools/upscale-cover.sh) (free, local, Upscayl's standard 4× model, then 2048 JPEG). Keep the original until Eugene has compared the two side by side.

## Other pictures

| Role in the name | What |
| --- | --- |
| `[Image, Thumbnail, YouTube]` | a video's thumbnail for one platform, in the video's proportions (YouTube: 16:9, 1280 × 720, under 2 MB) |
| `[Image, Frame, 0m42s]` | a frame of a video at a time |
| `[Image, <anything>]` | any other picture of the song: a screenshot, a reference… |

Marks after the role are free (see [song-folder.md](song-folder.md) → File names).
