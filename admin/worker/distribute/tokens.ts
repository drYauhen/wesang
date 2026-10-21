// Platform tokens are stored encrypted (AES-GCM, 256-bit key from the
// TOKEN_ENCRYPTION_KEY secret, base64). Stored form: base64(iv || ciphertext).

const encoder = new TextEncoder()
const decoder = new TextDecoder()

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0))

function secret(env: Env): string {
  const value = (env as { TOKEN_ENCRYPTION_KEY?: string }).TOKEN_ENCRYPTION_KEY
  if (!value) throw new Error('TOKEN_ENCRYPTION_KEY secret is missing on the admin Worker.')
  return value
}

async function key(env: Env, usage: 'encrypt' | 'decrypt') {
  return crypto.subtle.importKey('raw', fromBase64(secret(env)), 'AES-GCM', false, [usage])
}

export async function encryptJson(env: Env, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(env, 'encrypt'), encoder.encode(JSON.stringify(value)))
  const out = new Uint8Array(iv.length + data.byteLength)
  out.set(iv)
  out.set(new Uint8Array(data), iv.length)
  return toBase64(out)
}

export async function decryptJson<T>(env: Env, stored: string): Promise<T> {
  const bytes = fromBase64(stored)
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await key(env, 'decrypt'), bytes.slice(12))
  return JSON.parse(decoder.decode(data)) as T
}
