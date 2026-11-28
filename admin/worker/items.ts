import { Hono, type Context } from 'hono'
import {
  parseComments,
  validateItemInput,
  validateReorder,
  type AdminItem,
  type AdminItemListResponse,
  type AdminItemResponse,
  type ErrorResponse,
  type FieldErrors,
  type ItemInput,
  type LinkInput,
  type SongHook,
  type VideoText,
} from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { queuePlaylists } from './jobs.ts'

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

interface ItemRow {
  id: string
  kind: AdminItem['kind']
  is_published: number
  title: string
  description: string | null
  thumbnail_key: string | null
  cover_small_key: string | null
  cover_width: number | null
  cover_height: number | null
  frame_keys: string
  preview_video_key: string | null
  published_at: string | null
  tags: string
  language: string | null
  audio_language: string | null
  isrc: string | null
  youtube_track: string | null
  upc: string | null
  hooks: string | null
  video_texts: string | null
  comments: string | null
  profile: string | null
  release_check: string | null
  release_submitted_on: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

interface LinkRow {
  item_id: string
  platform: string
  url: string
  sort_order: number | null
}

const ITEM_COLUMNS =
  'id, kind, is_published, title, description, thumbnail_key, cover_small_key, cover_width, cover_height, frame_keys, preview_video_key, published_at, tags, language, audio_language, isrc, upc, youtube_track, hooks, video_texts, comments, profile, release_check, release_submitted_on, sort_order, created_at, updated_at'

// Same effective order as the public API: per-item override, then global priority.
const linksSql = (where: string) => `
  SELECT l.item_id, l.platform, l.url, l.sort_order
  FROM item_links l JOIN platforms p ON p.id = l.platform
  WHERE ${where}
  ORDER BY l.item_id, l.sort_order IS NULL, l.sort_order, p.sort_order, p.id`

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

function toAdminItem(row: ItemRow, links: LinkRow[]): AdminItem {
  return {
    id: row.id,
    kind: row.kind,
    isPublished: row.is_published === 1,
    title: row.title,
    description: row.description,
    publishedAt: row.published_at ? row.published_at.slice(0, 10) : null,
    tags: JSON.parse(row.tags) as string[],
    language: row.language,
    audioLanguage: row.audio_language,
    isrc: row.isrc,
    upc: row.upc,
    youtubeTrack: row.youtube_track,
    hooks: row.hooks ? (JSON.parse(row.hooks) as SongHook[]) : [],
    videoTexts: row.video_texts ? (JSON.parse(row.video_texts) as VideoText[]) : [],
    comments: parseComments(row.comments),
    profile: row.profile,
    releaseCheck: row.release_check ? (JSON.parse(row.release_check) as AdminItem['releaseCheck']) : null,
    releaseSubmittedOn: row.release_submitted_on,
    links: links.map(({ platform, url, sort_order }) => ({ platform, url, sortOrder: sort_order })),
    thumbnailKey: row.thumbnail_key,
    coverSmallKey: row.cover_small_key,
    thumbnailWidth: row.cover_width,
    thumbnailHeight: row.cover_height,
    frameKeys: JSON.parse(row.frame_keys) as string[],
    previewVideoKey: row.preview_video_key,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function loadItem(db: D1Database, id: string): Promise<AdminItem | null> {
  const [items, links] = await db.batch<ItemRow | LinkRow>([
    db.prepare(`SELECT ${ITEM_COLUMNS} FROM items WHERE id = ?`).bind(id),
    db.prepare(linksSql('l.item_id = ?')).bind(id),
  ])
  const row = (items.results as ItemRow[])[0]
  return row ? toAdminItem(row, links.results as LinkRow[]) : null
}

function invalid(c: Context<AdminEnv>, fields: FieldErrors) {
  return c.json<ErrorResponse>({ error: 'Invalid input', fields }, 422)
}

/** Parses and validates the body, including that every platform exists. */
async function readItemInput(c: Context<AdminEnv>): Promise<{ input: ItemInput } | { fields: FieldErrors }> {
  const result = validateItemInput(await c.req.json().catch(() => null))
  if (!result.ok) return { fields: result.errors }

  const platforms = result.value.links.map((link) => link.platform)
  if (platforms.length > 0) {
    const { results } = await c.env.DB.prepare(
      `SELECT id FROM platforms WHERE id IN (${platforms.map(() => '?').join(', ')})`,
    )
      .bind(...platforms)
      .all<{ id: string }>()
    const known = new Set(results.map((row) => row.id))
    const fields: FieldErrors = {}
    platforms.forEach((platform, index) => {
      if (!known.has(platform)) fields[`links.${index}.platform`] = 'Unknown platform.'
    })
    if (Object.keys(fields).length > 0) return { fields }
  }

  return { input: result.value }
}

function insertLinks(db: D1Database, itemId: string, links: LinkInput[]) {
  return links.map((link) =>
    db
      .prepare('INSERT INTO item_links (id, item_id, platform, url, sort_order) VALUES (?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), itemId, link.platform, link.url, link.sortOrder),
  )
}

export const items = new Hono<AdminEnv>()

items.get('/', async (c) => {
  const db = c.env.DB
  const [itemRows, linkRows] = await db.batch<ItemRow | LinkRow>([
    db.prepare(`SELECT ${ITEM_COLUMNS} FROM items ORDER BY kind, sort_order, created_at`),
    db.prepare(linksSql('1 = 1')),
  ])

  const linksByItem = new Map<string, LinkRow[]>()
  for (const link of linkRows.results as LinkRow[]) {
    linksByItem.set(link.item_id, [...(linksByItem.get(link.item_id) ?? []), link])
  }
  const result = (itemRows.results as ItemRow[]).map((row) => toAdminItem(row, linksByItem.get(row.id) ?? []))
  return c.json<AdminItemListResponse>({ items: result })
})

// Before '/:id' so "order" is not taken for an id.
items.put('/order', async (c) => {
  const result = validateReorder(await c.req.json().catch(() => null))
  if (!result.ok) return invalid(c, result.errors)

  const db = c.env.DB
  await db.batch(
    result.value.ids.map((id, index) =>
      db.prepare(`UPDATE items SET sort_order = ?, updated_at = ${NOW} WHERE id = ?`).bind(index, id),
    ),
  )
  return c.body(null, 204)
})

/** Quick publish / hide from the list. Body: { isPublished: boolean }. */
items.put('/:id/published', async (c) => {
  const { isPublished } = ((await c.req.json().catch(() => null)) ?? {}) as { isPublished?: unknown }
  if (typeof isPublished !== 'boolean') {
    return c.json<ErrorResponse>({ error: 'Invalid input', fields: { isPublished: 'Expected true or false.' } }, 422)
  }
  const id = c.req.param('id')
  // The site needs a title: an untitled item stays hidden.
  const { meta } = await c.env.DB.prepare(`UPDATE items SET is_published = ?, updated_at = ${NOW} WHERE id = ? AND (? = 0 OR trim(title) != '')`)
    .bind(isPublished ? 1 : 0, id, isPublished ? 1 : 0)
    .run()
  if (meta.changes === 0 && isPublished && (await c.env.DB.prepare('SELECT 1 FROM items WHERE id = ?').bind(id).first())) {
    return c.json<ErrorResponse>({ error: 'Give it a title first: the site shows every item by its title.' }, 409)
  }
  if (meta.changes === 0) return c.json<ErrorResponse>({ error: 'Item not found' }, 404)

  console.log(JSON.stringify({ message: isPublished ? 'Item published' : 'Item hidden', id, by: c.get('email') }))
  return c.json<AdminItemResponse>({ item: (await loadItem(c.env.DB, id))! })
})

items.get('/:id', async (c) => {
  const item = await loadItem(c.env.DB, c.req.param('id'))
  if (!item) return c.json<ErrorResponse>({ error: 'Item not found' }, 404)
  return c.json<AdminItemResponse>({ item })
})

/** Inserts a validated item with its links at the end of its kind (one transaction). Returns its id. */
export async function createItem(db: D1Database, input: ItemInput): Promise<string> {
  const id = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        `INSERT INTO items (id, kind, is_published, title, description, published_at, tags, language, audio_language, isrc, upc, youtube_track, hooks, video_texts, comments, profile, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order) + 1, 0) FROM items WHERE kind = ?))`,
      )
      .bind(
        id,
        input.kind,
        input.isPublished ? 1 : 0,
        input.title,
        input.description,
        input.publishedAt,
        JSON.stringify(input.tags),
        input.language ?? null,
        input.audioLanguage ?? null,
        input.isrc ?? null,
        input.upc ?? null,
        input.youtubeTrack ?? null,
        input.hooks?.length ? JSON.stringify(input.hooks) : null,
        input.videoTexts?.length ? JSON.stringify(input.videoTexts) : null,
        input.comments?.length ? JSON.stringify(input.comments) : null,
        input.profile ?? null,
        input.kind,
      ),
    ...insertLinks(db, id, input.links),
  ])
  return id
}

items.post('/', async (c) => {
  const parsed = await readItemInput(c)
  if ('fields' in parsed) return invalid(c, parsed.fields)

  const db = c.env.DB
  const id = await createItem(db, parsed.input)
  console.log(JSON.stringify({ message: 'Item created', id, by: c.get('email') }))
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! }, 201)
})

items.put('/:id', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const exists = await db.prepare('SELECT youtube_track FROM items WHERE id = ?').bind(id).first<{ youtube_track: string | null }>()
  if (!exists) return c.json<ErrorResponse>({ error: 'Item not found' }, 404)

  const parsed = await readItemInput(c)
  if ('fields' in parsed) return invalid(c, parsed.fields)
  const { input } = parsed

  // Links are replaced as a whole: the form always sends the full list.
  await db.batch([
    db
      .prepare(
        `UPDATE items SET kind = ?, is_published = ?, title = ?, description = ?, published_at = ?, tags = ?,
           language = CASE WHEN ? THEN ? ELSE language END, audio_language = CASE WHEN ? THEN ? ELSE audio_language END,
           release_check = CASE WHEN (? AND COALESCE(isrc, '') <> COALESCE(?, '')) OR (? AND COALESCE(upc, '') <> COALESCE(?, '')) THEN NULL ELSE release_check END,
           isrc = CASE WHEN ? THEN ? ELSE isrc END, upc = CASE WHEN ? THEN ? ELSE upc END,
           youtube_track = CASE WHEN ? THEN ? ELSE youtube_track END,
           hooks = CASE WHEN ? THEN ? ELSE hooks END, video_texts = CASE WHEN ? THEN ? ELSE video_texts END,
           comments = CASE WHEN ? THEN ? ELSE comments END, profile = CASE WHEN ? THEN ? ELSE profile END, updated_at = ${NOW}
         WHERE id = ?`,
      )
      // Languages and release codes left out of the input stay as stored; new codes drop the last check (it was about the old ones).
      .bind(
        input.kind,
        input.isPublished ? 1 : 0,
        input.title,
        input.description,
        input.publishedAt,
        JSON.stringify(input.tags),
        input.language !== undefined ? 1 : 0,
        input.language ?? null,
        input.audioLanguage !== undefined ? 1 : 0,
        input.audioLanguage ?? null,
        input.isrc !== undefined ? 1 : 0,
        input.isrc ?? null,
        input.upc !== undefined ? 1 : 0,
        input.upc ?? null,
        input.isrc !== undefined ? 1 : 0,
        input.isrc ?? null,
        input.upc !== undefined ? 1 : 0,
        input.upc ?? null,
        input.youtubeTrack !== undefined ? 1 : 0,
        input.youtubeTrack ?? null,
        input.hooks !== undefined ? 1 : 0,
        input.hooks?.length ? JSON.stringify(input.hooks) : null,
        input.videoTexts !== undefined ? 1 : 0,
        input.videoTexts?.length ? JSON.stringify(input.videoTexts) : null,
        input.comments !== undefined ? 1 : 0,
        input.comments?.length ? JSON.stringify(input.comments) : null,
        input.profile !== undefined ? 1 : 0,
        input.profile ?? null,
        id,
      ),
    db.prepare('DELETE FROM item_links WHERE item_id = ?').bind(id),
    ...insertLinks(db, id, input.links),
  ])

  console.log(JSON.stringify({ message: 'Item updated', id, by: c.get('email') }))
  // A new Art Track belongs in the Discography playlist.
  if (input.youtubeTrack && input.youtubeTrack !== exists.youtube_track) await queuePlaylists(c.env, c.get('email'))
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
})

items.delete('/:id', async (c) => {
  const id = c.req.param('id')
  const { meta } = await c.env.DB.prepare('DELETE FROM items WHERE id = ?').bind(id).run()
  if (meta.changes === 0) return c.json<ErrorResponse>({ error: 'Item not found' }, 404)

  // Remove the item's images (covers live under items/<id>/).
  const { objects } = await c.env.MEDIA.list({ prefix: `items/${id}/` })
  if (objects.length > 0) await c.env.MEDIA.delete(objects.map((object) => object.key))

  console.log(JSON.stringify({ message: 'Item deleted', id, by: c.get('email') }))
  return c.body(null, 204)
})
