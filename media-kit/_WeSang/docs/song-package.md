# The song package (`<song>.json`)

The authored content of one song, at the top of its folder (layout: [song-folder.md](song-folder.md)), named after the folder: `The Last Time/The Last Time.json`. Written by an agent together with Eugene; the We Sang system reads it into the song's record, and every platform's post (YouTube, TikTok, Instagram, Facebook) is built from that record by rules. Schema: [`../schema/song-package.schema.json`](../schema/song-package.schema.json).

**The package holds only what has to be written**: the song's title, the text about it, its tags, its languages. Nothing a rule can compute, nothing per platform:

- each platform's description is the song's description inside the platform's template, which adds the title where the platform has no title field, links where they are clickable, and the hashtags;
- the tags become YouTube's tags field, or `#Hashtags` on TikTok / Instagram / Facebook (words joined, each capitalised: `progressive rock` → `#ProgressiveRock`);
- the platforms' limits (caption length, at most 5 hashtags on Instagram…) are applied by the system.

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
| `song.description` | | the text about the song. Plain text, no links, no hashtags (the templates add them) |
| `song.summary` | | a one- or two-sentence version; reserved, not used yet |
| `song.tags` | | **at most 5**, by importance; words or phrases without `#` ("retro pop") |
| `song.language` | | BCP-47 of the title and text (`en`) |
| `song.audioLanguage` | | BCP-47 of what is sung, if it differs |
| `updatedAt`, `updatedBy` | | when and who (`claude-app`, `claude-code`, `eugene`, or the agent's name) |

## Writing it

**What to write and how: [content-guide.md](content-guide.md)** (the goal, tags — at most 5, one per facet —, the description's parts, what stays out, worked examples). In short:

1. Read `<song> [Lyrics].txt`, `<song> [Style].txt`, `<song> [Notes].md` and look at the videos (frames, if you cannot hear audio).
2. Propose the title (as in the lyrics / Suno), the description and the tags to Eugene, with a reason per tag; write the file only after Eugene agrees.
3. The description stays platform-neutral: no links, no hashtags, no "link in bio".
4. Write the file valid against the schema, as plain JSON (not a Google Doc), overwriting the existing file in place when you can (it keeps its Drive file id) — see [song-folder.md](song-folder.md).
