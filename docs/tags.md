# Tags

Our own tag library, sorted into categories (genres, moods, relationships…), so a song's tags are picked rather than made up, and the gaps show. Decisions: [the brief](briefs/2026-11-15-tags.md).

## The library

- **D1 is the library** (`tag_categories`, `tags`, `tag_library_versions` — [data-model.md](data-model.md)); the admin reads and edits it there. Code: `packages/shared/src/tags.ts`, `admin/worker/tags.ts` (`/api/tags`).
- **One tag = one hashtag**: `tagKey` (letters and digits, lower case) — `progressive rock`, `Progressive-Rock` and `progressiverock` are one tag (#ProgressiveRock).
- A tag has one category or none (**Uncategorised**: added on the go, to sort), aliases (other spellings that find it; never written on a song) and a note. Categories are data (id = a stable slug, name, description, order), changed through `tags.json`; the starting eight come with migration `0031`.
- **Songs keep their tags as text.** A tag leaving the library stays on its songs, marked unknown.

## tags.json: the way to an agent and back

- The library as a file (`TagLibraryFile`, schema `packages/shared/src/tag-library.schema.json`, synced to Drive `_WeSang/app/` by `npm run media-kit:sync`): categories in order, each with its tags (a text, or `{ tag, aliases, note }`), plus `uncategorised`.
- **Tags → Export tags.json** downloads it; an agent (or Eugene) changes it; **Import tags.json…** shows what changes (`tagLibraryDiff`: categories added / renamed / removed, tags added / removed / moved / changed) and then **replaces the whole library**. The library before is kept (the newest 10); **⋯ → Restore the library before the last import…** brings it back, keeping the current one in its place (so a restore undoes the same way).
- MCP `list_tags` returns `library` (the library as `tags.json`) and `onSongs` (every tag on a song, its songs, `inLibrary`: the gaps), so agents writing a package choose from it.
- MCP `update_tag_library`: an agent adds, edits or removes tags Eugene approved, one by one (`planTagChanges` in `admin/worker/tags.ts`: at most 200 at once; a field left out keeps the tag's own). Two steps as `load_package`: the diff + `stillUnknown` + a fingerprint (of the library and the changes), then `apply` with that fingerprint, refused if anything changed. Written as an import is (`replaceLibrary`: the library before kept, Restore undoes it). Categories only through a whole `tags.json`.
- MCP `import_tag_library`: an agent imports a whole `tags.json` it wrote in `_WeSang/tags/` (`planTagImport`: read from Drive by name, at most 1 MB, checked like an admin import). The same two steps (fingerprint of the library and the parsed file) and the same write (`replaceLibrary`).
- **The agents' rules** (tagging a song, improving the library, where the file goes): [media-kit/app/tags.md](../media-kit/app/tags.md), synced to Drive `_WeSang/app/`.
- Ideas for an agent improving the file (research 2026-11-15, in the brief): Last.fm (`tag.getSimilar`, top tags), MusicBrainz genres, YouTube search suggestions.

## In the admin

- **Tags** (header section, `/tags`, `TagsPage.tsx`): the library by category, Uncategorised first; each category with its tag count and how many are on songs, each tag with its songs (`usage`: songs' own tags and their texts for videos). A tag opens its editor (spelling, category, aliases, note; ⋯ → Remove from the library…). Find a tag searches tags and aliases.
- **A song's tags** (We Sang tab, and each text for videos): `SongTagsField` → `TagField` of `@wesang/ui`. Pills with × (Delete / Backspace on a focused pill); **+** opens the library: search, a chip per category (with how many of its tags the song has), a press adds or removes, "Add “…”" for a tag not there. Unknown tags are dashed with a ?; **Add to the library…** takes them in, each into a category. At most `LIMITS.tags`.
- The library is loaded once and shared by the page and every field (`tagLibrary.ts`).
- Not yet: pills under a post's text, suggestions inside the text (the brief's steps 2 and 3).
