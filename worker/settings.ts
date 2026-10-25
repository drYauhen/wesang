import { Hono } from 'hono'
import { publicSettings, settingsFromRows, type PublicSettingsResponse } from '@wesang/shared'

export const settings = new Hono<{ Bindings: Env }>()

settings.get('/', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  // Only what the site uses: templates, accounts and the Drive folder stay in the admin.
  return c.json<PublicSettingsResponse>({ settings: publicSettings(settingsFromRows(results)) })
})
