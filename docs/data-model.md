# Data model

D1 database `wesang`; schema in `migrations/` (each file says what it does). The public API contract (camelCase, `thumbnailUrl` instead of the R2 key) lives in `@wesang/shared`; import it only as `@wesang/shared`.

## Tables

- **`items`**: id, kind (`song` | `profile`, unused), title, description, tags, is_published, published_at, sort_order, created_at, updated_at.
  - Cover: thumbnail_key (R2), cover_width / cover_height, cover_small_key (128 px copy); frame_keys, preview_video_key.
  - Song: hooks (JSON `[{ kind, text }]`, the first is the default), video_texts (JSON `[{ label, marks, description, tags, hooks }]`, `VideoText`; NULL = none — [song-package.md](song-package.md) → Texts for videos), comments (JSON list of texts, the song's first comments; NULL = none — [publishing.md](publishing.md) → Comments), profile (a folder profile id; NULL = the default — [profiles.md](profiles.md)), language / audio_language (BCP-47), drive_folder_id / drive_folder_name.
  - Release: isrc, upc, release_check (the stores' last answer, JSON), release_submitted_on (from the package), youtube_track (the Art Track's video id).
- **`item_links`**: item_id, platform, url, sort_order (nullable override). One link per platform per item.
- **`platforms`**: id, label, sort_order (global priority).
- **`posts`**: one publication of a song on a platform; several per song and platform.
  - label, title / description / tags / options, status (`draft` / `sent` / `published`), remote_id / remote_url, published_at, account_id.
  - video_name, video_file_id (one of the song's `song_videos`), cover_file_id (one of that video's covers), remote_video (frame and length as the platform reports, JSON), clip_kind (`CLIP_KINDS`; NULL = the whole song), hook (a kind, `none`, or NULL = the song's first).
  - visibility + visibility_checked_at: what viewers see as the platform last said (`PostVisibility`: public / unlisted / private / scheduled / processing / inbox / draft / restricted / gone), written by a check and the statistics run, cleared when the post goes out again — then `postVisibility` falls back to what we sent.
  - comment (the post's first comment as chosen) + comment_id / comment_at / comment_by (on the platform: posted by the app `app`, found `found`, marked `hand`; NULL comment_at = not there).
  - source + added_by: how the link got here (`LinkSource`: `api` / `hand` / `agent` / `package` / `search`) and who added it.
  - A link platform's post keeps its last page reading in `options` (`pageReadAt`, `pageVideo`, `pageBio`, `pageStores`, `pageStoresSeen`, `pageStoresDoubled`).
- **`song_videos`**: the Drive files confirmed for a song — file_id, name, path, mime_type, size, duration, width / height, md5 (as confirmed), modified_time.
- **`song_video_covers`**: the covers confirmed for a bound video — video_file_id (→ `song_videos (item_id, file_id)`, ON DELETE CASCADE), file_id, name, path, mime_type, size, width / height, modified_time.
- **`releases`** + **`release_targets`**: the upload log (one release = one publish; a target per platform with its post, status, error, result).
- **`connections`**: one account per platform — name, id, encrypted tokens.
- **`link_log`**: every change of a post's link, append-only — item_id, post_id, platform, action (`known` / `added` / `changed` / `removed`), old_url, new_url, source, added_by, at. Written by triggers on `posts` (`link_log_insert` / `_update` / `_delete`), so no code path can forget it; no foreign keys, so it outlives the post.
- **`post_snapshots`**, **`youtube_daily`**, **`stats_runs`**: statistics ([statistics.md](statistics.md)).
- **`tag_categories`** (id slug, name, description, sort_order), **`tags`** (tag_key = `tagKey`, tag, category_id → `tag_categories`, NULL = Uncategorised; aliases JSON, note), **`tag_library_versions`** (the library as `tags.json` before each import, for undo): the tag library — [tags.md](tags.md).
- **`settings`**: key → JSON (below).

## Rules

- **Link order**: links with `item_links.sort_order` first, then the rest by `platforms.sort_order`. The API returns `item.links` ordered; `links[0]` is the default everywhere. The admin edits the global priority (Settings → Platforms); the per-item override has no UI.
- **Settings**: defaults in `DEFAULT_SETTINGS` (`@wesang/shared`). Public `GET /api/settings` returns only `PublicSettings`; the admin reads and writes the whole `SiteSettings`. A new setting = `SiteSettings`, defaults, `settingsFromRows`, `validateSettings`, its place in the admin — no migration.
- **Rebuilding a table in D1**: foreign keys cannot be turned off and dropping a parent runs its ON DELETE actions, so keep the children through backup tables (as `0009` and `0015` do). **A migration that rebuilds `posts` must recreate the `link_log` triggers.**
- A data fix goes in a migration too (as `0028`), never as an ad-hoc write to production.
