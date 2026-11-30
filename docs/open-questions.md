# Open questions

Decisions postponed on purpose. Revisit before the step they block.

**The public site waits (Eugene, 2026-11-04):** the work now is the admin, its MCP tools and the songs' workflow; the site's questions below come back much later.

- **The project's accounts on the site.** Leaning (2026-10-30): settings per platform, a row of icons in the header / footer, the item kind `profile` removed — [ideas.md](ideas.md) → Profiles → Settings. Decide when the site's turn comes.
- **Songs without a cover on the ball.** Today they get an accent-coloured tile. Alternatives: hide them from the ball, or render the title on the tile.
- **More than 80 songs.** The ball has 80 tiles; extra songs are silently not shown. Options: bigger sphere (detail 2 = 180 tiles, smaller images), pick latest 80, or paging / shuffle.

- **Login methods.** Admin login is Cloudflare identity only. Add One-time PIN and/or Google in Zero Trust and switch the Access policy to "Emails = 4eugene@gmail.com".
- **Launch: remove `noindex`.** `index.html` has `<meta name="robots" content="noindex">` (added 2026-11-30, pre-launch) so the unfinished app stays out of search. Static pages (`/privacy`, `/terms`, `/wepin`) stay indexable and `robots.txt` allows all — never block them, Pinterest/Google/TikTok reviewers fetch them. Remove the meta tag when the site launches.
- **Custom domain.** `wesang.app` is routed to Worker `hi` (2026-11-30). Open: an admin custom domain (e.g. `admin.wesang.app`) with Access on it; until then the admin stays on `admin.wesang.workers.dev`.
- **Light theme.** Tokens are dark only. Decide whether to add a light mode (`prefers-color-scheme`, separate semantic token set) before the design system grows.
- **Artist accounts** (from the [DistroKid brief](briefs/2026-10-26-distrokid-first-and-tiktok-sound-matching.md)): TikTok for Artists (via DistroKid), Spotify for Artists, YouTube Official Artist Channel — none active yet. Which first?
- **Sound matching and what we built:** TikTok matches a clip to the released song by itself. Does it change anything in the TikTok post checks, the post's sound / link, statistics? Look when the first clips of released songs are out.
- **Which picture the site shows for a song** (wall, list, details, the ball): the song cover, a video cover, or something made for it ([brief](briefs/2026-10-27-song-cover-vs-video-images.md)).
