# Brief: attach the released song to Instagram Reels (Audio API)

- **Status:** agreed — direction decided; step 1 is a test, the rest depends on it
- **Date:** 2026-10-26
- **Origin:** discussion in the Claude app; background in [2026-10-26-distrokid-first-and-tiktok-sound-matching.md](2026-10-26-distrokid-first-and-tiktok-sound-matching.md) (open question 6)

## Goal

A Reel we publish shows the released song (artist, title, cover, a link to the full track) under the video — like TikTok does by itself — while the video keeps **its own mixed-in sound**. Instagram does not match uploaded audio to its library (our *Starlight* Reel stays "Original audio", though the song is in Instagram's music library), so the admin attaches the track itself.

## How (Instagram Audio API)

Docs: [Instagram Audio API](https://developers.facebook.com/docs/instagram-platform/content-publishing/audio-api/), [IG User Media](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media).

- Search: `GET /ig_audio?audio_type=music&search_query=<artist title>&user_id=…` → audio ids; `GET /{ig-audio-id}` for details. Returns audio "authorized for third party use"; the selection may differ from the app.
- Attach: the Reel container (`POST /{ig-user-id}/media`) gets `audio_configuration: { audio_id, audio_volume, video_volume }` (volumes 0–100, default 100), then `media_publish` as now.
- **The idea: `audio_volume: 0`, `video_volume: 100`** — the track is attached (label + link), the video plays its own sound (the docs allow 1–100: see Review). No sync problem, works for a fragment from any part of the song. (Alternative if that is not allowed or looks wrong: `video_volume: 0`, `audio_volume: 100` for clips that start with the song's start — there is no start-time parameter.)
- No preview of the attached audio: it publishes as configured — test on a throwaway Reel / the test account.

## The catch: login type

The Audio API is available **only on the Instagram API with Facebook Login**, not with Instagram Login (what the admin uses now). Needs: Business or Creator account, **a Facebook Page linked to it**, a Facebook app with `instagram_basic` + `instagram_content_publish` (likely also `pages_show_list` / `pages_read_engagement`; check), a user token via Facebook Login. Our Meta app is in Development mode with Eugene as tester — check that this is enough without App Review.

## Done so far (Eugene, 2026-10-27)

- **Facebook Page "We Sang"** created from Eugene's personal Facebook profile (a band cannot have a personal profile — the Page is the project's account; Facebook Login runs through Eugene's profile, which is the Page's admin).
- Categories: **Music Video** (main), **Musician/Band** (for the link to the releases / Facebook's music library); Video Creator optional. Categories can be changed any time.
- Username: **`hi.wesang`** → facebook.com/hi.wesang (`wesang` was taken; matches the site `hi.wesang.workers.dev`). Facebook usernames allow only letters, digits and dots, at least 5 characters.
- Contact details left empty (they would be public). No ads / boost.
- Linked to the We Sang Instagram account (Page → Settings → Linked accounts → Instagram). Check: Instagram → Edit profile → **Page** shows "We Sang".
- Bonus: the Page is also the "Facebook Page" platform on the roadmap; DistroKid already delivers *Starlight* to Facebook's music library.

## Review (Claude Code, 2026-10-27, against the Audio API docs)

- **Volumes are 1–100, not 0–100.** The docs give `audio_volume` and `video_volume` a range of 1 to 100 (default 100); 0 is not documented and may be refused. The plan becomes `audio_volume: 1`, `video_volume: 100`: the track is barely audible under the video's own sound. Step 1 should also try `0` once and write down what Instagram answers.
- **Login:** the docs list Facebook Login and a "Unified Login" (no separate Meta page found for it) and exclude Instagram Login explicitly. The permissions are only `instagram_basic` + `instagram_content_publish` via Facebook Login and a user access token. `ads_management` is needed only for ad replacement, which we do not use. Nothing is said about App Review for the core feature: Development mode with Eugene as the app's admin should be enough (to confirm in step 1).
- **The test needs no code: use the Graph API Explorer.**
  1. Pick the Meta app, add the permissions `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`, then Generate token.
  2. Call `GET me/accounts?fields=name,instagram_business_account`. This gives the IG user id.
  3. Call `GET ig_audio?audio_type=music&search_query=We Sang Starlight&user_id=<ig id>`.

  The search alone is risk-free and answers the main question: is the track there for third-party use?
- **The test Reel is public at once** (Instagram has no drafts). To keep the test off the followers' feed, publish it as a **trial reel** (`trial_params`), which the admin already supports. Delete it afterwards in the app.
- **Switching the connection affects everything** we built on Instagram Login:
  - the token flow (`distribute/instagram.ts`);
  - insights (with Facebook Login they need `instagram_manage_insights`);
  - checks;
  - "New song from Instagram";
  - `connections.account_id`.

  "Keep both" means two Instagram connections. Decide in step 2 from the test's result, not before.

## Steps

1. **Test first (no product code):** ~~link a Facebook Page~~ (done, see above) to the We Sang Instagram account; add Facebook Login to the Meta app (or a test app); get a token; call `/ig_audio` for "We Sang Starlight" — is the track found? Publish one test Reel with `audio_volume: 0` / `video_volume: 100` — does the label + link show, does the video keep its sound? Write down the result here.
2. If it works — decide: switch the Instagram connection to Facebook Login, or keep both (publishing / stats via one, audio via the other). Check that insights, checks and "New song from Instagram" keep working.
3. **Data:** the song stores its Instagram audio id once confirmed (e.g. a per-platform release id on the song — fits the roadmap's "audio releases" / DistroKid data; the same place could later hold ISRC, HyperFollow, Spotify ids).
4. **UI:** Instagram tab → "Attach the song" — search by artist + title, show the results (title, artist, cover, duration), pick one, remembered on the song; preselected next time. Volume choice: "keep the video's sound" (default) / "use the track's sound".
5. Docs: `docs/publishing.md` (Instagram section) + registry / requirements if limits apply.

## Not in scope

TikTok (matches by itself), YouTube (Content ID / Art Tracks; see the DistroKid brief).
