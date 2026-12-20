# Connecting agents to the We Sang app (MCP)

How an agent gets the app's tools: which servers exist, how each client connects, how to package them in a plugin, what to do when a connection fails. **What to do with the tools** is in [workflow.md](workflow.md); this file is only about getting connected.

**Secrets never go into a file, a chat or a log.** The service token's id and secret live in Eugene's environment (`WESANG_ACCESS_CLIENT_ID`, `WESANG_ACCESS_CLIENT_SECRET`); configs refer to them by name. Never ask Eugene to paste them, never print them. Setting them, and anything in Cloudflare, is Eugene's.

## The two servers

| Server | Where it runs | What for | Reached by |
| --- | --- | --- | --- |
| **`we-sang`** | The app's admin, on Cloudflare: `https://admin.wesang.workers.dev/mcp` (HTTP, stateless) | Pressing the admin's buttons: songs, posts, link pages, packages, codes, covers, tags | Any client on the internet, through Cloudflare Access (below) |
| **`wesang-local`** | Eugene's Mac, started by the Claude desktop app (stdio) | Library jobs that need macOS apps: `upscale_cover` (Upscayl + `sips`), `media_doctor`; **plus all of `we-sang`'s tools**, passed on with the service token (from the Keychain) | Only sessions of the Claude desktop app on that Mac |

`we-sang`'s tools: `list_songs`, `song_status`, `list_profiles`, `list_tags`, `update_tag_library`, `import_tag_library`, `check_link_page`, `add_post_link`, `load_package`, `load_package_links`, `sync_posts`, `find_codes`, `check_song_folder`, `create_song_from_folder`, `bind_video_covers`, `take_cover`. Each tool's description says what it does; [workflow.md](workflow.md) says when.

## Who gets in to `we-sang`

The whole admin sits behind **Cloudflare Access**. Two ways through, both checked by the app on `/mcp`:

- **Eugene's own login** (OAuth through Access): what the Claude apps use. The calls are Eugene's (logged with his email).
- **A service token** (`CF-Access-Client-Id` / `CF-Access-Client-Secret` headers): for clients configured with headers (Claude Code, others). It opens `/mcp` only, nothing else of the admin. The app logs its calls as `service-token:<id>`.

Without either, the answer is **401** (a Cloudflare Access page).

## Connecting a client

### Claude apps (desktop, web, mobile)

A **custom connector**, added once per Claude account (the apps share it):

1. Settings → Connectors → **Add custom connector**: name `we-sang`, URL `https://admin.wesang.workers.dev/mcp`. No client id or secret.
2. **Connect**: a browser opens (Claude's page, sometimes Cloudflare Access's login); Eugene signs in.
3. In a chat, turn the connector on (the tools menu). A new chat sees the current tool list; an old one keeps the list it started with.

### Claude Code

The repository has it already (`.mcp.json` at the root of `~/Projects/wesang`):

```json
{
  "mcpServers": {
    "we-sang": {
      "type": "http",
      "url": "https://admin.wesang.workers.dev/mcp",
      "headers": {
        "CF-Access-Client-Id": "${WESANG_ACCESS_CLIENT_ID}",
        "CF-Access-Client-Secret": "${WESANG_ACCESS_CLIENT_SECRET}"
      }
    }
  }
}
```

- Claude Code fills `${…}` from the environment of the shell it was started in, so the two variables must be exported there (Eugene's shell profile). Started some other way (an IDE, a launcher without the profile), it has no token: see Troubleshooting.
- For another folder: copy the same block into that folder's `.mcp.json`. Keep the `${…}` references; never write the values.
- `/mcp` in Claude Code shows the server and its tools.

### Other MCP clients (Codex, Antigravity, any HTTP client with headers)

The same URL and the same two headers, from the environment, as in the Claude Code block. Not tried yet with these clients: check that the client sends custom headers on every request (a client that only does OAuth gets 401 — use Eugene's login if it supports OAuth through Access, else it cannot connect).

### `wesang-local` (Claude desktop app on Eugene's Mac)

In `~/Library/Application Support/Claude/claude_desktop_config.json`, under `mcpServers`:

```json
"wesang-local": {
  "command": "/Users/<user>/.nvm/versions/node/v24.x.x/bin/node",
  "args": ["/Users/<user>/Projects/wesang/packages/local-mcp/server.ts"]
}
```

- Full paths only: the desktop app does not load the shell's PATH and does not expand `~`. Node 24 (`cd ~/Projects/wesang && nvm use && which node`).
- Add `"env": { "WESANG_MEDIA": "…/WeSang_Media" }` only when the library folder is not found by itself (it looks for the one `~/Library/CloudStorage/GoogleDrive-*/My Drive/WeSang_Media`).
- Upscayl installed (`brew install --cask upscayl`). Quit and reopen the desktop app; then `media_doctor` checks everything.
- Nothing to install or build: no dependencies, Node runs the `.ts` file as it is.
- It passes on `we-sang`'s tools (`mcp__wesang-local__load_package` and so on) with the service token from the Keychain items `wesang-access-client-id` / `wesang-access-client-secret` (setup: [its README](../../packages/local-mcp/README.md)). Not a login of its own, so it does not expire with the connector's: when `we-sang` is gone from a desktop session, use these.

### Cloud sessions

A session running in the cloud (Claude Code on the web, scheduled agents) cannot reach `wesang-local`: it lives on the Mac. It reaches `we-sang` only if the session carries the account's connectors or a configured `.mcp.json` with the token in its environment.

## Packaging in a plugin

A Claude plugin can carry the connection so a new setup gets it at once:

- **The server**: an `.mcp.json` at the plugin's root with the `we-sang` block above, unchanged — `${WESANG_ACCESS_CLIENT_ID}` / `${WESANG_ACCESS_CLIENT_SECRET}` read from the environment. The plugin never holds the values.
- **`wesang-local`** is not for a plugin: it is per Mac and needs the desktop app's config (above).
- **What the agent should know**: a skill whose instructions point to the library's docs rather than copying them — [contract.md](contract.md), [workflow.md](workflow.md), this file, the library's [README](../README.md). Copied rules go stale; links do not.
- Name the server `we-sang` everywhere: the docs, the tools' names (`mcp__we-sang__…`) and the agents' habits rely on it.

## Troubleshooting

| What is seen | Why | What to do |
| --- | --- | --- |
| **401**, or "Dynamic Client Registration rejected (HTTP 401) … Cloudflare Access" | No token reached Access: the variables are not in the client's environment, so it fell back to OAuth, which Access refuses for an unknown client | Claude Code: start it from a shell where both variables are set. Claude apps: Connect the connector again. Tell Eugene what failed; never ask for the values |
| 401 with the token set | The token is not allowed: not in the Access application's Service Auth policy, or its id not in the app's allowed list | Eugene's (below) |
| A tool named in the docs is missing | The session holds an old tool list | A new chat, or reconnect the connector (Claude Code: restart it) |
| The answer shows an old file right after a write in the library | Google Drive for desktop has not uploaded it yet | Wait ~30 s and call again ([workflow.md → Waiting for Google Drive](workflow.md#waiting-for-google-drive-eugene-2026-11-06)) |
| `we-sang` gone from a desktop session (its login expired) | The connector's OAuth login ran out | Use the same tools through `wesang-local`; reconnect the connector later |
| `wesang-local` has only its own two tools | No token in the Keychain, or the admin not reached at start | `media_doctor` says which; then a new chat |
| `wesang-local` tools missing | Not in the desktop app's config, a wrong node path, or the app not restarted | Check the config's full paths; reopen the app; `media_doctor` |

Whatever fails, do not work around it: say which server, which tool, and the error as given, so it can be fixed ([workflow.md → The app first](workflow.md#the-app-first-eugene-2026-11-04)).

## Eugene's side (once, or for a new agent)

- **A new service token** (for a new client that cannot sign in): Cloudflare Zero Trust → Access → Service Auth → create a token; add it to the **Service Auth policy of the admin's Access application**, then **save the application** (a policy is not in force until then); add its client id to the admin's secret `ADMIN_SERVICE_TOKENS` (comma-separated: `npx wrangler secret put ADMIN_SERVICE_TOKENS` in `admin/`). Set the id and secret in that client's environment.
- **Revoking**: remove the id from `ADMIN_SERVICE_TOKENS` and the token from the policy.
- A new tool on `we-sang` is built in the app's repository (`admin/worker/mcp.ts`) and listed here and in [workflow.md](workflow.md).
