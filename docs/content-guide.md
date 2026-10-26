# Content guide: how we write a song's text and tags

How the agent (Claude app, Claude Code) and Eugene write the authored part of a song: the **description** and the **tags** in `<song>.json` (fields: [song-package.md](song-package.md)). These are principles, not a template — they must work for any song and any clip (racing, space, a diner…). Worked out on real songs, Oct 2026; examples at the end. Change this doc when a new song teaches us something.

## Goal

**Discovery by new people.** The project is unknown: nobody searches for our song titles or for "We Sang". Every word in a description and every tag should help a stranger find the clip — or say something a stranger would care about. Recommendation systems now matter more than hashtags on every platform; searchable words in the text matter more than tags.

## Tags

- **At most 5. Five is a limit, not a target** — four strong tags beat five with a weak one. The same list goes everywhere: YouTube's tags field, `#hashtags` on TikTok / Instagram (Instagram allows only 5 since Dec 2025).
- **Order = importance.** The first tag is the strongest.
- **One tag per facet, no near-duplicates.** Facets to pick from: genre · era or style · what the clip is about (its theme / world) · who is in it · what the song is about · a signature sound. `retro pop` + `psychedelic pop` is one facet twice — keep one.
- **Only what people really search for.** Prefer common phrases (`vintage racing`, `70s fashion`) over invented or very rare ones.
- **Do not tag:**
  - the song's title (unknown song, nobody searches it);
  - the brand `we sang` (unknown for now; revisit when there is an audience);
  - AI (`ai music`, `ai music video`): the platforms' AI-content switches are set on every publish; an AI tag only reaches the AI-music crowd and can put others off;
  - generic tags: `music`, `fyp`, `viral`, `reels`, `explore`, `new song`…;
  - anything that becomes nonsense as a hashtag (non-letters are removed: `7/8` → `#78`).
- **Write tags as plain words** (`progressive rock`); the admin makes the hashtags: words joined, each capitalised — `#ProgressiveRock` (hashtags match case-insensitively, so it is the same tag as `#progressiverock`, only readable, and screen readers say the words). Not `progressive_rock`: an underscore makes a different tag.

## Description

Not long, not short: two to four sentences. Plain text, no hashtags, no links (the platform templates add them).

What goes in, in this order:

1. **A setting or era people search for** — where / when the clip happens (`1970s Grand Prix`). Skip if the clip has none.
2. **One line that ties the clip to the song** — ideally with a double meaning that works for both (the clip is often an abstract take on the lyrics: a race for a song about reading a man's moves). This is the heart of the text; it should have wit or feeling.
3. **Optionally one line about what the song is about**, when the clip does not show it (the lyrics' theme in plain words).
4. **A short note on the sound**: a genre and one or two instruments (`Retro pop with piano and analog synths.`). Light touch — the tags already carry the genre.

What stays out:

- **What is obvious from the clip** (`a girl band plays on stage`) or already in the tags.
- **Details with no meaning and no search value** (car numbers, colours, props).
- **Filler and hype** (`an amazing new song`, `don't forget to subscribe`).
- **"Links in bio" / "all links in the profile"**: that line belongs to the platform's template (Settings → Platforms → ⚙), not to every song.

### Links to the song

- **Full clip** (the whole song is in the video): no link to the song — the viewer already hears it.
- **Fragment / teaser**: end with `Full version on my Suno.` — *my*: it is the creator's own Suno page, not "go and search Suno" (or wherever the full song is: `Full version on my Spotify.`). The URL itself lives in the song's links in the admin; the YouTube template adds it where links are clickable; on TikTok / Instagram the profile link does the job. Keep the URL in `<song> [Notes].md` too.

## Title

Write the title as it is (no added full stop): where a template puts it at the top of a caption (TikTok / Instagram), the admin ends it like a sentence (`Starlight` → `Starlight.`; `Why?`, `And then…` stay) so a folded caption does not run it into the text.

## Voice

**One creator, first person singular: "my", "I" — never "we" / "our".** We Sang is one person's project: the clips show three women (sometimes one), but that is the project's imagery, not a band or a company. People should see a person behind the account. So: `Full version on my Suno.`, not "our"; no "we are a band…", no corporate tone. (This is about how the account speaks of itself; a song's own poetic "we" — "we go, our voices stay as light" — is fine.)

## Language

Simple, natural English. Short sentences. No polished marketing tone.

## Process

1. The agent reads `[Lyrics]`, `[Style]`, `[Notes]`, looks at the video(s) (frames; it cannot hear audio — Eugene says whether the clip has vocals, is a fragment, etc.).
2. The agent proposes the description (one or two variants) and tags, with a short reason for each tag's facet.
3. Eugene corrects; the agent writes `<song>.json` only after he agrees.

## Examples

**Faster Than Light** — full clip, 3:47. Clip: a 1970s Grand Prix, a woman racer beats the men; the band plays on stage. Lyrics: a woman who reads her man's (cheating) moves before he makes them.

- Description: `1970s Grand Prix. He is still deciding how to begin, but she already knows the ending. A playful song about a woman who reads every move before it's made. Retro pop with piano and analog synths.`
- Tags: `retro pop` (genre) · `vintage racing` (clip's world) · `70s fashion` (style) · `girl band` (who)
- Rejected: `faster than light` (title), `psychedelic pop` (second genre), `grand prix` (same facet as vintage racing), `ai music`, `we sang`; in the text — "in a red car number 7" (no meaning, no search), "while a girl band plays on stage" (obvious, already a tag).

**Starlight** — 38 s fragment of a mostly instrumental song; full version on Suno. Clip: glowing silhouettes dancing under falling starlight. Lyrics: dead stars whose light still travels — so do our voices after we go.

- Description: `Some stars are long gone, but their light is still on its way to us. So it is with us: we go, our voices stay as light.` + `Full version on my Suno.`
- Tags: `progressive rock` (genre) · `hammond organ` (signature sound) · `space` (clip's world) · `instrumental` (what it is)
