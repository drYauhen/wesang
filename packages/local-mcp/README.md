# @wesang/local-mcp

A local MCP server that runs on Eugene's Mac. It gives agents the media library jobs that need the Mac itself: macOS apps such as Upscayl and `sips`, and the library through Google Drive for desktop. A cloud Claude session cannot run these apps. Its shell is a separate Linux machine that only sees the connected folders. The Claude desktop app starts this server and passes its tools on to the session.

- **Narrow on purpose:** each tool does one known job inside `WeSang_Media`. There is no free shell. A new job means a new tool here.
- **No dependencies:** `server.ts` speaks MCP over stdio by itself, and Node 24 runs `.ts` as is. Nothing to install or build.
- **The app's tools through here:** it also lists and passes on every tool of the cloud server `we-sang` (`https://admin.wesang.workers.dev/mcp`, override: `$WESANG_MCP_URL`) with the Access service token, so a desktop session keeps `load_package`, `song_status` and the rest when the Claude apps' own login to the `we-sang` connector has expired. Its answers are passed on as they are. The list is read at start (a new chat or reopening the app picks up new tools); a call to a tool not in that list is still passed on.
- **Root:** `$WESANG_MEDIA`, otherwise the one `~/Library/CloudStorage/GoogleDrive-*/My Drive/WeSang_Media` (the same rule as `scripts/sync-media-kit.mjs`).

## Tools

| Tool | What it does |
| --- | --- |
| `media_doctor` | Checks the media library folder, Upscayl, `sips`, the service token and the cloud server. Run it first when something fails |
| `upscale_cover` | `song` (+ optional `source`): makes `<song>/Image/<song> [Cover].jpg`, a 2048 × 2048 JPEG (q92), from a square image in the song's `Image/`. It upscales with Upscayl's standard 4x model when the source is smaller than 2048. It refuses when the song already has a `[Cover]`, and it leaves the source untouched. This is the same job as `_WeSang/tools/upscale-cover.sh` on Drive (keep the two in step), plus checks: square, one candidate, no cover yet |

## Setup (once)

1. Install Upscayl: `brew install --cask upscayl`.
2. Find node 24: `cd ~/Projects/wesang && nvm use && which node`. The desktop app does not load your shell's PATH, so the config needs full paths (`<you>`: your macOS user name; `~` is not expanded there).
3. Add the server to the Claude desktop app config (`~/Library/Application Support/Claude/claude_desktop_config.json`), under `mcpServers`, next to the Figma ones:

   ```json
   "wesang-local": {
     "command": "/Users/<you>/.nvm/versions/node/v24.x.x/bin/node",
     "args": ["/Users/<you>/Projects/wesang/packages/local-mcp/server.ts"]
   }
   ```

   Add `"env": { "WESANG_MEDIA": "…/WeSang_Media" }` only if the folder is not found by itself.
4. For the app's tools: the Access service token (the same one as Claude Code's, [mcp.md](../../media-kit/app/mcp.md)) in the login Keychain, since the desktop app starts the server without the shell's env. From a shell that has the two variables:

   ```sh
   security add-generic-password -U -s wesang-access-client-id -a "$USER" -w "$WESANG_ACCESS_CLIENT_ID"
   security add-generic-password -U -s wesang-access-client-secret -a "$USER" -w "$WESANG_ACCESS_CLIENT_SECRET"
   ```

   The env (`WESANG_ACCESS_CLIENT_ID` / `_SECRET`) wins over the Keychain when set. Never write the values into the config. The first read may ask to allow `security`: Always Allow.
5. Quit and reopen the Claude desktop app. An agent calls `media_doctor` to check.

To try it by hand: `printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"media_doctor","arguments":{}}}' | node packages/local-mcp/server.ts`.
