import { Hono } from 'hono'
import {
  isItemKind,
  type ErrorResponse,
  type Item,
  type ItemLink,
  type ItemListResponse,
  type ItemResponse,
} from '@wesang/shared'
import { mediaUrl } from './media.ts'

interface ItemRow {
  id: string
  kind: Item['kind']
  title: string
  description: string | null
  thumbnail_key: string | null
  cover_width: number | null
  cover_height: number | null
  frame_keys: string
  preview_video_key: string | null
  published_at: string | null
  tags: string
  sort_order: number
}

interface LinkRow {
  item_id: string
  platform: string
  label: string
  url: string
}

const ITEM_COLUMNS =
  'id, kind, title, description, thumbnail_key, cover_width, cover_height, frame_keys, preview_video_key, published_at, tags, sort_order'

// Per-item override (item_links.sort_order) first, then global platform priority.
const linksSql = (where: string) => `
  SELECT l.item_id, l.platform, p.label, l.url
  FROM item_links l JOIN platforms p ON p.id = l.platform
  WHERE ${where}
  ORDER BY l.item_id, l.sort_order IS NULL, l.sort_order, p.sort_order, p.id`

function toItem(row: ItemRow, links: ItemLink[]): Item {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    description: row.description,
    links,
    thumbnailUrl: row.thumbnail_key ? mediaUrl(row.thumbnail_key) : null,
    thumbnailWidth: row.thumbnail_key ? row.cover_width : null,
    thumbnailHeight: row.thumbnail_key ? row.cover_height : null,
    previewFrames: (JSON.parse(row.frame_keys) as string[]).map(mediaUrl),
    previewVideoUrl: row.preview_video_key ? mediaUrl(row.preview_video_key) : null,
    publishedAt: row.published_at,
    tags: JSON.parse(row.tags) as string[],
    sortOrder: row.sort_order,
  }
}

function groupLinks(rows: LinkRow[]): Map<string, ItemLink[]> {
  const byItem = new Map<string, ItemLink[]>()
  for (const { item_id, platform, label, url } of rows) {
    const links = byItem.get(item_id) ?? []
    links.push({ platform, label, url })
    byItem.set(item_id, links)
  }
  return byItem
}

export const items = new Hono<{ Bindings: Env }>()

items.get('/', async (c) => {
  const kind = c.req.query('kind')
  if (kind !== undefined && !isItemKind(kind)) {
    return c.json<ErrorResponse>({ error: `Unknown kind: ${kind}` }, 400)
  }

  const db = c.env.DB
  const [itemRows, linkRows] = await db.batch<ItemRow | LinkRow>(
    kind
      ? [
          db.prepare(`SELECT ${ITEM_COLUMNS} FROM items WHERE is_published = 1 AND kind = ? ORDER BY sort_order, created_at`).bind(kind),
          db.prepare(linksSql('l.item_id IN (SELECT id FROM items WHERE is_published = 1 AND kind = ?)')).bind(kind),
        ]
      : [
          db.prepare(`SELECT ${ITEM_COLUMNS} FROM items WHERE is_published = 1 ORDER BY kind, sort_order, created_at`),
          db.prepare(linksSql('l.item_id IN (SELECT id FROM items WHERE is_published = 1)')),
        ],
  )

  const links = groupLinks(linkRows.results as LinkRow[])
  const result = (itemRows.results as ItemRow[]).map((row) => toItem(row, links.get(row.id) ?? []))
  return c.json<ItemListResponse>({ items: result })
})

items.get('/:id', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const [itemRows, linkRows] = await db.batch<ItemRow | LinkRow>([
    // Hidden items do not exist for the public site.
    db.prepare(`SELECT ${ITEM_COLUMNS} FROM items WHERE id = ? AND is_published = 1`).bind(id),
    db.prepare(linksSql('l.item_id = ?')).bind(id),
  ])

  const row = (itemRows.results as ItemRow[])[0]
  if (!row) return c.json<ErrorResponse>({ error: 'Item not found' }, 404)
  const links = groupLinks(linkRows.results as LinkRow[]).get(id) ?? []
  return c.json<ItemResponse>({ item: toItem(row, links) })
})
