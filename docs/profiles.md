# Folder profiles

What a folder (a song's package) is — a song that leads, a video with an unreleased song, a video with a score, a video alone — and what follows from it. Decisions: [the brief](briefs/2026-11-27-media-kits.md).

## The registry

- `packages/shared/src/profiles/profiles.json` (schema `profile-registry.schema.json`, types `profiles.ts`): `default` and `profiles`, each with `id`, `name`, `when` (when to choose it), `lead` (`song` / `video`: what the texts, tags and hooks describe), `music` (`song` / `score` / `none`), `release` (`expected` / `never`), `cover` (`expected`: a `[Cover]`, the release's art / `thumb`: a `[Cover, Thumb]`, only the app's thumbnail, desirable / `none`: no square picture), `platformsOff` (platform ids that do not apply) and `writing` (rules for the agent: description, tags, hooks).
- **Part of the app, owned by the repo.** Changed only here, after `npm run profiles:check` (part of `npm run lint`): fields and values the app knows, unique slug ids, real platform ids, the default present and behaving as songs did before profiles (lead `song`, release `expected`, cover `expected`, nothing off), no contradictions (music `score` / `none` → release `never`; release `expected` → cover `expected`; release `never` → HyperFollow off; music `none` → SoundCloud off).
- **The master is here; the Drive copy goes both ways under review.** `npm run media-kit:sync` copies `profiles.json` and its schema to Drive `_WeSang/app/`. An agent working with Eugene may propose a change (`_WeSang/docs/agent-recommendations.md`) or edit the Drive copy; the sync then reports that copy as a conflict and leaves it. Claude Code reads the change, checks it against the app (`profiles:check`, what the code knows), takes what holds into this file, commits, and syncs with `--force`, so the Drive copy is the master again.
- Removing or renaming a profile id: only when no package or song uses it (`songs.json` → `profile`).

## A folder's profile

- The package's `song.profile` (optional; validated against the registry, an unknown id refused); left out, the song keeps its own. Stored as `items.profile` (NULL = the default).
- Load from the package, `load_package` and a new song from a folder take it; the song page shows it (read-only), Load from the package lists a change.
- `songs.json` gives each song's `profile`; MCP `list_profiles` gives the registry.

## What follows

- **Now: the agents.** The profile's `writing` rules say what the package's description, tags and hooks are about (contract → Profiles); a video folder step by step for an agent: [media-kit/app/video-folder.md](../media-kit/app/video-folder.md) (synced to Drive). Keep it true when step 2 changes the app.
- **The app, so far:** `songFolderReport` (`check_song_folder`, New song from a folder) asks a cover of `cover: expected`, a thumbnail as desirable of `thumb`, nothing of `none`, and no `submittedOn` of `release: never`; `findMissingCodes` / `findMissingTracks` skip `release: never` songs, and MCP `find_codes` refuses them.
- **Not yet:** the rest of the app treats every song the same; only missing data keeps some of it quiet. What each field will switch, area by area: [the brief](briefs/2026-11-27-media-kits.md) → Step 2.
