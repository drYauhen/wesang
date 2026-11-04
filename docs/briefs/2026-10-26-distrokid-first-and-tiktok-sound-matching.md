# Brief: DistroKid first, and TikTok's sound matching

- **Status:** done (2026-11-04, audit) — the working idea is the rule now: DistroKid first, the clips after the song is live ([media-kit/app/workflow.md](../../media-kit/app/workflow.md) → The healthy order; Drive `_WeSang/docs/publishing/DistroKid.md` → Release rules); question 4 built, 6 closed (the Instagram brief). Still open, moved to [open-questions.md](../open-questions.md): 2 (artist accounts), 5 (matching and what we built). 3 is the content guide's (Drive). Kept for the research.
- **Date:** 2026-10-26
- **Origin:** discussion in the Claude app after publishing the *Starlight* fragment on TikTok

## What we noticed

Eugene posted the *Starlight* fragment (38 s) on TikTok, sending only the video and the text. TikTok showed the song with **its cover art** under the video — a cover Eugene never sent to TikTok. The same cover is on Suno and on the DistroKid release (Starlight is the only song distributed through DistroKid so far).

## Why (research, Oct 2026)

- DistroKid delivers releases to TikTok (ByteDance) too: the track goes into TikTok's music catalog with its metadata and **the release's cover**.
- On upload TikTok fingerprints the audio and matches it against that catalog (like YouTube's Content ID). A match links the video to the official track: the sound under the video becomes the song (or "Original sound — Contains: …") with cover and artist, instead of a plain "original sound". Visible in the mobile app; views / uses count from the moment of the match.
- So TikTok did not find Suno — the cover came from the DistroKid release.

Sources: [FUGA: Official Sounds and Manual Matching](https://support.fuga.com/hc/en-us/articles/48758184000020-Managing-TikTok-Pre-Release-Campaigns-Official-Sounds-and-Manual-Matching), [Tokchart: TikTok sounds and songs](https://tokchart.com/help/understand-tiktok-sounds-and-songs), [eMastered: claiming music used as Original Sound](https://help.emastered.com/hc/en-us/articles/40189684679181-How-to-Claim-Your-Music-if-It-s-Used-as-an-Original-Sound-on-TikTok), [DistroKid TikTok for Artists guide](https://jackrighteous.com/blogs/ai-music-distribution-guide/distrokid-tiktok-for-artists-ai-music-creators).

## What it means

- The sound under a TikTok video is a **free clickable link to the full song**: a viewer opens the song page, listens, uses the sound, sometimes saves it to a streaming service.
- Uses of the sound count for the official track; TikTok pays royalties for it through DistroKid.
- YouTube has the same kind of matching (Content ID / YouTube Music); worth checking how it shows our songs.

## Working idea (Eugene)

**Distribute through DistroKid first, publish the videos after.** Then every clip on TikTok (and probably elsewhere) is matched to the released song automatically. Eugene is setting up his DistroKid now; most songs are not distributed yet.

## Open questions (later)

1. **Release order** as a rule of the workflow: song live on DistroKid platforms → then the clips. How long after the release does matching work? (Matching may only show after the track is live.)
2. **Artist accounts:** TikTok Artist Account ("TikTok for Artists" via DistroKid), Spotify for Artists, YouTube Official Artist Channel — none active yet. Which first?
3. **Content guide** (Drive `_WeSang/docs/content-guide.md`) → "Links to the song": for a fragment of a released song, is `Full version on Suno.` still right? Options: point to the main streaming platforms instead of Suno, "tap the sound" on TikTok, or nothing. **2026-10-29:** the description has no such line any more; it would be a template's (with clickable links: the song's links; elsewhere the profile line).
4. **The admin:** (since built: the song's ISRC / UPC and Check the stores — [admin.md](../admin.md) → release; its HyperFollow page — [publishing.md](../publishing.md) → Link platforms.) A song could know its release (DistroKid / HyperFollow link, ISRC, release date) — already on the roadmap ("DistroKid stats", "audio releases"). Could the publish flow warn "this song is not released yet"? Could stats include the official sound's uses?
5. Does matching affect anything we built (e.g. TikTok post checks, the post's sound / link, statistics)?
6. **Instagram does not match by itself** (checked 2026-10-26): the *Starlight* Reel (audio mixed into the video, uploaded from the computer) stays "Original audio", although the song is in Instagram's music library (Reel → Add Music → "We Sang" finds it). TikTok matched the same kind of upload automatically. Ways to get the link on Instagram:
   - **By hand in the app:** add the track from Add Music, original video sound to 0, pick the right part of the song. Audio cannot be changed after publishing.
   - **Instagram Audio API** ([docs](https://developers.facebook.com/docs/instagram-platform/content-publishing/audio-api/)): `GET /ig_audio` (search, `audio_type=music`) → `audio_configuration { audio_id, audio_volume, video_volume }` on the Reel container. Catches: only **Instagram API with Facebook Login** (we use Instagram Login) + a Facebook Page linked to the account; **no start-time parameter** in the docs — unclear which part of the song plays, so a fragment clip may go out of sync (maybe fine for a clip that starts with the song's start, with `video_volume: 0`). Worth a test before any code.
   - **Decided:** attach via the Audio API — see [2026-10-26-instagram-attach-song-audio.md](2026-10-26-instagram-attach-song-audio.md) (idea: `audio_volume: 0`, `video_volume: 100` — track attached, video keeps its own sound).

## DistroKid setup checklist (status 2026-10-26)

Artist name everywhere: **We Sang** (exactly; display names on YouTube / TikTok / Instagram too — handles may differ). Only release so far: *Starlight* (single, released 2026-08-31, UPC 701486409287, ISRC QT6HY2614304, delivered to 23 stores).

- [x] Release delivered; artist pages checked by Eugene — name matches, only our song (no other "We Sang" found)
- [x] Spotify for Artists — connected (DistroKid → Special Access)
- [ ] YouTube Official Artist Channel — requested for our main channel (the one the admin publishes to); DistroKid review up to 6 weeks. Irreversible once approved. The "We Sang - Topic" channel then merges into it
- [ ] TikTok Artist Account — request via Special Access (2–7 days); then check the admin's TikTok connection still works
- [x] Instagram / Facebook — automatic: Starlight is in Meta's music library under "We Sang" (Reel → Add Music finds it; checked 2026-10-26)
- [ ] Apple Music for Artists, Amazon Music for Artists — optional, on their sites
- [ ] Spotify profile: photo + bio. Check Spotify's "AI Persona" rule first (reportedly from Sept 2026: profiles whose public identity is a photorealistic AI person are left out of recommendations by default) — prefer a non-photorealistic image (logo / drawn)

Rules for the next releases: moved (2026-10-29) to the media library's own doc, Drive `_WeSang/docs/publishing/DistroKid.md` (with Eugene's release defaults and the checks before an upload). This brief keeps only the questions for the app.
