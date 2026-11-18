# Statistics (admin)

## Collection

`admin/worker/stats/collect.ts`: cron twice a day (`10 0,12 * * *` UTC) or Settings → Statistics → **Collect now**.

- For every published post a **snapshot of the platform's cumulative totals** (`post_snapshots`: views, likes, comments, shares, saves, reach), **never overwritten**: a late recount lands in the next snapshot; per-day numbers are derived when shown.
- YouTube also gives **real per-day numbers** (`youtube_daily`, Analytics API, Pacific days): the whole history once, then the last 7 days every run (they settle within ~72 h).
- Each run is logged (`stats_runs`: per platform posts / collected / without an id / error), bounded to ~38 platform calls (subrequests), least recently collected first.
- **Visibility** (`posts.visibility`) from the same answers: YouTube's `status` (same `videos.list` call, with `snippet.publishedAt`; a video no longer given = gone; a visibility set on YouTube by hand goes into the post's settings and its publish time, `followYoutube`); TikTok's list holds public videos only (not given = restricted); Instagram's numbers back = public, refused = asked as the post's check asks (`instagramMedia`): gone when Instagram no longer has it, else the run's error. A visibility that changed has `songs.json` written again after the run.
- Then the **sent** posts (a TikTok draft, a Facebook draft or schedule) get the post's own check (`checkAndRecord`): one posted meanwhile becomes published.
- Last, with the budget left, the SoundCloud pages are checked (`linkPosts(db, false)`). HyperFollow has its own daily pass ([publishing.md](publishing.md) → Link platforms). Link platforms have no numbers.

## Sources

- TikTok `POST /v2/video/query/` (20 ids a call, totals only, scope `video.list`).
- YouTube `videos.list` `statistics` (totals, real time) + Analytics `reports` by day (scope `yt-analytics.readonly`; the YouTube Analytics API enabled in the Cloud project).
- Instagram `/{media}/insights` (`views,reach,likes,comments,shares,saved`; lifetime only, up to 48 h late; permission `instagram_business_manage_insights`).
- A connection made before a scope was added needs Disconnect → Connect. A TikTok post without a link has nothing to read.
- Delays: YouTube Analytics 48–72 h; Instagram up to 48 h; TikTok undocumented (counters update in batches). Hence twice a day, the last days provisional. TikTok / Instagram history starts with the first collection. All free.

## The song's Statistics

Song page → **Statistics** (once a post is published; `SongStatsDialog.tsx`, `GET /api/stats/items/:id`).

- Choices: the number (views / likes / comments / shares), the period (7 / 30 / 90 days / all), days or weeks, calendar or **from publish day** (day 1 = each post's own).
- A line per post (`TikTok`, or `TikTok · Teaser` when there are several), toggled in the legend, which shows its total and the sum in the chart. A table view under it.
- Series (`admin/src/songStats.ts`): YouTube = its Analytics days; TikTok / Instagram = the increase between consecutive days' last snapshots (a decrease = 0; the first snapshot counts only on the publish day). The last 3 days are dotted.
- Chart: `LineChart` of `@wesang/ui` (own SVG, crosshair, ← → when focused); colours `--ws-chart-series-1…8`, a platform's slot = its place in `DISTRIBUTION_PLATFORMS`.
