# Song folder on Google Drive

How a song's folder in the Drive root folder is laid out and named. Written for Eugene, the agent in the Claude app and Claude Code; the admin will rely on the same names (finding the package and the lyrics, maybe reading video variants), so changes here go together with the code that reads them.

## Layout

```
The Last Time/
  The Last Time.json
  The Last Time [Lyrics].txt
  The Last Time [Style].txt
  The Last Time [Notes].md
  Video/
    The Last Time [Video, Original, 9x16].mp4
    The Last Time [Video, Suno, 9x16].mp4
  Audio/
    The Last Time [Audio, Original].mp3
  Image/
    The Last Time [Cover].jpg
    The Last Time [Image, Frame, 0m42s].jpg
```

- **Folder** = the song's name, cleaned for every file system: without `[ ] < > : " / \ | ? *` and without dots (e.g. "Mr. Handyman" → `Mr Handyman`), no trailing space, and **only characters typed on a keyboard**: typographic quotes and dashes become plain ones (`’` → `'`, `–` / `—` → `-`), so a search typed by hand finds the files ("I’m Ready" → `I'm Ready`). The real title (with its dot) lives in the package JSON — the folder name is never used as the title.
- **`Video/`, `Audio/`, `Image/`** (singular, like the roles): Eugene puts the files in by hand. Masters (4K / 5K) are not made for now. `Image/` holds the song's pictures: its cover above all; later maybe frames / screenshots of the videos.
- Subfolders are fine anywhere: the admin lists videos recursively and binds them per file (see [google-drive.md](google-drive.md)).

## File names

```
<song>.<ext>
<song> [<Role>, <mark>, <mark>…].<ext>
```

- **Every file starts with the song's name** (= the folder name). A file that ends up somewhere else is found by a global search for the song.
- **The brackets are optional.** Inside them the **first element is the role** — what the file is, regardless of the extension. The role is codified (the list below; the system may rely on it). Everything after it, comma separated, is **free marks**: variants, formats, notes for Eugene — not codified, write what helps (`Original`, `Suno` for a cut that passes Suno's filters, `Teaser`, `9x16`…).
- Order matters: `The Last Time [Video, Original, 9x16].mp4` is right, `The Last Time [Original, Video, 9x16].mp4` is not (the role must come first).
- Only these characters are special: ` [` opens the brackets, `,` separates elements inside them, `]` closes them. All are allowed on Windows, macOS and Linux. A song name must not contain `[` or `]`; hyphens, dashes, commas and apostrophes in the name are fine (`Rock-a-Bye, Baby`). Parsing: the song = everything before ` [` (or before the extension); inside the brackets split by `,` and trim.

### Roles

| Role | Typical file | What it is |
| --- | --- | --- |
| *(no brackets)* `.json` | `<song>.json` | the song package the admin imports (see [the brief](briefs/2026-10-25-song-package-and-workflow.md)). If more JSON files ever appear, they get a role (e.g. `[Main]`) |
| `Video` | `.mp4`, `.mov` | a video **of the song** (a clip to publish) |
| `Audio` | `.mp3`, `.wav` | the song's audio (from Suno) |
| `Cover` | `.jpg`, `.png` | **the song's cover** (its artwork: the site, the release). Marks for variants: `[Cover, 3x4]`, `[Cover, Square]`… A role of its own, not an `Image` mark, because the system may pick it up (e.g. as the song's cover in the admin) |
| `Image` | `.jpg`, `.png`, `.webp` | any other picture of the song: a frame or a screenshot of a video, a reference… Free marks say what it is (`[Image, Frame, 0m42s]`, `[Image, Thumbnail, YouTube]`) |
| `Lyrics` | `.txt` | the lyrics as in Suno (sections like `[Verse 1]` are fine inside the file) |
| `Style` | `.txt` | the Suno style prompt |
| `Notes` | `.md` | notes for the agent: audience, language, what to stress |

A new kind of file (e.g. footage that did not make it into the clip, to show the agent) gets a new role here first, e.g. `Footage` — so `Video` always means the song's own video.

## Scaffolding a new song

Eugene creates (or names) the song's folder in the Drive root and asks the agent: **"scaffold the song folder for <name> by docs/song-folder.md"**. The agent:

1. Uses the existing folder of that name in the root (creates it if missing). Never touches files that already exist.
2. Creates `Video/`, `Audio/` and `Image/`.
3. Creates these files with a placeholder, so Eugene only has to open them and paste:

   | File | Placeholder |
   | --- | --- |
   | `<song> [Lyrics].txt` | `Paste the lyrics from Suno here.` |
   | `<song> [Style].txt` | `Paste the Suno style prompt here.` |
   | `<song> [Notes].md` | `# <song> — notes` + empty bullets `Audience:`, `Language:`, `Stress:` |
   | `<song>.json` | valid JSON from the start: `{ "version": 1, "song": { "title": "<song>" } }` |

   Create them as plain files (`text/plain`, `text/markdown`, `application/json`) **with conversion to Google types turned off** — a Google Doc is not a `.txt` the admin can read.
4. Fixes what does not follow these rules yet, only by renaming or moving (never deleting): e.g. a folder named after a video file, or a video lying next to the text files instead of in `Video/`. Files are bound by id, so the admin keeps its bindings.
5. Reports what it created, renamed or moved, and what already existed.

**Writing files: prefer the Mac's Google Drive folder.** When the agent reaches the song folder through Google Drive for desktop (the Claude app with that folder added, or Claude Code through `~/Library/CloudStorage/GoogleDrive-…`), it writes files there directly: an existing file is overwritten in place and keeps its Drive file id. The Drive connector stays for what the local folder is not needed for — creating folders, renames and moves — and as the fallback.

The Drive connector of the Claude app and of Claude Code works as Eugene (it sees his whole Drive, unlike the admin's service account): write only inside the root folder, and only when asked. It cannot overwrite a file's content — an updated file is created anew and the old one goes to the trash.

Then the agent fills the package JSON from the lyrics, the style and the videos (after Eugene agrees with the texts): see [song-package.md](song-package.md). The admin loads it one way, into the song (We Sang tab).
