# Song package (`<song>.json`)

The authored content of one song, in its Drive folder (layout: [song-folder.md](song-folder.md)). Written by an agent (the Claude app, Claude Code) together with Eugene; read by the admin, one way, into **the song** (its We Sang tab) — never into the platforms directly. Schema: `packages/shared/src/package/song-package.schema.json`; check: `validateSongPackage` (`@wesang/shared`).

## The chain

```
<song>.json (optional) ──► the song = We Sang tab (master record) ──► platform drafts
```

- **The package holds what has to be written**: the song's title, the text about it, its tags, its languages. Nothing that a rule can compute, nothing per platform.
- **The song** can be typed by hand or filled from the package (We Sang tab → **Load from the package…**: fills the form, you check and Save).
- **The platforms are filled from the saved song only**, by rules in the app (`assemblePost`):
  - the description = the platform's template (Settings → Platforms → ⚙): `{title}` where the platform has no title field (TikTok, Instagram, Facebook), `{body}` = the song's description, `{links}` only where links are clickable (YouTube; not in Shorts, not on TikTok / Instagram / Facebook), `{hashtags}` where tags live in the text;
  - tags = YouTube's tags field, or `#Hashtags` on TikTok / Instagram / Facebook (words joined, each capitalised: `progressive rock` → `#ProgressiveRock`, the same tag as `#progressiverock`);
  - the song's languages → YouTube's language / audio language;
  - other options (AI label, visibility…) as they are in the tab, or the platform's defaults (⚙ → New tabs start with) for a new tab;
  - limits (title / caption length, hashtags: Instagram 5, YouTube 60…) from the [registry](registry.md).
- Anything platform-specific beyond that is a template (⚙) or a hand edit in the tab. If the song ever needs a per-platform field (e.g. its own YouTube title), the song grows first, then the package.

## Fields (version 1)

```json
{
  "version": 1,
  "song": {
    "title": "Faster Than Light",
    "description": "1970s Grand Prix. He is still deciding how to begin, but she already knows the ending. A playful song about a woman who reads every move before it's made. Retro pop with piano and analog synths.",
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
| `song.title` | required | the real title, punctuation included ("Mr. Handyman"; the folder is `Mr Handyman`) |
| `song.description` | | the text about the song — the `{body}` of every description. Plain text, no links, no hashtags (the admin adds them) |
| `song.summary` | | a one- or two-sentence version; reserved, not used yet |
| `song.tags` | | **at most 5**, by importance; words or phrases without `#` ("retro pop") |
| `song.language` | | BCP-47 of the title and text (`en`) → the song's Language |
| `song.audioLanguage` | | BCP-47 of what is sung, if it differs → the song's Audio language |
| `updatedAt`, `updatedBy` | | when and who (`claude-app`, `claude-code`, `eugene`) |

## Writing it (for the agent)

**What to write and how: [content-guide.md](content-guide.md)** (the goal, tags — at most 5, one per facet —, the description's parts, what stays out, worked examples). In short:

1. Read `<song> [Lyrics].txt`, `<song> [Style].txt`, `<song> [Notes].md` and look at the videos (frames; the agent cannot hear audio).
2. Propose the title (as in the lyrics / Suno), the description and the tags to Eugene, with a reason per tag; write the file only after he agrees.
3. The description stays platform-neutral: no links, no hashtags, no "link in bio" — the templates add what each platform needs.
4. Write the file valid against the schema: in place through the Mac's Google Drive folder when the agent has it (same file id), else with the Drive connector (create new, trash old) — see [song-folder.md](song-folder.md).

## In the admin

- **We Sang tab → ⋯ → Load from the package…** (`PackageLoad.tsx`; `GET /api/items/:id/package` reads the package from the song's bound Drive folder: the JSON without a role at its top level — the one named after the folder first — parsed and checked with `validateSongPackage`, errors listed by path). Shows what changes (title, description, tags, languages), **Fill the form** puts it into the form as unsaved edits (● on the tab); Save stores it. Fields the package leaves out keep the form's.
- **Refresh drafts…** on the song page (`RefreshDrafts.tsx`): one row per platform we publish to, with what would change in its draft — or "new tab" —, from the **saved** song; preselected: the drafts that change, new tabs opt-in; **sent / published posts are never touched**. Apply saves the chosen drafts; only those tabs reload (others keep unsaved edits; a draft with unsaved edits is marked ⚠). Unsaved edits in the We Sang tab are not included (a warning says so).
- **+ Platform** adds one tab already filled from the song (the same `assemblePost`).
- **New song** creates an empty, hidden song at once and opens its page: fill it by hand, or bind its Drive folder (Videos) and ⋯ → Load from the package. (New song from a platform stays as it is for now.)
