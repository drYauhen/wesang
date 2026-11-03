import { createMiddleware } from 'hono/factory'
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose'
import type { ErrorResponse } from '@wesang/shared'

export interface AccessVariables {
  /** Email of the signed-in admin. */
  email: string
}

export interface AgentVariables {
  /** Who calls: the admin's email, or `service-token:<client id>` for an agent. */
  caller: string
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

/** The verified Access JWT's payload, or null (no token, no config, a bad token). */
async function accessPayload(token: string | undefined, env: Env): Promise<JWTPayload | null> {
  const { ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUD: audience } = env
  if (!token || !teamDomain || !audience) return null
  try {
    return (await jwtVerify(token, keySet(teamDomain), { issuer: teamDomain, audience })).payload
  } catch (error) {
    console.warn(JSON.stringify({ message: 'Access JWT rejected', error: String(error) }))
    return null
  }
}

const list = (value: string | undefined) => (value ?? '').split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean)

/**
 * Second line of defence behind Cloudflare Access: verifies the Access JWT
 * (signature, issuer, audience) and the email allowlist. Fails closed.
 * Local dev only: DEV_ADMIN_EMAIL (from .dev.vars) is honoured on localhost.
 */
export const requireAdmin = createMiddleware<{ Bindings: Env; Variables: AccessVariables }>(async (c, next) => {
  // Only set via .dev.vars; typed optional so the code does not depend on that file existing.
  const devEmail = (c.env as { DEV_ADMIN_EMAIL?: string }).DEV_ADMIN_EMAIL
  if (devEmail && isLocalRequest(c.req.url)) {
    c.set('email', devEmail)
    return next()
  }

  const payload = await accessPayload(c.req.header('cf-access-jwt-assertion'), c.env)
  const email = typeof payload?.email === 'string' ? payload.email.toLowerCase() : ''
  if (!email || !list(c.env.ADMIN_EMAILS).includes(email)) return c.json<ErrorResponse>({ error: 'Unauthorized' }, 401)
  c.set('email', email)
  return next()
})

/**
 * For the agents' endpoint (/mcp) only: the admin, or an Access service token whose client id is in
 * ADMIN_SERVICE_TOKENS (a secret; Access checked the token's secret before the request got here, and its JWT carries
 * the client id as `common_name`). A service token is let in nowhere else. Fails closed.
 */
export const requireAgent = createMiddleware<{ Bindings: Env; Variables: AgentVariables }>(async (c, next) => {
  const env = c.env as Env & { DEV_ADMIN_EMAIL?: string; ADMIN_SERVICE_TOKENS?: string }
  if (env.DEV_ADMIN_EMAIL && isLocalRequest(c.req.url)) {
    c.set('caller', env.DEV_ADMIN_EMAIL)
    return next()
  }

  const payload = await accessPayload(c.req.header('cf-access-jwt-assertion'), c.env)
  const email = typeof payload?.email === 'string' ? payload.email.toLowerCase() : ''
  const clientId = typeof payload?.common_name === 'string' ? payload.common_name.toLowerCase() : ''
  if (email && list(env.ADMIN_EMAILS).includes(email)) c.set('caller', email)
  else if (clientId && list(env.ADMIN_SERVICE_TOKENS).includes(clientId)) c.set('caller', `service-token:${clientId}`)
  else return c.json<ErrorResponse>({ error: 'Unauthorized' }, 401)
  return next()
})
