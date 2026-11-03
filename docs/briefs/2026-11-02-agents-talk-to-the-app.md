# Agents talk to the app

Status: **draft** (2026-11-02, Claude Code with Eugene)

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

## Open questions

- Which agents first: Claude Code only (service token, simplest), or the Claude app too (OAuth)?
- Which first tool: the HyperFollow re-read (the case that started this)?
- Level 1 for HyperFollow (a weekly re-read of complete pages with missing stores): do it anyway, independent of MCP?
