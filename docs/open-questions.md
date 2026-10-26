# Open questions

Decisions postponed on purpose. Revisit before the step they block.

- **Profiles on the site.** Profiles (channel links) appear only in the list view; the disco ball shows songs only. Where should profiles live — a row of logo buttons in the header, a separate view, tiles on the ball?
- **Songs without a cover on the ball.** Today they get an accent-coloured tile. Alternatives: hide them from the ball, or render the title on the tile.
- **More than 80 songs.** The ball has 80 tiles; extra songs are silently not shown. Options: bigger sphere (detail 2 = 180 tiles, smaller images), pick latest 80, or paging / shuffle.

- **Login methods.** Admin login is Cloudflare identity only. Add One-time PIN and/or Google in Zero Trust and switch the Access policy to "Emails = 4eugene@gmail.com".
- **Custom domain.** Not planned yet. Nothing blocks it as long as the "never hardcode the host" rule holds. When added: route it to Worker `hi` and put Access on it too.
- **Light theme.** Tokens are dark only. Decide whether to add a light mode (`prefers-color-scheme`, separate semantic token set) before the design system grows.
