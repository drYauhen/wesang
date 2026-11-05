import { Hono } from 'hono'
import { settingsFromRows, validateSettings, type ErrorResponse, type SettingsResponse } from '@wesang/shared'
import type { AccessVariables } from './access.ts'

export const settings = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

export async function readSettings(db: D1Database) {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  return settingsFromRows(results)
}

settings.get('/', async (c) => c.json<SettingsResponse>({ settings: await readSettings(c.env.DB) }))

/** Body: the full settings object. */
settings.put('/', async (c) => {
  const result = validateSettings(await c.req.json().catch(() => null))
  if (!result.ok) return c.json<ErrorResponse>({ error: 'Invalid input', fields: result.errors }, 422)

  const db = c.env.DB
  await db.batch(
    Object.entries(result.value).map(([key, value]) =>
      db
        .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
        .bind(key, JSON.stringify(value)),
    ),
  )
  console.log(JSON.stringify({ message: 'Settings updated', settings: result.value, by: c.get('email') }))
  return c.json<SettingsResponse>({ settings: await readSettings(db) })
})
