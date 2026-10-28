# _WeSang — how the song folders work

Everything an agent (or a person) needs to work with the song folders of **We Sang**: file formats, names, the song package, how to write about a song, covers. Nothing here is about the app that reads these files — only about the files.

**We Sang** is one person's music project (Eugene): songs made in Suno, AI music videos posted on YouTube, TikTok, Instagram and Facebook. The clips often show three women (sometimes one) — that is the project's imagery, not a band.

## The root folder

- Every folder next to `_WeSang/` is **a song**.
- Names starting with **`_` or `.`** are not songs and are ignored by the system (folders and files, at any level). Use `_` to park something: `_Dead`, `_old cover.png`.

## Docs

| Doc | What it covers |
| --- | --- |
| [docs/song-folder.md](docs/song-folder.md) | A song's folder: layout, file names (`Song [Role, marks…].ext`), roles, scaffolding a new song |
| [docs/song-package.md](docs/song-package.md) | The song package `<song>.json`: fields, an example, how to write it |
| [docs/content-guide.md](docs/content-guide.md) | How to write a song's description and tags from its lyrics and clip (at most 5 tags, worked examples) |
| [docs/images.md](docs/images.md) | The cover (square, 2048 px, `[Cover]`) and other pictures of a song |
| [schema/song-package.schema.json](schema/song-package.schema.json) | JSON Schema of the package (check a package against it) |
| [templates/](templates/) | Blank files for a new song (rename `Song` to the song's name) |
| [tools/](tools/) | Helper scripts (e.g. upscaling a cover) |
| [images/](images/) | **The project's identity**: avatars, banners, backgrounds for pages and platforms — the three women, placed to suit each design (centred, to one side…). Not a song's pictures (those live in the song's `Image/`). New identity images go here, named `WeSang_<Role> [<version>, <aspect>].jpg`: `WeSang_Avatar [v2].jpg`, `WeSang_Banner [v9, 16x9].jpg` (role `Avatar` / `Banner`; version: any string that tells files apart, `v1`, `v2`… by date; aspect: width x height, roughly, no dots — 1870 × 841 → `20x9`; none for a square avatar). At least 2048 px on the long side (upscale a smaller one: `tools/upscale-cover.sh` does it for covers) |

## Common tasks

- **Scaffold a new song folder** → [song-folder.md → Scaffolding](docs/song-folder.md#scaffolding-a-new-song).
- **Write a song's package** (title, description, tags) from its lyrics, style and clip → [song-package.md](docs/song-package.md) + [content-guide.md](docs/content-guide.md).
- **Prepare a cover** → [images.md](docs/images.md).

## Rules for working here

- Write only inside this root folder, and only what you were asked to.
- **Never delete** a song's files. Rename or move instead; to retire something, prefix it with `_`.
- **Overwrite a file in place** when updating it (keeps its Drive file id: the system binds files by id). Creating a new file and trashing the old one breaks the binding.
- Propose texts (descriptions, tags) to Eugene first; write them into a file only after Eugene agrees.

This folder is generated from the We Sang repository (`media-kit/`), **except `images/`**, which is Eugene's own: edits elsewhere in `_WeSang/` are overwritten on the next sync — suggest changes to Eugene instead.
