import { Hono } from 'hono'
import type { ErrorResponse } from '@wesang/shared'
import { items } from './items.ts'
import { settings } from './settings.ts'
import { serveMedia } from './media.ts'

const app = new Hono<{ Bindings: Env }>()

app.route('/api/items', items)
app.route('/api/settings', settings)
app.get('/media/*', serveMedia)

app.notFound((c) => c.json<ErrorResponse>({ error: 'Not found' }, 404))

app.onError((error, c) => {
  console.error(JSON.stringify({ message: 'Unhandled error', path: c.req.path, error: String(error) }))
  return c.json<ErrorResponse>({ error: 'Internal error' }, 500)
})

export default app
