import { createMiddleware } from 'hono/factory'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { ErrorResponse } from '@wesang/shared'

export interface AccessVariables {
  /** Email of the signed-in admin. */
  email: string
}

// Key sets are cached per team domain (not request state; jose refreshes keys itself).
const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

function keySet(teamDomain: string) {
  let keys = keySets.get(teamDomain)
  if (!keys) {
    keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', teamDomain))
    keySets.set(teamDomain, keys)
  }
  return keys
}

function isLocalRequest(url: string) {
  const { hostname } = new URL(url)
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

/**
 * Second line of defence behind Cloudflare Access: verifies the Access JWT
 * (signature, issuer, audience) and the email allowlist. Fails closed.
 * Local dev only: DEV_ADMIN_EMAIL (from .dev.vars) is honoured on localhost.
 */
export const requireAdmin = createMiddleware<{ Bindings: Env; Variables: AccessVariables }>(async (c, next) => {
  const unauthorized = () => c.json<ErrorResponse>({ error: 'Unauthorized' }, 401)
  const allowed = c.env.ADMIN_EMAILS.split(',').map((email) => email.trim().toLowerCase())

  // Only set via .dev.vars; typed optional so the code does not depend on that file existing.
  const devEmail = (c.env as { DEV_ADMIN_EMAIL?: string }).DEV_ADMIN_EMAIL
  if (devEmail && isLocalRequest(c.req.url)) {
    c.set('email', devEmail)
    return next()
  }

  const token = c.req.header('cf-access-jwt-assertion')
  const { ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUD: audience } = c.env
  if (!token || !teamDomain || !audience) return unauthorized()

  try {
    const { payload } = await jwtVerify(token, keySet(teamDomain), { issuer: teamDomain, audience })
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : ''
    if (!allowed.includes(email)) return unauthorized()
    c.set('email', email)
  } catch (error) {
    console.warn(JSON.stringify({ message: 'Access JWT rejected', error: String(error) }))
    return unauthorized()
  }

  return next()
})
