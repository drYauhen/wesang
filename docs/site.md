# The public site: views

The same data can be shown in different "views". The user can switch between them.

First view: **disco ball**.
- Low-poly sphere (e.g. icosahedron, ~20–80 big facets), not hundreds of tiny tiles — images must be readable.
- Each facet shows a thumbnail from a song. If there are fewer songs than facets, extra facets are plain mirror.
- Rotate with mouse / touch in any direction, zoom in/out, inertia.
- Hover highlights a facet and shows a tooltip; click opens a popover with the links (rules below).
- Mirror look: environment map, light bloom.

Second view: **wall** — Kling-style masonry (`src/views/wall/`): equal-width columns (min 220px, 2–6 columns, max width 1680px), cards keep the cover's natural proportions (`thumbnailWidth/Height` from the API; measured in the browser when unknown, square fallback). Title + platform logos over the cover; hover / focus / tap reveals a panel *below* the card (description + link choice) that overlaps the next card instead of pushing it.

Hover preview (wall): the own preview video (`preview_video_key`, MP4/WebM ≤ 20 MB, muted loop) if uploaded, otherwise the item's frames cross-fading (`frame_keys`). Frames are prefetched when a card nears the viewport; the first change comes 150 ms after the pointer arrives, then every *frame speed* (admin → Settings, 5 presets in `FRAME_SPEEDS`). Default frames come from YouTube (admin: the We Sang tab → **Preview**): the video's thumbnail `i.ytimg.com/vi/<id>/{maxres,sd,hq}default.jpg` (its start picture), then its three unsigned stills `…/{maxres,sd,hq}{1,2,3}.jpg` (~25/50/75 %), copied to R2 (`<batch>-thumbnail.jpg`, `-1…3.jpg`; older songs have the three stills only until fetched again). YouTube's own animated hover previews need signed URLs — not usable. Downloading videos from YouTube is against its terms, so own videos are exported by hand. Mobile behaviour of previews: open (see [ideas.md](ideas.md)).

Third view: **list** (plain, accessible). More views later (ideas only, nothing decided).

Rule: **data is view-agnostic**. A view is just a component that receives the list of items.

How views are built (`src/views/`):
- `registry.ts` lists views (`id`, `label`, lazy component). Add a view = new folder `src/views/<id>/` with a default-exported component taking `ViewProps { items }`, then register it. Views are code-split (Three.js loads only for the disco view).
- The current view lives in `?view=<id>` (default view has no param). `ViewSwitcher` hides itself while only one view exists.
- Shared, view-independent item UI (e.g. `ItemSummary` for tooltips) lives in `src/components/`.
- Every view must stay usable without a mouse: the disco view has a keyboard / screen reader fallback list.

Interaction rules agreed for the disco ball: auto-rotation on by default (off with `prefers-reduced-motion`), stops while a tile is hovered or a popover is open; hover → Tooltip after ~400 ms (info only, `ItemSummary`); click / tap → Popover (`ItemDetails`) with a SplitButton "Open on <default platform>" + menu of the other platforms. Always a popover, even with one link. Drags never count as clicks. Using a link closes the popover.
