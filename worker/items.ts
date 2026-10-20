import { Hono } from 'hono'
import {
  isItemKind,
  type ErrorResponse,
  type Item,
  type ItemListResponse,
  type ItemResponse,
} from '../shared/item.ts'

interface ItemRow {
  id: string
  kind: Item['kind']
  title: string
  description: string | null
  platform: string
  url: string
  thumbnail_key: string | null
  published_at: string | null
  tags: string
  sort_order: number
}

const COLUMNS =
  'id, kind, title, description, platform, url, thumbnail_key, published_at, tags, sort_order'

function toItem(row: ItemRow): Item {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    description: row.description,
    platform: row.platform,
    url: row.url,
    thumbnailUrl: row.thumbnail_key ? `/media/${encodeURIComponent(row.thumbnail_key)}` : null,
    publishedAt: row.published_at,
    tags: JSON.parse(row.tags) as string[],
    sortOrder: row.sort_order,
  }
}

export const items = new Hono<{ Bindings: Env }>()

items.get('/', async (c) => {
  const kind = c.req.query('kind')
  if (kind !== undefined && !isItemKind(kind)) {
    return c.json<ErrorResponse>({ error: `Unknown kind: ${kind}` }, 400)
  }

  const statement = kind
    ? c.env.DB.prepare(
        `SELECT ${COLUMNS} FROM items WHERE kind = ? ORDER BY sort_order, created_at`,
      ).bind(kind)
    : c.env.DB.prepare(`SELECT ${COLUMNS} FROM items ORDER BY kind, sort_order, created_at`)

  const { results } = await statement.all<ItemRow>()
  return c.json<ItemListResponse>({ items: results.map(toItem) })
})

items.get('/:id', async (c) => {
  const row = await c.env.DB.prepare(`SELECT ${COLUMNS} FROM items WHERE id = ?`)
    .bind(c.req.param('id'))
    .first<ItemRow>()

  if (!row) return c.json<ErrorResponse>({ error: 'Item not found' }, 404)
  return c.json<ItemResponse>({ item: toItem(row) })
})
