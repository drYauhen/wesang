# Brief: attach the released song to Instagram Reels (Audio API)

- **Status:** closed — not possible through the API (tested 2026-10-27, see Test result). Kept for the record; reopen if Meta starts offering distributed releases to apps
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

## Test result (2026-10-27)

**How the token was obtained.** The Graph API Explorer does not issue a user token for an app with a Facebook Login for Business configuration: its "Get User Access Token" does nothing. What worked was a manual login link:

```
https://www.facebook.com/v26.0/dialog/oauth?client_id=<app id>&config_id=<configuration id>&redirect_uri=https://hi.wesang.workers.dev/&response_type=token
```

- The app is "We Sang Publisher", the same Meta app, in Development mode.
- The use case is Instagram API → "API setup with Facebook login".
- The configuration is "Explorer test": a user access token with `instagram_basic`, `instagram_content_publish`, `pages_read_engagement`, `pages_show_list`.

**What the calls showed:**
- **Development mode is enough.** All four permissions came back granted, with no App Review.
- **`me/accounts` is empty**, although the Page is reachable by its username: `GET /hi.wesang` gave Page `1333832839822409`, Instagram `17841414330817232` (`hi_we_sang`). The Page was probably not ticked in the login dialog. For the real connection, check the page choice step, or reach the Page by id.
- **`ig_audio` works**, but **Starlight is not in it.** Searches for "We Sang Starlight", "Starlight We Sang", "WeSang" returned nothing; "We Sang" and "Starlight" returned only other artists. The results look like Meta's licensed / Sound Collection catalogue ("authorized for third party use"). DistroKid releases are apparently not offered to apps, though the Instagram app's Add Music finds the song.
- **The song's own audio id does not work either.** The Instagram app's link to the song's audio page gives id `1063895936500778`. `GET /1063895936500778?user_id=…` answers "does not exist, cannot be loaded due to missing permissions" (code 100, subcode 33). The same call with a licensed track found by search (`1303722027568005`, "Starlight" by Sam Marshall) returns its details. So the endpoint works, and our track is simply not available to apps.

**Conclusion:** the Audio API cannot attach our released songs: they are neither in the search nor readable by id. Attaching the song stays manual in the Instagram app (Add Music, original sound volume as needed), which means such a Reel is published from the app, not from the admin (audio cannot be added after publishing). Facebook Login itself works in Development mode, which unblocks the Facebook Page platform (a brief of its own).

## Second opinion: the business catalogue (2026-10-27)

A Claude app discussion suggested a reason for the gap. Business accounts only get Meta Sound Collection, so the API might search that catalogue. It listed checks; ours answered them:
- **Facebook Login, `graph.facebook.com`, v22+:** yes (v26.0), and the answers were normal, not errors 514 / 400.
- **Trending without a query:** returns labels' tracks (ATEEZ "Drip" with `ateez_official_`, Harkirat Sangha, Cornershop), not only library music.
- **Account type:** the app now shows only Professional / Personal; the web settings say "Creator tools and controls" and category Musician/band. The same account's Add Music finds Starlight, so its catalogue is the full one.

So the business-catalogue explanation does not fit. The likelier one: the DistroKid release is not authorized for third-party use, which explains why even its own audio id is "missing permissions". Side note: trial reels open from 200 followers (the admin's field says so).

## Steps

1. **Test first (no product code):** ~~link a Facebook Page~~ (done, see above) to the We Sang Instagram account; add Facebook Login to the Meta app (or a test app); get a token; call `/ig_audio` for "We Sang Starlight" — is the track found? Publish one test Reel with `audio_volume: 0` / `video_volume: 100` — does the label + link show, does the video keep its sound? Write down the result here.
2. If it works — decide: switch the Instagram connection to Facebook Login, or keep both (publishing / stats via one, audio via the other). Check that insights, checks and "New song from Instagram" keep working.
3. **Data:** the song stores its Instagram audio id once confirmed (e.g. a per-platform release id on the song — fits the roadmap's "audio releases" / DistroKid data; the same place could later hold ISRC, HyperFollow, Spotify ids).
4. **UI:** Instagram tab → "Attach the song" — search by artist + title, show the results (title, artist, cover, duration), pick one, remembered on the song; preselected next time. Volume choice: "keep the video's sound" (default) / "use the track's sound".
5. Docs: `docs/publishing.md` (Instagram section) + registry / requirements if limits apply.

## Not in scope

TikTok (matches by itself), YouTube (Content ID / Art Tracks; see the DistroKid brief).
