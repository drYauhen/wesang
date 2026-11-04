# The public site: views

The site waits while the admin and the songs' workflow come first ([open-questions.md](open-questions.md)).

The same data is shown in different **views**; the visitor switches between them. **Data is view-agnostic**: a view is a component that receives the list of items.

## Disco ball

- Low-poly sphere (~20–80 big facets, so images stay readable); each facet a song's thumbnail, extra facets plain mirror. Environment map, bloom.
- Rotate with mouse / touch in any direction, zoom, inertia. Auto-rotation on by default (off with `prefers-reduced-motion`), stopped while a tile is hovered or a popover is open.
- Hover → a Tooltip after ~400 ms (`ItemSummary`, info only). Click / tap → a Popover (`ItemDetails`) with a SplitButton "Open on <default platform>" + a menu of the others; always a popover, even with one link. Drags never count as clicks; using a link closes it.
- A keyboard / screen reader fallback list.

## Wall

- Masonry (`src/views/wall/`): equal-width columns (min 220 px, 2–6, max width 1680 px); cards keep the cover's proportions (`thumbnailWidth/Height`, measured when unknown, square fallback). Title + platform logos over the cover; hover / focus / tap reveals a panel below the card (description + links) that overlaps the next card.
- **Hover preview**: the item's own preview video (`preview_video_key`, MP4 / WebM ≤ 20 MB, muted loop), else its frames cross-fading (`frame_keys`): prefetched near the viewport, the first change 150 ms after the pointer, then every *frame speed* (Settings, `FRAME_SPEEDS`).
- Default frames come from YouTube (We Sang tab → **Preview**): the video's thumbnail `i.ytimg.com/vi/<id>/{maxres,sd,hq}default.jpg`, then its three stills `…/{maxres,sd,hq}{1,2,3}.jpg`, copied to R2. YouTube's animated previews need signed URLs; downloading videos from YouTube is against its terms.

## List

Plain and accessible.

## Building a view (`src/views/`)

- `registry.ts` lists views (`id`, `label`, lazy component). A new view = `src/views/<id>/` with a default-exported component taking `ViewProps { items }`, registered there. Views are code-split (Three.js loads only for the disco view).
- The current view is `?view=<id>` (the default has no param). `ViewSwitcher` hides itself while only one view exists.
- View-independent item UI (`ItemSummary`…) lives in `src/components/`.
- Every view stays usable without a mouse.
