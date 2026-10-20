import { Hono } from 'hono'
import { settingsFromRows, type SettingsResponse } from '@wesang/shared'

export const settings = new Hono<{ Bindings: Env }>()

settings.get('/', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  return c.json<SettingsResponse>({ settings: settingsFromRows(results) })
})
