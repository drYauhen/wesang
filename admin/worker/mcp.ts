import { Hono } from 'hono'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import { LINK_PLATFORMS, pageReading, songSlug, type Post } from '@wesang/shared'
import { requireAgent, type AgentVariables } from './access.ts'
import { songsRegistry, writeSongsRegistry } from './drive/songs-registry.ts'
import { applyPackageLinks } from './drive/songs.ts'
import { checkAndRecord, songLinkPosts } from './posts.ts'

/**
 * The agents' way into the admin (MCP, Streamable HTTP, stateless: a server per request, JSON answers): the same
 * actions as the admin's buttons, over the same code. Reading, refreshing and adding links from a package: nothing
 * published, replaced or removed. A tool that changes what the app knows writes `_WeSang/songs.json` after it, so the
 * library sees it at once and the agent can finish a step itself. See docs/briefs/2026-11-02-agents-talk-to-the-app.md.
 */
export const mcp = new Hono<{ Bindings: Env; Variables: AgentVariables }>()

mcp.use('*', requireAgent)

type Song = { id: string; title: string }

/** A song by its id, or its title as a page name would spell it (case, accents and punctuation aside). */
async function findSong(db: D1Database, song: string): Promise<Song | string> {
  const { results } = await db.prepare(`SELECT id, title FROM items WHERE kind = 'song' ORDER BY sort_order, created_at`).all<Song>()
  const slug = songSlug(song)
  const found = results.find((row) => row.id === song) ?? results.find((row) => slug !== '' && songSlug(row.title) === slug)
  return found ?? `No song "${song}". Songs: ${results.map((row) => row.title || '(untitled)').join('; ')}.`
}

const json = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] })
const fail = (message: string) => ({ content: [{ type: 'text' as const, text: message }], isError: true })

/**
 * `_WeSang/songs.json` again, after a tool changed something (written only when it says something new). Never from
 * local dev: its test data would overwrite the library's real file.
 */
async function registryAfter(env: Env, isLocal: boolean) {
  if (isLocal) return 'not written (local dev)'
  const result = await writeSongsRegistry(env).catch((error: unknown) => ({ written: false, reason: String(error) }))
  return result.written ? 'written' : (result.reason ?? 'not written')
}

/** Reads a song's link page and keeps what it found (as the page's tab does). */
async function checkPage(env: Env, post: Post) {
  const check = await checkAndRecord(env, post)
  const saved = (await songLinkPosts(env.DB, post.itemId)).find((entry) => entry.id === post.id)
  return { platform: post.platform, url: post.remoteUrl, state: check.state, message: check.message, differences: check.differences, page: pageReading(saved?.options ?? {}) }
}

function server(env: Env, caller: string, isLocal: boolean) {
  const server = new McpServer({ name: 'we-sang-admin', version: '1.0.0' })

  server.registerTool(
    'list_songs',
    { description: 'The songs in the We Sang app: title, whether shown on the site.', annotations: { readOnlyHint: true } },
    async () => {
      const registry = await songsRegistry(env.DB)
      return json(registry.songs.map((song) => ({ title: song.title, onSite: song.onSite })))
    },
  )

  server.registerTool(
    'song_status',
    {
      description:
        "What the app knows about one song, as in _WeSang/songs.json but as of now: its release (null = no ISRC/UPC in the app yet), its published posts and link pages (a HyperFollow page's video, bio, stores as last read), and attention: what should have happened by now and did not (a late store, a page missing or gone). Read what is still open from it (see _WeSang/app/workflow.md).",
      inputSchema: { song: z.string().describe("The song's title (case and punctuation do not matter)") },
      annotations: { readOnlyHint: true },
    },
    async ({ song }) => {
      const found = await findSong(env.DB, song)
      if (typeof found === 'string') return fail(found)
      const registry = await songsRegistry(env.DB)
      const record = registry.songs.find((entry) => songSlug(entry.title) === songSlug(found.title))
      return record ? json(record) : fail(`"${found.title}" has no record.`)
    },
  )

  server.registerTool(
    'check_link_page',
    {
      description:
        "Reads a song's link page again (HyperFollow: its video, bio and stores; SoundCloud: whether it is there) and stores what it found, as the page's tab in the admin does, then writes songs.json. Use after the page was changed (workflow.md: a HyperFollow page updated).",
      inputSchema: {
        song: z.string().describe("The song's title"),
        platform: z.enum(LINK_PLATFORMS.map((spec) => spec.id) as [string, ...string[]]).default('hyperfollow'),
      },
    },
    async ({ song, platform }) => {
      const found = await findSong(env.DB, song)
      if (typeof found === 'string') return fail(found)
      const post = (await songLinkPosts(env.DB, found.id)).find((entry) => entry.platform === platform)
      if (!post) return fail(`"${found.title}" has no ${platform} link in the app. If the song's package lists it, use load_package_links.`)
      const page = await checkPage(env, post)
      console.log(JSON.stringify({ message: 'MCP: link page checked', caller, song: found.title, platform, state: page.state }))
      return json({ song: found.title, ...page, songsJson: await registryAfter(env, isLocal) })
    },
  )

  server.registerTool(
    'load_package_links',
    {
      description:
        "Takes the links listed in the song's package (<Song>.json → links: HyperFollow, SoundCloud) into the app, as Load from the package → Links does: a new one is added and its page read at once. A link that differs from the one the app has is not replaced: it is reported, and Eugene decides in the app. Then songs.json is written.",
      inputSchema: { song: z.string().describe("The song's title") },
    },
    async ({ song }) => {
      const found = await findSong(env.DB, song)
      if (typeof found === 'string') return fail(found)
      const result = await applyPackageLinks(env, found.id, [], caller)
      if (!result.ok) return fail(`"${found.title}": ${result.error}`)
      const added = []
      for (const post of result.posts) added.push(await checkPage(env, post))
      console.log(JSON.stringify({ message: 'MCP: package links loaded', caller, song: found.title, added: added.map((page) => page.platform), changed: result.changed }))
      return json({
        song: found.title,
        added,
        differsFromTheApp: result.changed.map((platform) => `${platform}: the package has another link than the app; Eugene replaces it in the app (Load from the package → Links) if it is right.`),
        nothingNew: added.length === 0 && result.changed.length === 0,
        songsJson: added.length > 0 ? await registryAfter(env, isLocal) : 'unchanged',
      })
    },
  )

  return server
}

mcp.all('/', async (c) => {
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  const { hostname } = new URL(c.req.url)
  await server(c.env, c.get('caller'), hostname === 'localhost' || hostname === '127.0.0.1').connect(transport)
  return transport.handleRequest(c.req.raw)
})
