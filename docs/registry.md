# Compatibility registry

What each platform we publish to accepts: `packages/shared/src/registry/platform-requirements.json` (+ `.schema.json` for the editor; `requirements.ts`: types, `requirementsFor`, `reviewStatus`, `videoProblems`, `formatBytes` / `formatSeconds`).

- Base units (bytes, seconds, px, fps, Mbps; aspect = width / height). Every limit names a source from the platform's `sources`; each platform has `verifiedAt` and `reviewEveryMonths` (6).
- Used by: the title / description limits of `DISTRIBUTION_PLATFORMS`, the ⚠ on every Drive video, the warning at publish.
- Read-only in the admin: Settings → Platforms → **Requirements** (↗ per value opens its source; "review due" when overdue).
- `npm run registry:check` (part of `npm run lint`): every implemented platform has an entry, sources exist, ranges are ordered.
- **A platform is not "available" without its entry.** Kept in code, not the database: every change is reviewed and versioned with its sources.
- **Audit**: Eugene asks Claude Code "audit the platforms": re-read every source, show what changed, update values and `verifiedAt` after his OK, commit. No API gives platform limits; where a platform reports one itself, prefer it (TikTok `creator_info`: `max_video_post_duration_sec`).
