import { Hono } from 'hono'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import { DISTRIBUTION_PLATFORMS, folderProfile, LINK_PLATFORMS, PROFILE_REGISTRY, pageReading, POST_LABEL_MAX, postVisibility, songSlug, tagKey, toTagLibraryFile, type Post } from '@wesang/shared'
import { requireAgent, type AgentVariables } from './access.ts'
import { songsRegistry } from './drive/songs-registry.ts'
import { coverFromFolder, createSongFromFolder, songFolderReport } from './drive/new-song.ts'
import { applyPackageLoad, planPackageLoad } from './drive/package-load.ts'
import { applyPackageLinks, bindVideoCoversByName } from './drive/songs.ts'
import { queueFindCodes, queueFindTracks, queueSongsRegistry } from './jobs.ts'
import { addNewLink, checkAndRecord, postsOut, songLinkPosts } from './posts.ts'
import { findMissingCodes, findMissingTracks } from './release.ts'
import { planTagChanges, planTagImport, readTagLibrary, replaceLibrary, tagsOnSongs, TAG_CHANGES_MAX } from './tags.ts'

/**
 * The agents' way into the admin (MCP, Streamable HTTP, stateless: a server per request, JSON answers): the same
 * actions as the admin's buttons, over the same code. Reading, refreshing, adding links from a package, creating a song
 * from its folder (hidden from the site): nothing published or removed, nothing replaced but by load_package (after
 * Eugene saw it) and take_cover (on his request). A tool that changes what the app knows has
 * `_WeSang/songs.json` written after it (within seconds), so the library sees it and the agent can finish a step itself. See docs/briefs/2026-11-02-agents-talk-to-the-app.md.
 */
export const mcp = new Hono<{ Bindings: Env; Variables: AgentVariables }>()

mcp.use('*', requireAgent)

type Song = { id: string; title: string; profile: string | null }

/** A song by its id, or its title as a page name would spell it (case, accents and punctuation aside). */
async function findSong(db: D1Database, song: string): Promise<Song | string> {
  const { results } = await db.prepare(`SELECT id, title, profile FROM items WHERE kind = 'song' ORDER BY sort_order, created_at`).all<Song>()
  const slug = songSlug(song)
  const found = results.find((row) => row.id === song) ?? results.find((row) => slug !== '' && songSlug(row.title) === slug)
  return found ?? `No song "${song}". Songs: ${results.map((row) => row.title || '(untitled)').join('; ')}.`
}

const json = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] })
const fail = (message: string) => ({ content: [{ type: 'text' as const, text: message }], isError: true })

/**
 * `_WeSang/songs.json` again, after a tool changed something (written only when it says something new). Queued, not
 * written here: a tool that read Drive and the pages has spent much of its invocation's subrequests (jobs.ts). Never
 * from local dev: its test data would overwrite the library's real file.
 */
/** Posts checked per sync_posts call: each check costs a few subrequests (the account, the platform, D1) of the 50. */
const SYNC_PER_CALL = 8

async function registryAfter(env: Env, isLocal: boolean, caller: string) {
  if (isLocal) return 'not written (local dev)'
  await queueSongsRegistry(env, `mcp: ${caller}`)
  return 'queued: written within a minute if anything changed (see its updatedAt)'
}

/** Reads a song's link page and keeps what it found (as the page's tab does). */
async function checkPage(env: Env, post: Post) {
  const check = await checkAndRecord(env, post)
  const saved = (await songLinkPosts(env.DB, post.itemId)).find((entry) => entry.id === post.id)
  return { platform: post.platform, label: post.label, url: post.remoteUrl, state: check.state, message: check.message, differences: check.differences, page: pageReading(saved?.options ?? {}) }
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
    'list_tags',
    {
      description:
        "The app's tag library and the tags on its songs (rules: _WeSang/app/tags.md). `library`: tags.json (schema _WeSang/app/tag-library.schema.json), by category. `onSongs`: every tag on a song (its own or a text for videos'), the songs carrying it, and whether the library has it — the ones it lacks are its gaps. Choose a song's tags (the package's song.tags, videoTexts tags) from the library; a tag not in it is allowed (marked unknown in the app), so coin one only when nothing fits. To change the library: tags Eugene approved go in with update_tag_library; categories (new, renamed, removed) or a re-sort by a whole new tags.json in _WeSang/tags/, imported with import_tag_library after Eugene's yes (or by him in the admin: Tags → Import tags.json…).",
      annotations: { readOnlyHint: true },
    },
    async () => {
      const [library, onSongs] = await Promise.all([readTagLibrary(env.DB), tagsOnSongs(env.DB)])
      const known = new Set(library.tags.map((tag) => tagKey(tag.tag)))
      return json({
        library: toTagLibraryFile(library),
        onSongs: [...onSongs].map(([key, { tag, songs }]) => ({ tag, inLibrary: known.has(key), songs })),
      })
    },
  )

  server.registerTool(
    'list_profiles',
    {
      description:
        "The folder profiles: what a folder (a song's package) can be — a song that leads, a video with an unreleased song, a video with a score, a video alone… — and what follows from each: lead (what the texts, tags and hooks describe), music, release, the platforms that do not apply, and writing rules for the package's description, tags and hooks. Choose a folder's profile with Eugene (the one that fits what the folder holds), write it as song.profile in its package, then write the texts by its rules. The registry is the app's (a copy: _WeSang/app/profiles.json): to change it, propose it to Eugene; never edit the copy.",
      annotations: { readOnlyHint: true },
    },
    async () => json(PROFILE_REGISTRY),
  )

  server.registerTool(
    'update_tag_library',
    {
      description:
        "Adds, edits or removes tags in the app's tag library one by one (rules: _WeSang/app/tags.md), the rest of the library kept; categories are not changed here (a whole tags.json does that: import_tag_library). Only tags Eugene approved. Two steps: without apply it only shows what would change (added, removed, moved to another category, changed: spelling, aliases, note), the song tags the library would still lack (stillUnknown) and a fingerprint — show them to Eugene; with apply and that fingerprint (after his yes) it writes them, refusing if the library changed since. A tag's fields left out keep its own (a new tag: Uncategorised, no aliases, no note). Songs and posts are never touched: their tags are text. Undo: the library before is kept (Tags → ⋯ → Restore the library before the last import…).",
      inputSchema: {
        tags: z
          .array(
            z.object({
              tag: z.string().describe('As written on a song (one hashtag: case, spaces and hyphens do not make another tag); an existing one is edited, its spelling too'),
              category: z.string().nullable().optional().describe("A category id from list_tags (library.categories[].id); null = Uncategorised; left out = the tag's own"),
              aliases: z.array(z.string()).optional().describe('Other spellings that find it (replace the old list); left out = its own'),
              note: z.string().nullable().optional().describe('A short note (null clears it); left out = its own'),
            }),
          )
          .max(TAG_CHANGES_MAX)
          .optional()
          .describe('Tags to add or edit'),
        remove: z.array(z.string()).max(TAG_CHANGES_MAX).optional().describe('Tags to take out of the library (songs keep them, shown as unknown)'),
        apply: z.boolean().optional().describe('Write what was shown (needs fingerprint). Default: only show.'),
        fingerprint: z.string().optional().describe('From the answer that showed the changes'),
      },
    },
    async ({ tags, remove, apply, fingerprint }) => {
      const made = await planTagChanges(env.DB, tags ?? [], remove ?? [])
      if (!made.ok) return fail(made.errors.join('\n'))
      if (!apply) return json({ applied: false, ...made.plan })
      if (!fingerprint) return fail('apply needs the fingerprint of the answer that showed the changes: call without apply first.')
      if (fingerprint !== made.plan.fingerprint) return fail('The library changed since it was shown (or the changes differ): show it again (without apply), then ask again.')
      await replaceLibrary(env.DB, made.next, `mcp: ${caller}`)
      console.log(JSON.stringify({ message: 'MCP: tag library updated', caller, diff: made.plan.diff }))
      return json({ applied: true, diff: made.plan.diff, stillUnknown: made.plan.stillUnknown, undo: 'Tags → ⋯ → Restore the library before the last import… in the admin' })
    },
  )

  server.registerTool(
    'import_tag_library',
    {
      description:
        "Replaces the app's whole tag library with a tags.json written in _WeSang/tags/ (rules: _WeSang/app/tags.md → Improving the library; schema _WeSang/app/tag-library.schema.json): categories added, renamed or removed, tags re-sorted. What the file leaves out leaves the library. Two steps: without apply it reads the file and only shows what would change (categories added / removed / renamed; tags added, removed, moved, changed), the song tags the library would then lack (stillUnknown) and a fingerprint — show them to Eugene; with apply and that fingerprint (after his yes) it imports the file, refusing if the library or the file changed since. Just written: wait about 30 seconds for Drive. Songs and posts are never touched: their tags are text. Undo: Tags → ⋯ → Restore the library before the last import… in the admin.",
      inputSchema: {
        file: z.string().describe('The file name in _WeSang/tags/, e.g. tags-2026-11-27.json'),
        apply: z.boolean().optional().describe('Import what was shown (needs fingerprint). Default: only show.'),
        fingerprint: z.string().optional().describe('From the answer that showed the changes'),
      },
    },
    async ({ file, apply, fingerprint }) => {
      const made = await planTagImport(env, file.trim())
      if (!made.ok) return fail(made.errors.join('\n'))
      const counts = { categories: made.next.categories.length, tags: made.next.tags.length }
      if (!apply) return json({ applied: false, file, ...counts, ...made.plan })
      if (!fingerprint) return fail('apply needs the fingerprint of the answer that showed the changes: call without apply first.')
      if (fingerprint !== made.plan.fingerprint) return fail('The library or the file changed since it was shown: show it again (without apply), then ask again.')
      await replaceLibrary(env.DB, made.next, `mcp: ${caller} (${file})`)
      console.log(JSON.stringify({ message: 'MCP: tag library imported', caller, file, ...counts }))
      return json({ applied: true, file, ...counts, diff: made.plan.diff, stillUnknown: made.plan.stillUnknown, undo: 'Tags → ⋯ → Restore the library before the last import… in the admin' })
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
        "Reads a song's link page again (HyperFollow: its video, bio and stores; SoundCloud, X: whether it is there) and stores what it found, as the page's tab in the admin does, then writes songs.json. Use after the page was changed (workflow.md: a HyperFollow page updated).",
      inputSchema: {
        song: z.string().describe("The song's title"),
        platform: z.enum(LINK_PLATFORMS.map((spec) => spec.id) as [string, ...string[]]).default('hyperfollow'),
        post: z.string().optional().describe('X (several posts a song): which one, by its label or link; left out = the newest'),
      },
    },
    async ({ song, platform, post: which }) => {
      const found = await findSong(env.DB, song)
      if (typeof found === 'string') return fail(found)
      const own = (await songLinkPosts(env.DB, found.id)).filter((entry) => entry.platform === platform)
      const wanted = which?.trim().toLowerCase()
      const post = wanted ? own.find((entry) => entry.label.toLowerCase() === wanted || entry.remoteUrl?.toLowerCase() === wanted) : own.at(-1)
      if (!post && wanted && own.length > 0) return fail(`"${found.title}" has no ${platform} post "${which}"; its posts: ${own.map((entry) => entry.label || entry.remoteUrl).join(', ')}.`)
      if (!post) return fail(`"${found.title}" has no ${platform} link in the app. If the song's package lists it, use load_package_links; an X or Kling post: add_post_link.`)
      const page = await checkPage(env, post)
      console.log(JSON.stringify({ message: 'MCP: link page checked', caller, song: found.title, platform, state: page.state }))
      return json({ song: found.title, ...page, songsJson: await registryAfter(env, isLocal, caller) })
    },
  )

  server.registerTool(
    'add_post_link',
    {
      description:
        "Adds a song's post or page made outside the app, by its link, as + Platform → (a link) does in the admin: X / Kling — call it right after posting a song's clip there, one call per post, with the clip's label (a Kling post is kept as given, never checked: Kling cannot be asked); HyperFollow / SoundCloud — one page per song (better listed in the package, then load_package_links). The post is checked at once (there or not), shown in the song's tab, and songs.json is written. The same link twice is reported, not added again; a song's HyperFollow or SoundCloud page that is there already is never replaced (Eugene changes it in the app).",
      inputSchema: {
        song: z.string().describe("The song's title"),
        platform: z.enum(LINK_PLATFORMS.map((spec) => spec.id) as [string, ...string[]]).describe('x for a post on X, kling for a short on Kling'),
        url: z.string().describe('The post\'s link: https://x.com/<account>/status/<id> (twitter.com is taken too); https://kling.ai/app/ai-shorts-video/ai-shorts-video/<id> (the share link as Kling gives it)'),
        label: z
          .string()
          .max(POST_LABEL_MAX)
          .optional()
          .describe("Which clip the post is (as the song's other posts name it: Teaser, Full clip…), to tell its posts apart; X and Kling only"),
      },
    },
    async ({ song, platform, url, label }) => {
      const found = await findSong(env.DB, song)
      if (typeof found === 'string') return fail(`${found} Not in the app yet: create it from its folder first (check_song_folder, then create_song_from_folder).`)
      const spec = LINK_PLATFORMS.find((entry) => entry.id === platform)!
      const result = await addNewLink(env.DB, found.id, spec, url, spec.multiple ? label : undefined, 'agent', caller)
      if (!result.ok) {
        if (result.existing) return json({ song: found.title, added: false, reason: result.error, post: { label: result.existing.label, url: result.existing.remoteUrl } })
        return fail(`"${found.title}": ${result.error}`)
      }
      const page = await checkPage(env, result.post)
      console.log(JSON.stringify({ message: 'MCP: post link added', caller, song: found.title, platform, state: page.state }))
      return json({ song: found.title, added: true, ...page, songsJson: await registryAfter(env, isLocal, caller) })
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
      if (typeof found === 'string') return fail(`${found} Not in the app yet: create it from its folder (check_song_folder, then create_song_from_folder), which takes the package's links too.`)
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
        songsJson: added.length > 0 ? await registryAfter(env, isLocal, caller) : 'unchanged',
      })
    },
  )

  server.registerTool(
    'sync_posts',
    {
      description:
        "Asks the platforms about the posts that went out (published, or sent: a TikTok inbox draft, a Facebook draft or schedule) and keeps what they say, as each post's check does in the app: its visibility now (public, private, unlisted, scheduled, gone…), a sent post found posted (then published, with its link), and how it differs from the app (title, text, tags, settings: reported, never overwritten). Use it when the app may be behind: Eugene made a video public by hand. song and platform narrow it (both optional: neither = every post). At most a few posts a call: when `remaining` > 0, call again with `after` = the answer's `after`. What each platform can tell: YouTube everything; TikTok only public or not (private, friends and deleted look the same); Instagram only that the Reel is there; Facebook a draft or schedule turning public; HyperFollow / SoundCloud / X the page. Then songs.json is written.",
      inputSchema: {
        song: z.string().optional().describe("A song's title: only its posts"),
        platform: z.string().optional().describe(`Only this platform: ${[...DISTRIBUTION_PLATFORMS.filter((spec) => spec.status === 'available'), ...LINK_PLATFORMS].map((spec) => spec.id).join(', ')}`),
        after: z.string().optional().describe('From the previous answer, to go on'),
      },
    },
    async ({ song, platform, after }) => {
      const found = song ? await findSong(env.DB, song) : null
      if (typeof found === 'string') return fail(found)
      const { results: titles } = await env.DB.prepare(`SELECT id, title FROM items`).all<{ id: string; title: string }>()
      const titleOf = (id: string) => titles.find((row) => row.id === id)?.title ?? id
      const page = await postsOut(env.DB, { itemId: found?.id, platform, after }, SYNC_PER_CALL)
      const posts = []
      for (const post of page.posts) {
        const before = { status: post.status, visibility: postVisibility(post) }
        const check = await checkAndRecord(env, post).catch((error: unknown) => ({ state: 'unchecked' as const, message: `Could not check: ${error instanceof Error ? error.message : String(error)}`, differences: [] as string[] }))
        const now = 'post' in check && check.post ? check.post : post
        const then = { status: now.status, visibility: 'visibility' in check && check.visibility ? check.visibility : before.visibility, url: now.remoteUrl }
        posts.push({
          song: titleOf(post.itemId),
          platform: post.platform,
          label: post.label || undefined,
          changed: before.status !== then.status || before.visibility !== then.visibility,
          before,
          after: then,
          check: check.state,
          message: check.message,
          differences: check.differences.length > 0 ? check.differences : undefined,
        })
      }
      const changed = posts.filter((entry) => entry.changed).length
      console.log(JSON.stringify({ message: 'MCP: posts synced', caller, song: found?.title, platform, checked: posts.length, changed, remaining: page.remaining }))
      return json({
        checked: posts.length,
        changed,
        posts,
        remaining: page.remaining,
        after: page.remaining > 0 ? page.posts.at(-1)?.id : undefined,
        songsJson: changed > 0 ? await registryAfter(env, isLocal, caller) : 'unchanged',
      })
    },
  )

  server.registerTool(
    'load_package',
    {
      description:
        "Loads the song's package (<Song>.json) into the app, as Load from the package then Refresh drafts do in the admin: the song's description, tags, languages, hooks, texts for videos (videoTexts) first comments (comments: Eugene's to post, never into a draft's text) and the folder's profile (profile: list_profiles; fields the package leaves out stay), then every draft whose text the new song changes (each from the text its video takes) — drafts edited by hand too (marked handEdited: the write replaces those edits). Sent and published posts are never touched; the title is only reported (titleInPackage: Eugene renames in the app); the package's new links are added, as load_package_links does. Two steps: without apply it only shows the changes (from → to) and a fingerprint — show them to Eugene; with apply and that fingerprint (after his yes) it writes them, refusing if anything changed since. keepDrafts leaves drafts as they are (a platform, a draft's name or post id). Answers the old values too. A draft open in the admin with unsaved edits would overwrite this on its Save: say so.",
      inputSchema: {
        song: z.string().describe("The song's title"),
        apply: z.boolean().optional().describe('Write what was shown (needs fingerprint). Default: only show.'),
        fingerprint: z.string().optional().describe('From the answer that showed the changes'),
        keepDrafts: z.array(z.string()).optional().describe('Drafts to leave as they are: a platform (tiktok), a draft name or a post id'),
      },
    },
    async ({ song, apply, fingerprint, keepDrafts }) => {
      const found = await findSong(env.DB, song)
      if (typeof found === 'string') return fail(found)
      if (!apply) {
        const plan = await planPackageLoad(env, found.id)
        if (typeof plan === 'string') return fail(`"${found.title}": ${plan}`)
        const nothing = plan.fields.length === 0 && plan.drafts.length === 0 && !plan.links.some((link) => link.change === 'new')
        return json({ ...plan, nothingToLoad: nothing })
      }
      if (!fingerprint) return fail('apply needs the fingerprint of the answer that showed the changes: call without apply first.')
      const result = await applyPackageLoad(env, found.id, fingerprint, keepDrafts ?? [], caller)
      if (!result.ok) return fail(`"${found.title}": ${result.error}`)
      const links = await applyPackageLinks(env, found.id, [], caller)
      const added = []
      if (links.ok) for (const post of links.posts) added.push(await checkPage(env, post))
      console.log(JSON.stringify({ message: 'MCP: package loaded', caller, song: found.title, fields: result.plan.fields.map((field) => field.field), drafts: result.drafts, links: added.map((page) => page.platform) }))
      const changed = result.plan.fields.length > 0 || result.drafts.length > 0 || added.length > 0
      return json({
        song: found.title,
        fields: result.plan.fields,
        draftsWritten: result.drafts,
        draftsKept: result.kept,
        draftsRefused: result.refused,
        oldDrafts: result.plan.drafts.filter((draft) => result.drafts.includes(draft.name)).map((draft) => ({ name: draft.name, was: Object.fromEntries(draft.changes.map((change) => [change.field, change.from])) })),
        linksAdded: added,
        titleInPackage: result.plan.titleInPackage,
        songsJson: changed ? await registryAfter(env, isLocal, caller) : 'unchanged',
      })
    },
  )

  server.registerTool(
    'bind_video_covers',
    {
      description:
        "Binds the video covers of a song's media library folder to its videos in the app, as their names say (_WeSang/docs/images.md): every mark of the cover must be one of the video's — `<song> [CoverVideo, 9x16].jpg` goes with every 9x16 video, `[CoverVideo, Teaser, 9x16]` only with `[Video, Teaser, 9x16]`. A cover belongs to a video: the song's videos must be bound first, and stay as they are. Covers are optional and a video may have several; this sets each video's covers to the ones named for it (a cover bound by hand to another video in Edit files… is replaced). Answers what each video has now and the covers named for no video. Nothing is published: a platform's post uses one of its video's covers only when Eugene picks it there.",
      inputSchema: { song: z.string().describe("The song's title") },
    },
    async ({ song }) => {
      const found = await findSong(env.DB, song)
      if (typeof found === 'string') return fail(found)
      const bound = await bindVideoCoversByName(env, found.id, caller)
      if (typeof bound === 'string') return fail(bound)
      return json({
        song: found.title,
        videos: bound.videos.map((entry) => ({ video: entry.video, covers: entry.covers.map((cover) => ({ file: cover.name, width: cover.width, height: cover.height })) })),
        namedForNoVideo: bound.unmatched.map((cover) => cover.name),
      })
    },
  )

  server.registerTool(
    'find_codes',
    {
      description:
        "Find codes, as the song's We Sang tab does, but taking them by itself: the song's ISRC and UPC looked for among the artist's releases on Deezer titled like it; when one release answers, saved and the stores asked (Deezer, Apple Music), then songs.json written. Several releases answering: nothing saved, Eugene picks in the app (Find codes). None: not on Deezer yet (the app tries again every morning). A song that has codes already is left as it is. Then the song on YouTube (its Art Track on the artist's Topic channel, release.youtube) is looked for by its title the same way. Returns the song's release as the app has it now.",
      inputSchema: { song: z.string().describe("The song's title") },
    },
    async ({ song }) => {
      const found = await findSong(env.DB, song)
      if (typeof found === 'string') return fail(found)
      const profile = folderProfile(found.profile)
      if (profile?.release === 'never') return fail(`"${found.title}" is a ${profile.name.toLowerCase()} (profile ${profile.id}): never released, so it has no codes and no Art Track to look for. Released one day: its profile becomes song first.`)
      const result = await findMissingCodes(env, [found.id])
      const track = await findMissingTracks(env, [found.id])
      const youtubeSong = track.found.length > 0
        ? 'found and kept (release.youtube)'
        : track.ambiguous.length > 0
          ? 'several videos on the Topic channel carry the title: nothing kept; Eugene pastes the link in the app (We Sang tab → Release)'
          : track.notYet.length > 0
            ? 'not on YouTube yet (or no Topic channel set): the app tries again every morning'
            : 'already in the app, or no Topic channel set (Settings → Stores)'
      const codes = result.found.length > 0
        ? 'found and saved; the stores asked'
        : result.ambiguous.length > 0
          ? 'several releases on Deezer answer: nothing saved; Eugene picks them in the app (We Sang tab → Find codes → Use these → Save)'
          : result.notYet.length > 0
            ? 'not on Deezer yet (no release titled like the song): the app tries again every morning'
            : 'already in the app: left as they are'
      const release = (await songsRegistry(env.DB)).songs.find((entry) => songSlug(entry.title) === songSlug(found.title))?.release ?? null
      console.log(JSON.stringify({ message: 'MCP: codes looked for', caller, song: found.title, codes }))
      return json({ song: found.title, codes, youtubeSong, release, songsJson: result.found.length + track.found.length > 0 ? await registryAfter(env, isLocal, caller) : 'unchanged' })
    },
  )

  server.registerTool(
    'take_cover',
    {
      description:
        "Only when Eugene asks: replaces a song's cover in the app with the [Cover] picture of its bound media library folder (brought to 1024 px, as New song → From a Drive folder does); the old cover is gone. For a song whose cover is missing, small, not square or not the release's. Several [Cover] pictures: the first is taken unless `file` names one (the answer lists them). songs.json has no cover: nothing to write there.",
      inputSchema: {
        song: z.string().describe("The song's title"),
        file: z.string().optional().describe('The cover file\'s exact name, when the folder has several'),
      },
    },
    async ({ song, file }) => {
      const found = await findSong(env.DB, song)
      if (typeof found === 'string') return fail(found)
      const taken = await coverFromFolder(env, found.id, file ?? null)
      if (typeof taken === 'string') return fail(taken)
      console.log(JSON.stringify({ message: 'MCP: cover taken from the folder', caller, song: found.title, file: taken.file }))
      return json({ song: found.title, ...taken })
    },
  )

  server.registerTool(
    'check_song_folder',
    {
      description:
        "Before create_song_from_folder: what a song folder of the media library would give a new song in the app (its package, videos, [Cover], release.submittedOn, links), whether the song is already there, and `missing`: what good practice still wants (a description, tags, a cover, at least one video…). Not required: tell Eugene what is missing and let him decide. Reads only.",
      inputSchema: { folder: z.string().describe("The song folder's name in WeSang_Media (case and punctuation do not matter)") },
      annotations: { readOnlyHint: true },
    },
    async ({ folder }) => {
      const report = await songFolderReport(env, folder)
      return typeof report === 'string' ? fail(report) : json(report)
    },
  )

  server.registerTool(
    'create_song_from_folder',
    {
      description:
        "Creates the song in the app from its media library folder, as New song → From a Drive folder does: hidden from the site, filled from the package (title, description, tags, languages, hooks, videoTexts, comments, release.submittedOn), bound to the folder with all its videos, each with the video covers named for it ([CoverVideo…], optional), its [Cover] as the cover (if any), the package's links taken in and their pages read; then its ISRC and UPC looked for on Deezer (queued; not for a profile that is never released). Nothing is published. Refused when the song is already in the app or the package cannot be used. Check the folder first (check_song_folder) and tell Eugene what is missing. Then writes songs.json.",
      inputSchema: { folder: z.string().describe("The song folder's name in WeSang_Media") },
    },
    async ({ folder }) => {
      const created = await createSongFromFolder(env, folder, caller)
      if (typeof created === 'string') return fail(created)
      const pages = []
      for (const post of created.linkPosts) pages.push(await checkPage(env, post))
      if (!isLocal) {
        await queueFindCodes(env, `mcp: ${caller}`, [created.song.id])
        await queueFindTracks(env, `mcp: ${caller}`, [created.song.id])
      }
      console.log(JSON.stringify({ message: 'MCP: song created from a folder', caller, song: created.song.title, folder: created.report.folder.name, failed: created.failed.length }))
      return json({
        song: created.song.title,
        adminPath: `/items/${created.song.id}`,
        onSite: false,
        filled: created.filled,
        failed: created.failed,
        missing: created.report.missing,
        notes: created.report.notes,
        linkPages: pages,
        codes: isLocal
          ? 'not looked for (local dev)'
          : 'ISRC and UPC looked for on Deezer in a moment (once the release is out: a submission day or a HyperFollow page); taken when one release answers, else the daily pass tries again; Find codes in the app when several do. songs.json shows them.',
        songsJson: await registryAfter(env, isLocal, caller),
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
