# Folder profiles: what a folder is, and what follows from it

Status: **agreed** (2026-11-27, Claude Code with Eugene). Built (2026-11-27): step 1.1–1.3 — [profiles.md](../profiles.md). Step 2 begun: the folder check and the release lookups follow `release` / `cover` (2026-11-27). Open: step 1.4 (Vivienne, with an agent), the rest of step 2. Started from Codex's `_WeSang/docs/video-first-media-proposal.md` (discussion draft on Drive).

## Eugene's position

- A folder in the library is a **media kit**, not always a song: Vivienne Part 1 is a video with a score, no song. The app keeps calling it a song; the folder's **profile** says what it really is.
- Its nature **changes over time** (a video with an unreleased song as its soundtrack; later the song released and leading). Changing the profile changes what follows; nothing is re-created.
- More cases will come, mixed ones too ("released, but not on SoundCloud"): **solve it once** — a **registry of profiles** as a JSON file, each profile saying clearly what it means in every respect. Adding a profile needs no new code, only a reviewed change of the registry.
- **The registry is part of the app**, critical to it: a wrong entry can break the app. Its source is the repo; Claude Code owns it. Agents propose changes (e.g. in `_WeSang/docs/agent-recommendations.md`); Eugene brings them to Claude Code, who checks them against the app (contradictions, values the app does not know), commits, and syncs the copy to Drive. An agent may also edit the Drive copy with Eugene: it counts only once Claude Code has reviewed it and taken it into the repo; the sync then replaces the Drive copy.
- **The agents first**: Eugene and an agent pick the folder's profile from the registry ("a video and a score: which one fits?"); the profile tells the agent what to write — a description of the video, not of the music; no music tags; which platforms matter. A new case: register a new profile.
- **The app later** reads the same registry: e.g. no SoundCloud among a video folder's platforms, no audio platforms searched or expected. No UI for editing profiles for now.

## The registry

- `packages/shared/src/profiles/profiles.json` with its schema `profile-registry.schema.json`, imported by the app at build time and checked by `npm run profiles:check` (part of `npm run lint`): every value one the app knows, the platform ids real, `song` present. Synced to Drive `_WeSang/app/` with the contract (`npm run media-kit:sync`; a copy changed on Drive is a conflict, never taken back).
- A profile: `id` (a stable slug), `name`, `when` (when to choose it, for the agent), and what follows:
  - `lead`: `song` / `video` — what the texts, tags and hooks describe;
  - `music`: `song` / `score` / `none`;
  - `release`: `expected` / `never`;
  - `cover`: `expected` / `thumb` / `none` — a square `[Cover]` belongs to a release; a video folder gets a `[Cover, Thumb]` for the app only (added 2026-11-27 from the library's `profile-changes.md`);
  - `platforms`: the ones that do not apply (`off`: e.g. `soundcloud`, `hyperfollow`);
  - `writing`: short rules for the agent (the description, tags — which categories, none of the music ones —, hooks).
- First profiles: `song` (the default: every folder today), `video-with-song` (a song not released, as a video's soundtrack), `video-with-score` (music made for the video only — Vivienne), `video` (no music).
- A folder's profile: `song.profile` in its package (optional; none = `song`; the key stays `song`, read it as "the kit"). No new package version.

## Step 1 — the agents (now)

1. The registry (`profiles.json`, its schema, types and the check) with the four profiles and their writing rules; synced to Drive.
2. Package v1: optional `song.profile`; the app stores it (`items.profile`) and gives it in `songs.json` and `song_status`; loading a package with a profile not in the registry is refused, listing the registry's profiles. MCP `list_profiles` gives the registry.
3. Contract, workflow, content guide: choosing a profile with Eugene, then writing by its rules.
4. Vivienne: its package with `video-with-score`, the tags by the video (new tag categories `video-genre`, `visual-style` through a `tags.json` import: `update_tag_library` does not add categories).

## Step 2 — the app (later, one area at a time)

What each field switches when the app follows it (today the app behaves the same for every song; only missing data keeps some of it quiet):

- `platforms` off: not offered as a tab or in + Platform, not in Refresh drafts or the publishing reminder; a link platform not searched by title, not checked, not expected in Attention.
- `release: never`: no codes, store check, Art Track search, release Attention, Release block (built: codes and Art Track search, `submittedOn` not asked by the folder check).
- `cover: thumb` / `none`: a thumbnail desirable / nothing asked (built: the folder check).
- `lead: video`: video clip kinds and closing lines, no `{song}` line, its long videos not in Music videos.

## Open

- Overrides on one folder (its profile but one platform off) — not now: a profile of its own does it.
- Series (Vivienne Part 1, 2…): not modelled until a second part exists; the title carries it.
