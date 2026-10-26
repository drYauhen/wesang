# Song folder on Google Drive

How a song's folder in the Drive root folder is laid out and named. Written for Eugene, the agent in the Claude app and Claude Code; the admin will rely on the same names (finding the package and the lyrics, maybe reading variants from video names), so changes here go together with the code that reads them.

## Layout

```
The Last Time/
  The Last Time [Lyrics].txt
  The Last Time [Style].txt
  The Last Time [Notes].md
  The Last Time [WeSang].json
  Video/
    The Last Time | Original | 9x16.mp4
    The Last Time | Suno | 9x16.mp4
  Audio/
    The Last Time | Original.mp3
```

- **Folder** = the song's name, without the characters `. / \ : * ? " < > | [ ]` (e.g. "Mr. Handyman" → `Mr Handyman`). The real title (with its dot) lives in the package JSON — the folder name is never used as the title.
- **`Video/`, `Audio/`**: Eugene puts the files in by hand. Masters (4K / 5K) are not made for now; if they come, they get their own subfolder.
- Subfolders are fine anywhere: the admin lists videos recursively and binds them per file (see [google-drive.md](google-drive.md)).

## File names

```
<song>[ [<Role>]][ | <mark>]*.<ext>
```

- **Every file starts with the song's name** (= the folder name). A file that ends up somewhere else is found by a global search for the song.
- **`[Role]`** in square brackets says what the file is. Text files always have one; media files may leave it out (the folder and the extension say it). Roles so far:

  | Role | File | Content |
  | --- | --- | --- |
  | `Lyrics` | `.txt` | the lyrics as in Suno (sections like `[Verse 1]` are fine inside the file) |
  | `Style` | `.txt` | the Suno style prompt |
  | `Notes` | `.md` | optional notes for the agent: audience, language, what to stress |
  | `WeSang` | `.json` | the song package the admin imports (see [the brief](briefs/2026-10-25-song-package-and-workflow.md)) |

- **`| mark`**: marks after vertical bars, in a fixed order for media — first the variant, then the format:
  - variant: `Original` (the file as made), `Suno` (a cut that passes Suno's filters), `Teaser`, `Full`… — new ones are added here when they appear;
  - format (video): `9x16`, `16x9`, `1x1`, `4x5`.
  Text files may carry marks too (e.g. `The Last Time [Lyrics] | v2.txt`).
- **Separators**: ` [` and ` | ` (with the spaces). A song name must not contain `[`, `]` or `|`; hyphens and dashes are fine (`Rock-a-Bye`). Parsing: the song = everything before the first ` [` or ` | `; the role = inside the brackets; the marks = the parts between bars; the format mark matches `<n>x<n>`.
- `|` is allowed on macOS and Google Drive, not on Windows (a download or sync to Windows replaces it).

## Scaffolding a new song

Eugene creates (or names) the song's folder in the Drive root and asks the agent: **"scaffold the song folder for <name> by docs/song-folder.md"**. The agent:

1. Uses the existing folder of that name in the root (creates it if missing). Never touches files that already exist.
2. Creates `Video/` and `Audio/`.
3. Creates the files below with a one-line placeholder, so Eugene only has to open them and paste:

   | File | Placeholder |
   | --- | --- |
   | `<song> [Lyrics].txt` | `Paste the lyrics from Suno here.` |
   | `<song> [Style].txt` | `Paste the Suno style prompt here.` |
   | `<song> [Notes].md` | `# <song> — notes` + empty bullets `Audience:`, `Language:`, `Stress:` |
   | `<song> [WeSang].json` | valid JSON from the start: `{ "version": 1, "song": { "title": "<song>" } }` |

4. Reports what it created and what already existed.

Later the agent fills the package JSON from the lyrics, the style and the videos (after Eugene agrees with the texts); the admin imports it one way, into drafts.
