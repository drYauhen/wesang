# Brief: song package file + how we work across Claude app and Claude Code

- **Status:** done — section 1 built (2026-10-26: package v1, Load from the package, Refresh drafts; the facts are in [song-package.md](../song-package.md), the format may differ from the sketch below); sections 2 and 3 done (the workflow is in `CLAUDE.md`, the docs are split into `docs/*.md`)
- **Date:** 2026-10-25
- **Origin:** discussion in the Claude desktop app (not in Claude Code)
- **Topics:** (1) a "song package" file that Claude prepares and the admin imports; (2) how to keep work transparent between the Claude app and Claude Code; (3) splitting `CLAUDE.md` into smaller docs

---

## 1. Song package file

### The idea

Today the per-platform texts (title, description, tags, hashtags) are written by hand in each post tab. The idea: Claude (outside the app) looks at a song's Drive folder — video(s), the song, the lyrics — and writes **one file with everything the posts need, per platform**. Eugene reviews it, then the admin **imports** it and creates the drafts. No copy-paste by hand.

**No AI inside the app.** The admin stays a normal app. Claude works outside (Claude app or Claude Code), the app only accepts checked data. Same pattern as the registry audit ("audit the platforms").

### What we verified (2026-10-25)

Test on `WeSangVideo/Mr Handyman - Original - 9x16/Mr Handyman - Original - 9x16.mp4` (84 s, 1080×1920, 30 fps):

- Claude can read a video from a connected Drive folder, cut it into frames (ffmpeg, 1 fps, timestamped contact sheets) and understand it: plot, characters, setting, style, edits, on-screen text, transitions, good cover frames.
- Claude **cannot hear audio**. It can get duration, loudness over time, silences, cut points — not the words or the melody. So **the lyrics and the Suno style prompt must be in the folder as text**.
- With the lyrics, Claude matched the video to the song by meaning (verse 1 = car, verse 2 = faucet, bridge = dream / proposal, outro = sighs) and found mismatches (subtitle "Yeah, sure." vs the lyric "Well, all set"; video 84 s vs a ~2.5–3 min song; no audible "music stops" break). So the analysis is useful for checking a clip too, not only for writing texts.

### How it fits the current model

It maps almost 1:1 onto what exists:

| Package | Existing |
| --- | --- |
| song title, body, tags | `items` (song) — the We Sang tab |
| per-platform title / description / tags / options | `posts` (status `draft`) |
| which video goes where | `song_videos` (bound Drive files) |
| limits Claude must respect | `packages/shared/src/registry/platform-requirements.json` |
| description shape | templates `{title} {body} {links} {hashtags}` + `renderDescription` |

Claude reads the registry from the repo, so platform rules are **not duplicated**. The admin validates the import with the same limits anyway.

### Rough shape (sketch, not final)

```json
{
  "version": 1,
  "song": {
    "title": "Mr. Handyman",
    "body": "…",
    "tags": ["rock and roll", "pin-up", "ai music video"],
    "language": "en"
  },
  "posts": {
    "youtube":   { "video": "Mr Handyman - Original - 9x16.mp4", "title": "…", "description": "…", "tags": ["…"], "options": {} },
    "tiktok":    { "video": "Mr Handyman - Original - 9x16.mp4", "description": "… #hashtags" },
    "instagram": { "video": "Mr Handyman - Original - 9x16.mp4", "description": "… #hashtags" }
  },
  "analysis": {
    "summary": "…",
    "coverFrames": [{ "file": "…", "atSeconds": 20 }],
    "notes": ["…"]
  }
}
```

Idea: `description` per post is **optional**. Missing → the admin composes it from the platform template (as "Compose from template" does). Present → Claude's ready text is used. Start minimal (song title / body / tags only), add per-platform texts if templates are not enough.

### What goes into a song folder

- the video(s) (teaser, full clip, …)
- the song (mp3 / wav from Suno) — optional, for duration / structure
- `lyrics.txt` — lyrics + Suno style prompt (**required** for meaning)
- optional: a few lines of notes (audience, language, what to stress)
- the package file Claude writes (e.g. `wesang.json`)

### Open questions

1. **Format:** JSON (with a JSON Schema, like the registry) or something more human-readable (Markdown / YAML with front matter)? JSON + schema fits the codebase best.
2. **How the admin gets it:** read automatically from the bound Drive folder (the service account already reads it; today only videos are listed) vs manual upload in the admin.
3. **File name / location** in the folder (`wesang.json`?).
4. **Import target:** new song (hidden) vs fill an existing song. Rule candidate: import only creates / overwrites **drafts**, never touches `sent` / `published` posts. Show a diff before applying?
5. **Video reference:** by file name (simple, what Claude sees) vs Drive file id (stable across renames; Claude can get it via the Drive connector).
6. **Several videos on one platform** (teaser + full clip on YouTube): `posts` is `UNIQUE (item_id, platform)` — one post per platform per song. Needs a decision if this is wanted.
7. **Title rules:** naming conventions (e.g. language tags in titles) should be written down once as rules Claude follows.
8. **Where the rules for Claude live:** the registry covers limits; tone, hashtag strategy, title conventions need their own doc (and maybe a Claude skill: "process folder X").
9. **Covers:** should the package suggest cover frames (timestamps) the admin could extract?

### Direction (Eugene, 2026-10-26)

- **The package is a quick start, one way only: JSON → admin.** Eugene works with an agent (Claude app) on a song's folder — lyrics, style, video, audio. The agent proposes the texts (descriptions, titles, tags per platform); after Eugene agrees, it writes them into the JSON. The admin reads the JSON and **fills the drafts**, nothing is published by the import.
- **Batch drafts.** From the JSON the admin creates / fills the tabs of **several platforms at once** — Eugene picks which (e.g. 5 of 10) — instead of adding and filling every tab by hand. Each platform gets its own shape from the same data: tags as a separate field (YouTube) or as hashtags in the text (TikTok / Instagram), its limits, its options.
- Then Eugene reads every tab, fixes what he wants, and publishes what he wants, tab by tab, as today.
- **No write-back for now** (admin → JSON). After the import the database is the truth; the JSON is the starting point. A sync back may come later "for cleanliness" — not now.

### Content split (agreed, 2026-10-26)

The package holds only the writing — title, description, tags, language (+ optional per-platform overrides, reserved); the admin assembles each platform's post by rules (templates, tags as a field or #hashtags, links only where clickable, limits). Schema v1 and the rules: [docs/song-package.md](../song-package.md). Revised the same day (Eugene): **the package fills only the song** (We Sang tab, the master record: Load from the package → the form → Save); **the platforms are filled from the saved song** (Refresh drafts…, + Platform), never from the package. Per-platform overrides dropped from the package. Built: see [docs/song-package.md](../song-package.md). New song now creates an empty song; the package is loaded from inside it (We Sang → ⋯). The New song flow will be reworked later.

### Folder layout (agreed, 2026-10-26)

Layout, file names and scaffolding: [docs/song-folder.md](../../media-kit/_WeSang/docs/song-folder.md) — `<song>.json` (the package), `<song> [Lyrics].txt`, `<song> [Style].txt`, `<song> [Notes].md`, `Video/<song> [Video, Original, 9x16].mp4`, `Audio/<song> [Audio, Original].mp3` — inside the brackets the first element is the codified role, the rest free marks.

### Proposals for the open questions (Claude Code, 2026-10-26)

1. **Format:** JSON + a JSON Schema in the repo (like the registry): easy for the agent to write, easy for the admin to validate.
2. **How the admin gets it:** read from the song's bound Drive folder (the service account already reads it; `drive.readonly` is enough for one-way). Manual upload as a fallback.
3. **Name:** `<song>.json` at the folder's top level (see [song-folder.md](../../media-kit/_WeSang/docs/song-folder.md)): the one JSON without a role.
4. **Import target:** fills an existing song (bound folder) or creates a hidden one. Touches **only drafts**, never `sent` / `published` posts; shows what will change (a diff per tab) before applying; you choose the platforms.
5. **Video reference:** the Drive file id (stable across renames) plus the file name for humans.
6. **Several videos on one platform:** out of scope while `posts` is one per song and platform.
7.–8. **Rules for the agent** (title conventions, tone, hashtags) in their own doc, e.g. `docs/package-rules.md`; limits come from the registry, not duplicated.
9. **Covers:** an optional cover frame per post (`coverAt` seconds — Instagram's Cover frame field exists now).
- **One JSON, not a file per platform:** it mirrors the data (one song + its posts), shared data (title, text, tags, language) is not duplicated, one file = one import with one diff, and 10 platforms are only ~10–20 KB. A platform section can still be split into its own file later without changing the schema.
- **Lyrics and style stay text files**, not copied into the JSON (one source; humans edit them). The admin can read `<song> [Lyrics].txt` when it needs the lyrics.
- **Schema details:** `version`; `updatedAt` / `updatedBy` (`claude-app` / `eugene`); per post the fields of that platform's tab (`title` where it has one, `description` optional — missing = compose from the template, `tags`, `options` with the same ids as `DISTRIBUTION_PLATFORMS` fields, `video`).
- **If write-back comes later:** the service account needs a write scope and Editor access; it can update a file Eugene created, but creating new files in a personal My Drive probably fails (service accounts have no storage quota) — check then.

---

## 2. Working across the Claude app and Claude Code

### The problem

Discussions and decisions happen in the Claude desktop app; code is written by Claude Code in VS Code. Claude Code knows nothing about the app chats, so Eugene had to retell everything.

### The rule

**The repo is the shared memory.** Claude Code reads `CLAUDE.md` every session; the Claude app can read and write files in the repo folder when it is connected (`+` → Add folder; needed again in every new chat). Chats, app memory and Claude Projects are **not** visible to Claude Code.

- **Claude app** — think, discuss, research, analyse media, decide. Output: a brief in `docs/briefs/`.
- **Claude Code** — "Read `docs/briefs/<file>.md` and implement it". No retelling.
- After implementing: Claude Code updates `CLAUDE.md` / docs and sets the brief's status to `done`.
- Next time in the Claude app: Claude reads `CLAUDE.md` and the briefs to see the current state.
- The Claude app only writes files; commits are made by Eugene or Claude Code.

**`CLAUDE.md` = how things are now. `docs/briefs/` = decisions, intentions, open discussions.**

Brief status: `draft` (thinking) → `agreed` (decided, ready to build) → `done` (implemented, facts moved into the docs).

---

## 3. Splitting `CLAUDE.md`

`CLAUDE.md` is ~45 KB and Claude Code loads all of it in every session. Now non-technical content (decisions, open questions, product thinking) will grow too.

Proposal:

- `CLAUDE.md` stays short: what the project is, working rules (language, small steps, never hardcode the host…), stack, layout, and **a map of links** to the docs.
- Detailed sections move to `docs/` — e.g. `docs/admin.md`, `docs/publishing.md`, `docs/statistics.md`, `docs/google-drive.md`, `docs/registry.md`, `docs/data-model.md`, `docs/site-views.md`, `docs/design-system.md`.
- `docs/briefs/` — briefs like this one.
- Open questions / notes for later could move to `docs/open-questions.md` (or become briefs).
- Claude Code reads a doc when the task needs it, not every time.

To decide: the exact split, and whether to do it now or when `CLAUDE.md` next gets in the way.

---

## Next steps

1. Eugene decides on the open questions (section 1), or discusses them in the Claude app.
2. Try the brief workflow (section 2) with this file.
3. Decide on the `CLAUDE.md` split (section 3); if yes, Claude Code does it.
