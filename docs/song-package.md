# Song package (`<song>.json`)

The authored content of one song, in its Drive folder (layout: [song-folder.md](song-folder.md)). Written by an agent (the Claude app, Claude Code) together with Eugene; read by the admin, one way, to fill drafts. Schema: `packages/shared/src/package/song-package.schema.json`; check: `validateSongPackage` (`@wesang/shared`).

## The split: writing vs assembling

- **The package holds what has to be written**: the song's title, the text about it, its tags, its language. Nothing that a rule can compute.
- **The admin assembles every platform's post** from it, by rules that live in the app:
  - the description = the platform's template (Settings → Platforms → ⚙): `{title}` where the platform has no title field (TikTok, Instagram), `{body}` = the song's description, `{links}` only where links are clickable (YouTube; not in Shorts, not on TikTok / Instagram), `{hashtags}` where tags live in the text;
  - tags = YouTube's tags field, or `#hashtags` (spaces removed) on TikTok / Instagram;
  - limits (title / caption length, 30 hashtags…) from the [registry](registry.md);
  - options (AI label, visibility, language…) from the platform's defaults (⚙ → New tabs start with).
- **`posts.<platform>` overrides** are optional and only for what must differ (a YouTube title with a subtitle, fewer hashtags on Instagram, a ready text). Leave them out by default.

## Fields (version 1)

```json
{
  "version": 1,
  "song": {
    "title": "Mr. Handyman",
    "description": "A pin-up rock and roll song about a handyman who fixes everything but his heart.",
    "tags": ["rock and roll", "pin-up", "ai music video"],
    "language": "en"
  },
  "updatedAt": "2026-10-26T12:00:00Z",
  "updatedBy": "claude-app"
}
```

| Field | | What |
| --- | --- | --- |
| `version` | required | `1` |
| `song.title` | required | the real title, punctuation included ("Mr. Handyman"; the folder is `Mr Handyman`) |
| `song.description` | | the text about the song — the `{body}` of every description. Plain text, no links, no hashtags (the admin adds them) |
| `song.summary` | | a one- or two-sentence version; reserved, not used yet |
| `song.tags` | | words or phrases without `#` ("rock and roll") |
| `song.language` | | BCP-47 of the title and text (`en`) |
| `song.audioLanguage` | | BCP-47 of what is sung, if it differs |
| `posts.<platform>` | | overrides: `title`, `description` (the full text, no template), `tags`, `options` (the tab's option ids, e.g. `{"aiGenerated": true}`), `video` (a file name in the folder) |
| `updatedAt`, `updatedBy` | | when and who (`claude-app`, `claude-code`, `eugene`) |

## Writing it (for the agent)

1. Read `<song> [Lyrics].txt`, `<song> [Style].txt`, `<song> [Notes].md` and look at the videos (frames; the agent cannot hear audio).
2. Propose the title (as in the lyrics / Suno), the description and the tags to Eugene; write the file only after he agrees.
3. Keep the description platform-neutral: no links, no hashtags, no "link in bio" — the templates add what each platform needs. Stay within the shortest caption limit that matters when it will be used alone (TikTok / Instagram 2,200 characters including title and hashtags).
4. Tags: 5–15, most specific first (the order is kept; Instagram allows 30 hashtags, YouTube 500 characters of tags in all).
5. Overwrite the file in the folder (the Drive connector cannot change a file's content: create the new one, trash the old one), valid against the schema.

## Import into the admin

Song page → **Update from the package…** (`PackageDialog.tsx`; `GET /api/items/:id/package` reads the package from the song's bound Drive folder: the JSON without a role at its top level — the one named after the folder first — parsed and checked with `validateSongPackage`; errors are listed by path).

- One row for the song itself (We Sang tab: title, description, tags) and one per platform we publish to, each with what would change. Preselected: the song and the drafts that change; a platform without a tab is opt-in ("new tab"). **Sent / published posts are never touched** (their rows are disabled).
- A post is built by `assemblePost` (`@wesang/shared`): its title where the platform has one (the package's override, else the song's), the text from the platform's template with the song's links and tags — or the override's full text —, tags as a field where the platform has one, options kept as they are in the tab (a new tab: the platform's defaults from ⚙) with the song's language / audio language where the platform has such fields and the override's options on top.
- **Apply** saves the chosen parts; only the tabs it changed reload (other tabs keep their unsaved edits); a draft with unsaved edits is marked ⚠ in the list, since they are replaced.
- Next: "+ Platform" as a checklist; New song → From a Drive folder (create the song, bind the folder, choose the platforms in one go).
