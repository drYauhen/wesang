# Watchlist: things to re-check from time to time

Platforms change their rules without notice. This is the list of questions that were "no" (or "unknown") last time, but may change. Each one says how often to look, when it was last checked, and how to check it.

**How it is used.** When there is free time, Eugene asks Claude Code: **"what is due on the watchlist?"**. Claude Code lists the entries whose next check has come, runs them (with Eugene where his login is needed), writes the result and the new date here, and moves what changed into the right doc or brief.

| Question | Every | Last checked | Next | Result last time |
| --- | --- | --- | --- | --- |
| [Instagram: can the API attach our released songs?](#instagram-audio-api) | 2 months | 2026-10-27 | 2026-12-27 | No: neither in the search nor readable by id |
| [Facebook: does a Reel get matched to the released song?](#facebook-reel-audio) | 2 months | 2026-10-27 | 2026-12-27 | No API to attach music; automatic matching unknown |
| [Posting cadence: has any platform said a number?](#posting-cadence) | 6 months | 2026-11-02 | 2027-05-02 | No platform gives one; third-party data says 3–5 a week; SoundCloud recommends new uploads for 14 days |

Recurring upkeep that has its own place:
- the platform limits audit: every 6 months, see [registry.md](registry.md);
- compatibility dates, dependencies, Node LTS: see [development.md](development.md).

## Instagram audio API

**Question.** Does the Instagram Audio API offer our DistroKid releases? If so, the admin could attach the song to a Reel: the label and the link under the video, with the video keeping its own sound.

**Last result (2026-10-27).**
- `ig_audio` finds licensed label tracks, but not Starlight.
- Asking for the song's own audio id (from the Instagram app) answers "missing permissions".
- The likely cause: the release is not authorized for third-party use.

Details are in [the brief](briefs/2026-10-26-instagram-attach-song-audio.md).

**How to check (about 10 minutes):**
1. Get a user token with `instagram_basic` + `instagram_content_publish`. Use the manual login link from the brief's "Test result", with a Facebook Login configuration that has those permissions, and the redirect URI added for the test. Give Claude Code the token in a local file, not in the chat. Revoke it afterwards: `DELETE /me/permissions`.
2. Search: `GET /ig_audio?audio_type=music&search_query=We Sang <song>&user_id=17841414330817232`.
3. Look up the song's own audio id: Instagram app → the song's audio page → Copy link → `GET /<id>?user_id=…`.
4. Also check whether the docs changed: start parameter, volume range, login types.

**If it changed:** reopen the brief, and plan an "Attach the song" option in the Instagram tab.

## Facebook Reel audio

**Question.** Does Facebook attach the released song to a Reel, either by itself (Meta mentioned "automatic music tagging" in 2023) or through the API?

**Last result (2026-10-27).**
- The Page Reels API has no audio parameter.
- The Music Recommendations API only lists tracks; it gives no id to attach.
- By hand, the Reels composer's Audio tool (Business Suite / the app) adds a library track, with separate volumes for the original sound and the music. Pages get a smaller catalogue; music cannot be changed after publishing.
- The API gives the upload's copyright check: `fields=copyright_check_information`.

**How to check:**
1. Open a published Reel of a released song on the We Sang Page. Does it show the song (title · We Sang) or "Original audio"?
2. Re-read the [Reels Publishing guide](https://developers.facebook.com/docs/video-api/guides/reels-publishing) for audio or music parameters.
3. Try whether a draft sent by the admin can get music in Business Suite: open the draft, then Edit, then Audio.

**If it changed:** note it in [publishing.md](publishing.md). If music can be added to a draft by hand, add that to the Facebook tab's checklist (`appSteps`).

## Posting cadence

**Question.** Has YouTube, Instagram, TikTok, Meta or SoundCloud published how often to post, or said that several posts a day are held back? Has new third-party data (Buffer, Socialinsider, vidIQ) changed the picture? And — once our statistics cover a few months — do our own views per post follow our cadence?

**Last result (2026-11-02).** No platform gives a number; consistency you can keep is all they say. YouTube: breaks do not lower views (Beaupré, VidCon 2026, second-hand). SoundCloud: new uploads recommended for 14 days. Third-party: 3–5 a week on TikTok / Instagram / Shorts. Details and sources in [posting-cadence.md](posting-cadence.md).

**How to check (about 20 minutes):** search each platform's creator help / academy and its leads' recent Q&As (Mosseri, YouTube's Creator Insider) for "how often" and "same day"; look for a newer Buffer frequency study; update the table in [posting-cadence.md](posting-cadence.md) if anything moved.
