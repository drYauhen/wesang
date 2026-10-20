import { Hono } from 'hono'
import type { ErrorResponse } from '@wesang/shared'
import { requireAdmin, type AccessVariables } from './access.ts'

const app = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

app.use('/api/*', requireAdmin)

app.get('/api/me', (c) => c.json({ email: c.get('email') }))

app.notFound((c) => c.json<ErrorResponse>({ error: 'Not found' }, 404))

app.onError((error, c) => {
  console.error(JSON.stringify({ message: 'Unhandled error', path: c.req.path, error: String(error) }))
  return c.json<ErrorResponse>({ error: 'Internal error' }, 500)
})

export default app
