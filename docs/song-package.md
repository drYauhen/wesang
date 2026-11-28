# Song package in the app

How the app uses a song's package `<song>.json`. Where it lives and its fields: [media-kit/app/contract.md](../media-kit/app/contract.md). How to write it: the library's own docs on Drive, `_WeSang/docs/song-package.md` and `content-guide.md`. Schema: `packages/shared/src/package/song-package.schema.json`; check: `validateSongPackage`.

## The chain

```
<song>.json (optional) ──► the song = We Sang tab (master record) ──► platform drafts
```

- **The package is the source of truth for the song** (Eugene). A better text is written in the package, then loaded into the song and the drafts. Changing it is always safe: nothing reads it on its own, and posts that went out keep what went out. A hand edit in the app is Eugene's choice for that place; the next Load from the package replaces the song's fields (showing the difference first).
- **It holds what has to be written**: title, the text about the song, tags, languages, hooks (kinds from `_WeSang/hook-kinds.json`), texts for its videos (`videoTexts`), first comments (`comments`: a post picks one, they never go into the drafts' text — [publishing.md](publishing.md) → Comments), the folder's profile (`profile` — [profiles.md](profiles.md)), the release's submission day, and the song's pages made outside the app (`links`). Nothing a rule can compute, nothing per platform.
- **The platforms are filled from the saved song only** (`assemblePost`; [publishing.md](publishing.md) → Texts and templates): the platform's template over the song's text, the title with the post's hook (`{title} — {hook}`), the tags as YouTube's field or `#CamelCase` hashtags, the languages, the platform's default options, the [registry](registry.md)'s limits. **The song's description never carries links or calls to action, and never says what the clip is** — those are the template's.
- A per-platform need is a template (⚙) or a hand edit in the tab. If the song ever needs a per-platform field, the song grows first, then the package and `contract.md`.

## Texts for videos

The song's description, tags and hooks are about the song itself (the site; SoundCloud and HyperFollow pages, made outside the app). A clip with a story of its own gets a **text for videos** (`items.video_texts`, `VideoText` in `packages/shared/src/video-texts.ts`; the package's `videoTexts`, rules in the [contract](../media-kit/app/contract.md#texts-for-videos)):

- **Which post takes it**: `songForVideo(song, videoName)` — the text whose marks are all in the video's name, the most marks first; none → the song's own. No video yet (+ Platform, a new tab in Refresh drafts): the text for every video (no marks), if any. Its empty fields are the song's.
- Every filling goes through it: Fill from the song, + Platform, Refresh drafts, `load_package`. Choosing another video in a draft re-fills a text still as the template made it (as a Short does); the draft's status row says which text it takes; its hook choices are that text's.
- **We Sang tab → Texts for videos** (`VideoTextsField.tsx`): label, marks, description, tags, hooks; Load from the package fills them (the package left them out → kept).
- **Scope** (Eugene, 2026-11-15): the song package is the song and its videos; it grows only within that (e.g. a text for some platforms, later, as another optional field of a text). Other kinds of posts (Threads-like, production notes) will be a separate entity with its own package and its own place in the admin, bound to the song's folder — not fields of this one.

## In the admin

- **We Sang tab → ⋯ → Load from the package…** (`PackageLoad.tsx`, `GET /api/items/:id/package`: the package of the bound folder — the top-level JSON without a role, the one named after the folder first — checked, errors listed by path). Shows what changes (title, description, tags, languages); **Fill the form** puts it in as unsaved edits; Save stores it. Fields the package leaves out keep the form's.
- **Links** (the contract → Links), in the same dialog, against the song's link posts (`packageLinkChanges`): new, the same (another address of the same page counts as the same), another page, only in the song (kept). **Apply N links** (`POST /api/items/:id/package-links` `{ replace }`) reads the package again on the server, adds the new ones, replaces a changed one only when ticked (`source` `package`, `added_by` = the link's `addedBy`, else the package's `updatedBy`); none is removed.
- **Hooks** (We Sang tab → Hooks, `HooksField.tsx`; `items.hooks`): kind (`GET /api/drive/hook-kinds`) + text, ↑ to reorder (the first is the default). Load from the package checks the kinds against the dictionary (unknown → the package cannot be used; dictionary unreadable → not checked, said so). Each post: **Hook in the title** (the song's hooks or No hook) rewrites the title at once — the title field, or a caption's title line (`titleLine`: ends with a full stop unless the hook ends in . ! ? …). Editable while the post is (a draft, or a published post in Edit).
- **Refresh drafts…** (`RefreshDrafts.tsx`): a row per platform with what would change in its draft, or "new tab", from the **saved** song; the changing drafts preselected, new tabs opt-in; **sent / published posts are never touched**. Only the applied tabs reload; a draft with unsaved edits is marked ⚠.
- **+ Platform** adds a tab already filled from the song.
- **Agents** do both steps with `load_package` ([admin.md](admin.md) → MCP): shown first, written after Eugene's yes; the comparison is the shared `fromPackage`.
- **New song → from a Drive folder** fills the song from its package at once ([admin.md](admin.md) → New song); an empty song is filled by hand or bound later and loaded.
