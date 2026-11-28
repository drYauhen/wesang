# Tags: the library and an agent

How the We Sang app keeps tags, and what an agent does with them: tags a song, or improves the library. The file's shape: [`tag-library.schema.json`](tag-library.schema.json). Like the rest of this folder, generated from the app's repository.

## How the app keeps them

- **The library lives in the app's database**, sorted into categories (genre, mood, relationships…). Eugene edits it in the admin (**Tags**). `tags.json` is only how it travels to an agent and back: the app reads one from the library folder only when asked (`import_tag_library`), never by itself.
- **One tag = one hashtag.** Tags become `#Hashtags` (words joined, letters and digits only): `progressive rock`, `Progressive-Rock` and `progressiverock` are one tag. The library never holds two of them.
- A tag has one category or none (`uncategorised`: added on the go, to sort), **aliases** (other spellings that find it in the admin's search; never written on a song) and a **note** (what it means, when to use it).
- **Songs keep their tags as text.** Removing or respelling a tag in the library never touches a song: the song keeps the old text, now marked unknown (? in the admin).

## Tagging a song

1. `list_tags` (MCP `we-sang`): `library` is the library.
2. Choose the song's tags (the package's `song.tags`, a text for videos' `tags`) from it: at most 5, by importance ([contract.md](contract.md#fields-version-1)).
3. Nothing fits: coin one. It is allowed — the app marks it unknown. Say which tags you coined; once Eugene approves one for the library, add it with `update_tag_library` (below), or he adds it from the song (**Add to the library…**).

## A few tags into the library: `update_tag_library`

For tags Eugene approved (a coined tag, a new alias, a tag in another category), without a file:

1. `update_tag_library` with `tags` (each: `tag`, and only what changes — `category`: an id from `list_tags`, `null` = uncategorised; `aliases`: the whole new list; `note`) and / or `remove`. Without `apply` it only shows: what would change, `stillUnknown` (song tags the library would still lack) and a `fingerprint`.
2. **Show it to Eugene.** After his yes, call it again with the same input, `apply: true` and the `fingerprint`; it refuses if the library changed since (show again).
3. The rest of the library stays as it is; categories are not changed this way (a whole file, below). Songs are never touched. Undo: **Tags → ⋯ → Restore the library before the last import…**

## Improving the library (a whole file)

For new or renamed categories, or sorting much of the library:

1. **Start from the app**: `list_tags`. `library` is the current `tags.json`; `onSongs` lists every tag on a song with the songs carrying it and `inLibrary` — the ones not in it are the library's gaps, the first to sort.
2. **Write a whole new `tags.json`** (the import replaces the library; what the file leaves out is removed): `_WeSang/tags/tags-<YYYY-MM-DD>.json`. Validate it against the schema.
3. **Import it with `import_tag_library`** (`file`: its name in `_WeSang/tags/`; wait about 30 seconds after writing, for Drive). Without `apply` it reads the file and only shows what would change (categories added / removed / renamed; tags added, removed, moved, changed), `stillUnknown` and a `fingerprint`.
4. **Show it to Eugene.** After his yes, call it again with `apply: true` and the `fingerprint`; it refuses if the library or the file changed since (show again). Undo: **Tags → ⋯ → Restore the library before the last import…** Eugene can also import the file himself (**Tags → Import tags.json…**).

Rules for the file:

- **Keep what is there** unless Eugene asked otherwise: a tag dropped from the file leaves the library. Before removing or respelling a tag on songs (`onSongs`), say which songs it leaves unknown.
- **Category `id`s are stable** (a slug: `people-identity`); rename a category by its `name`. A new `id` is a new category. Each category has a `description`: what belongs there.
- **A tag as written on a song**: lower case words (`woman power`, `80s`), at most 40 characters, no commas, no `#`. Proper names keep their case (`Suno`).
- **A spelling variant is an alias, not another tag** (`synthwave` with aliases `synth wave`, `outrun`). Two tags making one hashtag: the import refuses the file.
- **A tag in one category**, the one a listener would look in; `uncategorised` emptied where you can.
- **Useful over many**: tags people search for or follow on YouTube, TikTok and Instagram, that fit our songs. Sources for ideas: Last.fm (`tag.getSimilar`, top tags), MusicBrainz genres, the platforms' search suggestions. A tag no song of ours would carry is noise.
- Up to 50 categories and 5000 tags.
