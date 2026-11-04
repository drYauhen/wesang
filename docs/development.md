# Development notes

Technical reminders for working on the code.

## Upkeep

- **Keep duplicates in sync:** `/media` handler (`worker/media.ts` ↔ `admin/worker/media.ts`), settings reads (`worker/settings.ts` ↔ `admin/worker/settings.ts`), build info in both `vite.config.ts`, devDependency versions in root and `admin/package.json`, the link platforms' ids (`LINK_PLATFORMS` ↔ the `links[].platform` enum of `song-package.schema.json` ↔ the contract's Links).
- **Periodically:** bump `compatibility_date` (both Workers, now 2026-10-06) after reading the changelog; update dependencies (`npx npm-check-updates --workspaces --root`); move to the next Node LTS (`.nvmrc`; Node 26 LTS is due late Oct 2026).
- **Backups:** before a remote migration, `npx wrangler d1 export wesang --remote --output ~/Backups/wesang/wesang-<date>-before-<migration>.sql`, and check the file exists and has its INSERTs (the first try sometimes fails with an authentication error: retry). D1 Time Travel also allows point-in-time restore (`wrangler d1 time-travel`). R2 has no versioning here.

## Workers

- **Subrequests (Workers Free plan):** at most 50 per invocation, and D1, R2 and Drive calls all count (paid: 10,000). A request or cron step that touches many songs, files or pages either caps its work (`readSubmissionDays`: 10 a pass) or hands the rest to the queue `admin-jobs` (`admin/worker/jobs.ts`, an invocation of its own: `songs.json` after the MCP tools and the daily pass, codes found by themselves). Running out fails with "Too many subrequests by single Worker invocation".

- **Google's transient answers** (429, 5xx — Drive's "Unknown Error." is a 500; seen when an agent ran three tools at once) are asked again up to twice with a short pause (`googleFetch` in `admin/worker/drive/google-drive.ts`). Each retry is a subrequest.

## Local dev

- Start the public dev server before the admin one (shared local state, SQLite lock on simultaneous start).
- A root `vite build` leaves `.wrangler/deploy/config.json`; a manual `wrangler deploy` in `packages/ui` then refuses to run — delete that file (CI is unaffected).
- **YouTube API locally:** Eugene can add `YOUTUBE_API_KEY=…` to `admin/.dev.vars` (git-ignored). Claude never reads that file or prints the key — it only runs the dev server. Without it, YouTube calls return the "no key" state.

## Media library (Drive `WeSang_Media/`): two zones

- **`_WeSang/app/` = the contract, owned by the repo.**
  - Source: `media-kit/app/` (`contract.md`, `workflow.md`, `Song.json`) + the package schema (`packages/shared/src/package/song-package.schema.json`).
  - Only the rules the code relies on: `_` / `.` ignored (`isIgnored`), the package's place and fields (`isPackageFileName`, `validateSongPackage`, what `assemblePost` / `hashtags` / `titleLine` do with it), video names (`labelFromVideo`), covers and video covers, and the one file the app writes, `_WeSang/songs.json` (written by the Worker, not the sync).
  - **Change a rule → change `contract.md` in the same commit**, then `npm run media-kit:sync` (`--dry-run`; `WESANG_MEDIA=<path>` if Drive for desktop is not found). It writes only inside `_WeSang/app/`, only changed files, in place (same Drive file ids), never deletes; a file changed on Drive since the last sync is a **conflict** — left, reported, exit 1 (`--force` overwrites; hashes in `_WeSang/app/.sync-manifest.json`).
- **Everything else = the library's own**, edited in place on Drive, not in the repo: the root `README.md`, `_WeSang/README.md` (the index of both zones), `_WeSang/docs/`, `templates/`, `tools/`, `images/`. These docs link to `app/contract.md` instead of repeating it. Claude Code reads them through the local Drive folder and writes there only when asked. No git history there (Drive keeps versions).
- **A Drive file's id comes from the Drive connector** (`search_files` by name, check the parent), never from the local folder's `com.google.drivefs.item-id` xattr: that is not the Drive id.
