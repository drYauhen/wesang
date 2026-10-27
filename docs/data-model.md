# Data model

`items`: id, kind (`profile` | `song`), title, description, thumbnail_key (R2) + cover_width / cover_height, frame_keys, preview_video_key, is_published, published_at, tags, language / audio_language (BCP-47, songs), sort_order, drive_folder_id / drive_folder_name, created_at, updated_at.
`item_links`: item_id, platform, url, sort_order (nullable, per-item override). One link per platform per item.
`platforms`: id, label, sort_order (global priority).
`posts`: one publication of a song on a platform — label, its own title / description / tags / options, status (`draft` / `sent` / `published`), remote_id / remote_url, published_at, account_id, video_name. Several per song and platform (since `0015`).
`song_videos`: the Drive files confirmed for a song — file_id, name, path, mime_type, size, duration, width / height, md5, modified_time.
`releases` + `release_targets`: the upload log (one release = one publish, a target per platform with its post, status, error and result).
`connections`: one connected account per platform — account name and id, encrypted tokens.
`post_snapshots`, `youtube_daily`, `stats_runs`: statistics (see [statistics.md](statistics.md)).
`settings`: key → JSON (below).

Link order rule: links with `item_links.sort_order` first (in that order), then the rest by `platforms.sort_order`. Platforms an item has no link for are skipped. The API returns `item.links` already ordered — `links[0]` is the default everywhere. The admin edits the global priority (Settings → Platforms, drag); per-item override exists in the schema, UI for it is optional/later.

Site settings: `settings` table (key → JSON), defaults in `@wesang/shared` `DEFAULT_SETTINGS`; public `GET /api/settings` returns only `PublicSettings` (what the site uses: `wallFrameSpeed`), admin `GET` / `PUT /api/settings` the whole `SiteSettings` (accounts, templates, Drive root folder, post defaults per platform…). A new setting = add it to `SiteSettings`, defaults, `settingsFromRows`, `validateSettings` and its place in the admin (the Settings page, or a platform's ⚙ dialog `PlatformSettingsDialog`) — no migration.

Schema: `migrations/0001`–`0015` — `0001` items, `0002` item_links + platforms, `0003` more platforms, `0004` `items.cover_width/cover_height` (read from the file header on upload), `0005` `frame_keys`, `preview_video_key`, `0006` settings, `0007` `is_published`, `0008` `connections`, `releases`, `release_targets`, `0009` `clip` → `song` (a table rebuild that keeps `item_links` / `releases.item_id` via backup tables — D1 cannot turn foreign keys off, and dropping a parent runs its ON DELETE actions), `0010` `posts` (filled from the existing platform links and finished uploads), `0011` `connections.account_id`, `posts.account_id`, `0012` `items.drive_folder_id` / `drive_folder_name`, `song_videos`, `0013` `post_snapshots`, `youtube_daily`, `stats_runs`, `0014` `items.language` / `audio_language`, `0015` several posts per song and platform (`posts` rebuilt without UNIQUE (item_id, platform), + `label`, `video_name`; the statistics kept through backup tables, as in `0009`), `release_targets.post_id`. `/media` serves byte ranges (video). The public API contract (camelCase, `thumbnailUrl` instead of the R2 key) lives in `@wesang/shared` (`packages/shared`) and is used by the Workers and the apps. Import it only as `@wesang/shared`.
