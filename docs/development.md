# Development notes

Technical reminders for working on the code.

- **Keep duplicates in sync:** `/media` handler (`worker/media.ts` ↔ `admin/worker/media.ts`), settings reads (`worker/settings.ts` ↔ `admin/worker/settings.ts`), build info in both `vite.config.ts`, devDependency versions in root and `admin/package.json`.
- **Periodic upkeep:** bump `compatibility_date` (both Workers, now 2026-10-06) after reading the changelog; update dependencies (`npx npm-check-updates --workspaces --root`); move to the next Node LTS when it lands (Node 26 LTS is due late Oct 2026).
- **Backups:** D1 Time Travel allows point-in-time restore (`wrangler d1 time-travel`); check retention on the current plan before relying on it. R2 has no versioning here.
- **YouTube API locally (for debugging the import / fetches):** Eugene can add `YOUTUBE_API_KEY=…` to `admin/.dev.vars` (git-ignored). Claude must never read that file or print the key — only run the dev server that uses it. Without it, YouTube calls locally return the "no key" state.
- **Local dev quirks:** start the public dev server before the admin one (shared local state, SQLite lock on simultaneous start). A root `vite build` leaves `.wrangler/deploy/config.json`; a manual `wrangler deploy` in `packages/ui` then refuses to run — delete that generated file (CI is unaffected).
