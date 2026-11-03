import { Hono } from 'hono'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import { LINK_PLATFORMS, pageReading, songSlug } from '@wesang/shared'
import { requireAgent, type AgentVariables } from './access.ts'
import { songsRegistry } from './drive/songs-registry.ts'
import { checkAndRecord, songLinkPosts } from './posts.ts'

/**
 * The agents' way into the admin (MCP, Streamable HTTP, stateless: a server per request, JSON answers): the same
 * actions as the admin's buttons, over the same code. Only reading and refreshing for now: nothing published, nothing
 * removed. See docs/briefs/2026-11-02-agents-talk-to-the-app.md.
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

function server(env: Env, caller: string) {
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
        "What the app knows about one song, as in _WeSang/songs.json but as of now: its release (null = no ISRC/UPC in the app yet), its published posts and link pages (a HyperFollow page's video, bio, stores as last read). Read what is still open from it (see _WeSang/app/workflow.md).",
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
        "Reads a song's link page again (HyperFollow: its video, bio and stores; SoundCloud: whether it is there) and stores what it found, as the page's tab in the admin does. Use after the page was changed (workflow.md: a HyperFollow page updated).",
      inputSchema: {
        song: z.string().describe("The song's title"),
        platform: z.enum(LINK_PLATFORMS.map((spec) => spec.id) as [string, ...string[]]).default('hyperfollow'),
      },
    },
    async ({ song, platform }) => {
      const found = await findSong(env.DB, song)
      if (typeof found === 'string') return fail(found)
      const post = (await songLinkPosts(env.DB, found.id)).find((entry) => entry.platform === platform)
      if (!post) return fail(`"${found.title}" has no ${platform} link in the app (it is added by the daily search, or from the song's package).`)
      const check = await checkAndRecord(env, post)
      console.log(JSON.stringify({ message: 'MCP: link page checked', caller, song: found.title, platform, state: check.state }))
      const reading = pageReading((await songLinkPosts(env.DB, found.id)).find((entry) => entry.id === post.id)?.options ?? {})
      return json({ song: found.title, platform, url: post.remoteUrl, state: check.state, message: check.message, differences: check.differences, page: reading })
    },
  )

  return server
}

mcp.all('/', async (c) => {
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  await server(c.env, c.get('caller')).connect(transport)
  return transport.handleRequest(c.req.raw)
})
