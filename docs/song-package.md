# Song package in the app

How the app uses a song's package `<song>.json`. **Where the package lives and its fields** (the contract with the media library): [media-kit/app/contract.md](../media-kit/app/contract.md). **How to write it** (the process, the content guide) is the library's own, on Drive: `_WeSang/docs/song-package.md`, `_WeSang/docs/content-guide.md` (see [development.md](development.md) → Media library). Schema: `packages/shared/src/package/song-package.schema.json`; check: `validateSongPackage` (`@wesang/shared`).

## The chain

```
<song>.json (optional) ──► the song = We Sang tab (master record) ──► platform drafts
```

- **The package is the source of truth for the song** (Eugene, 2026-10-29). A better text is written in the package, then loaded into the song and the drafts; changing the package is always safe: nothing reads it on its own, and posts already sent or published keep what went out. A hand edit in the app (the song, one platform's draft) is an exception, Eugene's own choice for that place; the next Load from the package replaces the song's fields with the package's (it shows the difference first).
- **The package holds what has to be written**: the song's title, the text about it, its tags, its languages. Nothing that a rule can compute, nothing per platform.
- **The song** can be typed by hand or filled from the package (We Sang tab → **Load from the package…**: fills the form, you check and Save).
- **The platforms are filled from the saved song only**, by rules in the app (`assemblePost`):
  - the description = the platform's template (Settings → Platforms → ⚙): `{title}` where the platform has no title field (TikTok, Instagram, Facebook), `{body}` = the song's description, `{links}` only where links are clickable (YouTube; not in Shorts), else `{more}`, the closing line for what the post's clip is (an invitation to the profile, whose links lead to every platform: by default `Full songs and more videos — links to all platforms in my profile.`, worded a little differently per kind — the whole song, a teaser of the song, a teaser of the full video; Settings → Calls to action; TikTok / Instagram / Facebook / YouTube Shorts), `{hashtags}` where tags live in the text. **The song's description never carries links or calls to action, and never says what the clip is** (no "a song about…") — those are the template's;
  - tags = YouTube's tags field, or `#Hashtags` on TikTok / Instagram / Facebook (words joined, each capitalised: `progressive rock` → `#ProgressiveRock`, the same tag as `#progressiverock`);
  - the song's languages → YouTube's language / audio language;
  - other options (AI label, visibility…) as they are in the tab, or the platform's defaults (⚙ → New tabs start with) for a new tab;
  - limits (title / caption length, hashtags: Instagram 5, YouTube 60…) from the [registry](registry.md).
- Anything platform-specific beyond that is a template (⚙) or a hand edit in the tab. If the song ever needs a per-platform field (e.g. its own YouTube title), the song grows first, then the package (and `contract.md`).

## In the admin

- **We Sang tab → ⋯ → Load from the package…** (`PackageLoad.tsx`; `GET /api/items/:id/package` reads the package from the song's bound Drive folder: the JSON without a role at its top level — the one named after the folder first — parsed and checked with `validateSongPackage`, errors listed by path). Shows what changes (title, description, tags, languages), **Fill the form** puts it into the form as unsaved edits (● on the tab); Save stores it. Fields the package leaves out keep the form's.
- **Refresh drafts…** on the song page (`RefreshDrafts.tsx`): one row per platform we publish to, with what would change in its draft — or "new tab" —, from the **saved** song; preselected: the drafts that change, new tabs opt-in; **sent / published posts are never touched**. Apply saves the chosen drafts; only those tabs reload (others keep unsaved edits; a draft with unsaved edits is marked ⚠). Unsaved edits in the We Sang tab are not included (a warning says so).
- **+ Platform** adds one tab already filled from the song (the same `assemblePost`).
- **New song → from a Drive folder** creates the song filled from its package at once, bound to the folder with its videos and cover (see [admin.md](admin.md) → New song); **Empty song** is filled by hand, or bound later (Videos) and ⋯ → Load from the package. Load from the package stays for updates after the package changed. (New song from a platform stays as it is for now.)
