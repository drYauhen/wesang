import { Hono } from 'hono'
import { validateReorder, type ErrorResponse, type Platform, type PlatformListResponse } from '@wesang/shared'
import type { AccessVariables } from './access.ts'

export const platforms = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

platforms.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, label, sort_order AS sortOrder FROM platforms ORDER BY sort_order, id',
  ).all<Platform>()
  return c.json<PlatformListResponse>({ platforms: results })
})

/** Global platform priority: ids from highest to lowest. Must list every platform. */
platforms.put('/order', async (c) => {
  const result = validateReorder(await c.req.json().catch(() => null))
  if (!result.ok) return c.json<ErrorResponse>({ error: 'Invalid input', fields: result.errors }, 422)

  const db = c.env.DB
  const { results } = await db.prepare('SELECT id FROM platforms').all<{ id: string }>()
  const all = new Set(results.map((row) => row.id))
  const { ids } = result.value
  if (ids.length !== all.size || !ids.every((id) => all.has(id))) {
    return c.json<ErrorResponse>({ error: 'Invalid input', fields: { ids: 'List every platform exactly once.' } }, 422)
  }

  await db.batch(ids.map((id, index) => db.prepare('UPDATE platforms SET sort_order = ? WHERE id = ?').bind(index, id)))
  console.log(JSON.stringify({ message: 'Platform order updated', by: c.get('email') }))
  return c.body(null, 204)
})
