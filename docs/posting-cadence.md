# Posting cadence: how often to publish, per platform

Research, Nov 2026. Nothing built yet: this is the ground for a **platform reminder** (Eugene, 2026-11-02) — across all songs, per platform: "nothing on YouTube for 4 days, publish something" and "4 posts on TikTok today, spread them out". Songs are not the point here; each platform's own rhythm is.

## What the evidence is worth

**No platform publishes a number.** YouTube, Instagram, TikTok, Meta and SoundCloud all say the same thing in their own words: consistency you can keep beats volume, and a weak video posted to keep a schedule does not help. Every concrete number below comes from third-party studies (Buffer, Socialinsider, vidIQ) or practitioner blogs, often repeating each other; many cite figures that cannot be traced. So the cadences here are **working rules of thumb, ours to adjust**, not platform rules — and our own statistics should overrule them once there is enough of it.

What the platforms do say, as far as it can be traced:

- **YouTube** (Todd Beaupré, YouTube's growth / discovery lead, VidCon 2026, reported second-hand): across millions of channels, **no link between the length of a break between uploads and a drop in views**; the recommender judges each video on its own audience response, not the channel's upload frequency. Subscribers skip most uploads in their feed anyway. → A missed week is not punished; a missed week is a missed chance.
- **Instagram** (Adam Mosseri, several Q&As 2021–2026, no fixed number): the more you post, the more people you reach, but choose a pace you can keep; some successful creators post a Reel a month, others five a day. The often-quoted "2 feed posts a week" is from June 2021 and not about Reels.
- **TikTok:** the often-quoted "1–4 posts a day" traces back to a 2021 TikTok For Business guide for advertisers testing creatives, not to creator guidance. The Creator Academy talks about a daily target you can consistently hit and about consistency over perfection — no number.
- **SoundCloud** (Help Center, the one hard fact): its algorithm recommends **new uploads for 14 days** (tracks uploaded or made public in the last 14 days). → A new track at least every two weeks keeps one of ours in that window.
- **Meta / Facebook:** nothing on Reels frequency in Meta's own docs.

## The data that exists

- **TikTok** (Buffer, 11.4 M posts, 150 K accounts, regression within accounts, Oct 2025): from 1 to 2–5 posts a week, views per post rise the most (+17 %); 11+ a week, +34 % per post, with diminishing returns. The **median post stays around 500 views whatever the frequency**: posting more raises the chance of a hit, not the typical post. Skewed to small / medium businesses.
- **Instagram** (Buffer, 2.1 M posts, 102 K accounts): follower growth rises with frequency; 3–5 posts a week is their sweet spot.
- **YouTube** (vidIQ, ~5 M channels): channels posting 12+ times a month grow faster — correlation; channels that can post a lot are also channels that are already working.
- **Engagement per post** (Socialinsider, TikTok): highest at 3–5 posts a week, lower above and below.

## Too much at once

No platform says that several posts on one day are penalised, and none was found suppressing it (Instagram fixed Stories clipping each other; Trial Reels have a daily cap; duplicate uploads are suppressed — different things). The argument is softer and still sound: **posts on the same day compete for the same followers' attention and the same test audience**, and a burst followed by silence gives each post less than the same posts spread out. Blogs agree on "spread, don't batch"; it is reasoning, not a measured penalty.

## Proposed cadence (ours to adjust)

For an account our size (new, small, music, one person). "Gap" = days since the last post on that platform, across all songs.

| Platform | What | Aim | Remind after a gap of | Warn above, same day |
| --- | --- | --- | --- | --- |
| TikTok | any video | 3–5 a week | 3 days | 2 |
| Instagram | Reels | 3–5 a week | 3 days | 2 |
| Facebook | Page Reels | 2–3 a week | 4 days | 2 |
| YouTube | Shorts | 3–5 a week | 3 days | 2 |
| YouTube | long videos (a full clip) | when there is one; every 2–4 weeks is plenty | — (no reminder) | 1 |
| SoundCloud | tracks | the back catalogue at once, then each new release | 14 days; better: a released song not there yet | — |
| HyperFollow | release pages | Eugene decides: follows the releases | — | — |

Notes on the table:
- **Shorts and long videos are separate rhythms** on YouTube: a Short is the routine, a long video an event. A long video does not reset the Shorts gap, nor the other way round (a reminder about one says nothing of the other).
- The reminder is a nudge, not a rule: YouTube says a break does not hurt, so the cost of a gap is lost chances, not a penalty. Better a good post a day late than a weak one on time.
- "Same day" = the platform's own day is unknowable; our local day (Eugene's time zone) is good enough. Two a day is allowed, the warning starts at the third (one for a long video or a SoundCloud track).
- A reminder should also come **the other way**: the platforms' own stats (views per post) will tell whether more posts mean more views for us, not for Buffer's median account. Re-read this table once a month of statistics exists per platform.
- **SoundCloud: a catalogue first** (Eugene, 2026-11-02). A profile with one track gives a visitor who liked it nothing to follow; a base of tracks is worth more than spreading the 14-day windows. So the released songs go up together (playlists, the strongest in Spotlight), and from then on each new release keeps the window filled (releases come more often than every two weeks). No same-day warning there. If a reserve is ever wanted: upload as private and make public later — the window counts from going public.
- Cross-posting the same clip to TikTok, Reels, Facebook and Shorts on one day is fine: each is a different platform's audience. The warning is per platform.

## For the reminder (when it is built)

What it needs, all already in the database: `posts.published_at` and `platform` (published posts; YouTube's Short / long from `clip_kind` or the video's shape), plus scheduled YouTube uploads (`publishAt` in the future counts on its day). Open: where it shows (the admin's songs list header? a push — the Worker cannot push to the phone without a channel: email, Telegram bot, Web Push to an installed admin PWA), how it is silenced (a platform on pause), and whether drafts ready to send should be offered ("Starlight's TikTok is ready"). To decide in a brief.

## Sources

- YouTube: [Prodvigate on Beaupré at VidCon 2026](https://prodvigate.com/blog/youtube-views-and-subscribers-what-really-drives-growth), [PPC Land: subscribers skip 90 % of uploads](https://ppc.land/subscribers-skip-90-of-uploads-in-their-feed-youtube-director-says/), [Search Engine Journal: algorithm myths from YouTube's growth team](https://www.searchenginejournal.com/youtube-algorithm-myths-debunked-insights-from-the-growth-team/510091/), [Gaming Careers](https://gamingcareers.com/newsletters/how-youtubes-algorithm-really-works/)
- Instagram: [SocialPilot quoting Mosseri](https://www.socialpilot.co/instagram-marketing/how-often-to-post-on-instagram), [Pepper Agency: Mosseri's 2026 updates](https://www.pepperagency.com/blog/every-instagram-update-adam-mosseri-has-shared-in-2026---updated-october-2026), [Buffer: 2 M Instagram posts](https://buffer.com/resources/how-often-to-post-on-instagram/), [Hot Corner newsletter, Oct 2025](https://hellohotcorner.substack.com/p/082-instagrams-new-algorithm-what)
- TikTok: [noobclaw: where "1–4 a day" comes from](https://noobclaw.com/blog/how-often-to-post-on-tiktok-2026/), [Search Engine Journal on Buffer's 11.4 M posts](https://beta.searchenginejournal.com/study-shows-2-5-weekly-tiktoks-deliver-biggest-view-increase/558641/), [Buffer: frequency guide 2026](https://buffer.com/resources/social-media-frequency-guide/), [cliphabit on consistency](https://cliphabit.com/blog/tiktok-posting-consistency/)
- Facebook: [Imageworks](https://www.imageworkscreative.com/blog/how-often-post-social-media-2026), [PostEverywhere](https://posteverywhere.ai/blog/how-often-to-post-on-social-media)
- SoundCloud: [Help Center: new uploads recommended for 14 days](https://help.soundcloud.com/hc/en-us/articles/16680415453979-Amplify-tracks-to-reach-100-listeners), [SoundCloud's promotion guide](https://soundcloud.com/topic/category/how-to-promote-music-on-soundcloud)
