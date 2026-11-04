# Agents talk to the app

Status: **agreed** (2026-11-02, Claude Code with Eugene)

## The problem

[workflow.md](../../media-kit/app/workflow.md) lists the steps that end with "Eugene presses a button": a changed HyperFollow page, a package to load, codes to find. Most of these buttons only make the app read something again and update the database. The agent that did the step knows that the button is needed, so it should be able to press it itself. It should do that without a browser, by the shortest path.

## Three levels, in this order

1. **No button at all: the app does it by itself.** Where the trigger can be seen, the app does not need anyone to tell it. Examples:
   - re-read complete HyperFollow pages that are missing stores, once a week;
   - notice that a package changed on Drive (its `modifiedTime`) and show "the package is newer" in the admin, or offer it in the reminder bar.

   This is the cheapest level and works for both people and agents.
2. **The agent presses it directly: an MCP server of the admin.** The admin Worker gets an `/mcp` endpoint (Cloudflare's `agents` package: `createMcpHandler` / `McpAgent`). Its tools are the same actions the buttons call, over the same code, for example:
   - `song_status(song)`: what is open (the same reading as workflow.md → songs.json);
   - `check_link_page(song, platform)`: re-read a HyperFollow / SoundCloud page;
   - `load_package_links(song)`;
   - `find_codes(song)` / `check_stores(song)`.

   The agent (Claude app, Claude Code) connects once and then calls a tool instead of asking Eugene.
3. **A person presses it**, when it is a decision and not a chore: publishing, removing, replacing a link that changed.

## What MCP changes for security

The admin sits behind Cloudflare Access with an email allowlist (`admin/worker/access.ts`). An agent has no email login, so it needs its own way in:

- **Claude Code:** an Access **service token** (`CF-Access-Client-Id` / `-Secret` headers), allowed only on `/mcp`. `access.ts` accepts its JWT (it carries `common_name`, not an email) for that path only.
- **Claude app** (custom connector): it needs OAuth. Access can act as the OAuth server for an MCP server; to check before building.

Rules for the tools:
- **Start with tools that only read or refresh**: re-read a page, read the package. They are idempotent; pressing them twice does no harm.
- **Nothing outward-facing over MCP at first**: no publishing to platforms, no removing.
- Every write is logged with who did it (`added_by` = the agent; `link_log` already does this for links).
- The tools reuse the routes' code, so the button and the tool cannot drift apart.

## Decided (2026-11-02)

- **For all of Eugene's agents in the end:** Claude (Code and the app), Codex (ChatGPT), Antigravity. **Start with one** (Claude Code) and check it works, then connect the others.
  - The way in for the first one is an Access service token sent as headers. Codex and Antigravity can be configured with headers too, so the same token should work for them (to check per client). The Claude app needs OAuth: later.
- **The first tool:** re-read a song's HyperFollow page.
- **Level 1 for HyperFollow, done at once:** the daily pass reads again, once a week, the complete pages still missing an expected store (`isDuePage` in `admin/worker/posts.ts`).

## Next steps

1. ✅ Eugene: in Cloudflare Zero Trust, create a service token for the agents and allow it (a Service Auth policy) on the admin's `/mcp` path only. The secret never goes through the chat.
2. ✅ `access.ts`: on `/mcp`, accept a service token's JWT (`common_name` = its client id, in the secret `ADMIN_SERVICE_TOKENS`).
3. ✅ `/mcp` on the admin Worker with `list_songs`, `song_status` and `check_link_page`; Claude Code connects through `.mcp.json` (the token from the environment). Works on production (2026-11-02: the token through Access, `list_songs` answered; Claude Code shows `we-sang`, 3 tools). Gotcha: a policy added to the Access application is not in force until the application is saved.
4. ✅ The HyperFollow step closed by the agent itself: `load_package_links` (the package's new links in, their pages read), and both tools have `songs.json` written after (since Nov 4 through the queue `admin-jobs`).
5. ✅ (2026-11-03) A new song from its folder: `check_song_folder`, `create_song_from_folder` — the agent that prepared the folder and the release creates the song itself.
6. ✅ (2026-11-04) Find codes: by itself after the daily pass and after `create_song_from_folder` (level 1), and the tool `find_codes` (level 2); it asks the stores as soon as it takes the codes. A separate `check_stores` is not needed so far: the daily pass asks every day until the release is everywhere.
7. ✅ (by 2026-11-04) The Claude desktop app: a custom connector to `https://admin.wesang.workers.dev/mcp`; connecting opens the browser (Claude's Connect, sometimes Cloudflare Access's login), Eugene signs in, and the app's calls carry Access's JWT with his email — `requireAgent` lets the admin in, no code was needed. Its calls are logged as Eugene's (`caller` = his email), not told apart from his own.
8. Then Codex and Antigravity with the service token.
