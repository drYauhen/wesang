# Brief: content policy for tags and descriptions

- **Status:** done (2026-10-26, Claude Code) — the template line (to do 5) is Eugene's call, see below
- **Date:** 2026-10-26
- **Origin:** discussion in the Claude app while writing the packages of *Starlight* and *Faster Than Light*
- **New doc (already written):** Drive `_WeSang/docs/content-guide.md` — how we write a song's description and tags. Principles + the two songs as examples.

## Decisions

1. **Tags: at most 5 per song**, ordered by importance, one per facet, only discovery terms. No title, no `we sang`, no AI tags (the platforms' AI switches are set on publish), no generic tags. The same ≤ 5 go everywhere (YouTube tags field, TikTok / Instagram hashtags).
2. **Description:** 2–4 sentences, written for search and for a stranger: setting / era → one line tying the clip to the song → optional line on the song's theme → a short note on the sound. Nothing obvious from the clip, nothing already in the tags, no meaningless details.
3. **Links:** full clip → no link to the song; fragment → `Full version on Suno.` in the description. "All links in bio" is a **template** line per platform, not part of the song.
4. **Content docs live in this repo for now**, next to the code docs (`docs/content-guide.md`). Later we may split content and code (e.g. `docs/content/`); not now.

Research behind it (Oct 2026): Instagram limits hashtags to **5** per post / Reel since Dec 2025 and says hashtags matter less for reach; TikTok has no hard number, says #fyp-style tags do not help, keywords in the caption matter more; YouTube's tags field has a minor role, more than 60 hashtags in a description makes YouTube ignore all of them.

## To do (Claude Code)

1. **Docs:** add `docs/content-guide.md` to the docs map in `CLAUDE.md`. In `docs/song-package.md` → "Writing it": link the guide and replace the old rules ("Tags: 5–15…", the description rules) with it.
2. **Registry:** Instagram's hashtag limit 30 → **5**. Find the official source (Instagram / Meta announcement or help page) and update `verifiedAt` — the usual audit flow, show the change to Eugene first. Check the TikTok / YouTube entries while there.
3. **Package check:** `song-package.schema.json` — `song.tags` `maxItems: 5`; `validateSongPackage` reports more than 5 by path.
4. **Assembling posts:** `assemblePost` never puts more than the platform's hashtag limit into a text (first N tags, in order) — a song typed by hand can still have more tags than the package allows.
5. **Templates:** offer Eugene a default line `All links in bio.` for TikTok / Instagram (Settings → Platforms → ⚙, or `DEFAULT_SETTINGS`); his call.
6. **`docs/song-folder.md`:** when the song folder is connected to the Claude app through the Mac's Google Drive folder, the agent writes files there directly — the file is overwritten in place (same Drive file id). Prefer this over the Drive connector's "create new + trash old". The connector stays for creating folders and for renames / moves.

## Already done (Claude app, on Drive)

- `WeSang_Media/Starlight/`: scaffolded, files moved / renamed; `Starlight.json` + Notes (Suno link) written — tags rewritten to the new policy.
- `WeSang_Media/Faster Than Light/`: scaffolded, video and audio renamed; `Faster Than Light.json` + Notes written.

## Done (Claude Code, 2026-10-26)

1. `CLAUDE.md` map links the guide; `docs/song-package.md` → "Writing it" points to it (old rules removed, example replaced by Faster Than Light).
2. Registry: Instagram `text.hashtags` 30 → **5** (source: the Dec 2025 @creators announcement as reported — no official Meta page found; the API reference still says 30, so whether the API enforces 5 is unconfirmed); YouTube `text.hashtags` **60** added (YouTube Help 6390658); both `verifiedAt` 2026-10-26. TikTok unchanged (no official number). The publish check now takes every platform's hashtag limit from the registry (was a hard-coded 30).
3. `song-package.schema.json` `song.tags` `maxItems: 5`; `validateSongPackage` reports `song.tags`.
4. `assemblePost` puts at most the platform's hashtag limit into a text (the first tags).
5. Template line `All links in bio.` for TikTok / Instagram: **not added** — Eugene decides (Settings → Platforms → ⚙ → Template, e.g. `{title}\n\n{body}\n\n{hashtags}\n\nAll links in bio.`).
6. `docs/song-folder.md`: write through the Mac's Google Drive folder when available.

## Known limitation

**Superseded 2026-10-29 (Eugene):** the description carries no links and no calls to action at all — `Full version on my Suno.` is gone from the guide and from Starlight. Where links are not clickable the templates add `More songs and videos on my profile.` (`PROFILE_LINE_DEFAULT`, the default for TikTok / Instagram / Facebook); a teaser's "full version" line, if ever, comes from the template too (the idea below). Kept for the history:


**"Full version on my Suno." (was "on Suno"; Eugene, 2026-10-26: one creator, first person singular — see the guide's Voice) lives in the song's description**, but fragment vs full clip is a property of the *video*, not the song. Fine while a song has one clip; once a song has both a full clip and a teaser, the line would show on every post. Later: mark it on the video or post (e.g. the `Teaser` mark in `[Video, Teaser, 9x16]`, or a switch in the tab) and let the template add the line.
