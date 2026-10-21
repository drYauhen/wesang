// Uploads a file to a Google resumable upload session URL straight from the
// browser, with progress and resume after network errors.

const MAX_RETRIES = 5
/** The session itself is gone or refused: resuming cannot help. */
const FATAL = new Set([401, 403, 404, 410])

interface Done {
  /** The created resource (for YouTube: the video, with its id). */
  body: { id?: string }
}

function put(url: string, blob: Blob, headers: Record<string, string>, onProgress: (sent: number) => void) {
  return new Promise<{ status: number; text: string; range: string | null }>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value)
    xhr.upload.onprogress = (event) => onProgress(event.loaded)
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText, range: xhr.getResponseHeader('range') })
    xhr.onerror = () => reject(new Error('Network error'))
    xhr.send(blob)
  })
}

/** Asks the session how many bytes it already has. */
async function committedBytes(url: string, size: number): Promise<number | Done> {
  const res = await fetch(url, { method: 'PUT', headers: { 'content-range': `bytes */${size}` } })
  if (res.status === 200 || res.status === 201) return { body: await res.json() }
  if (res.status !== 308) throw new Error(`Upload session lost (HTTP ${res.status}).`)
  const range = res.headers.get('range') // "bytes=0-12345"
  const last = range ? Number(range.split('-')[1]) : -1
  return last + 1
}

export async function resumableUpload(url: string, file: File, onProgress: (fraction: number) => void): Promise<Done> {
  let offset = 0
  for (let attempt = 0; ; attempt++) {
    try {
      const blob = offset === 0 ? file : file.slice(offset)
      const headers: Record<string, string> = { 'content-type': file.type || 'application/octet-stream' }
      if (offset > 0) headers['content-range'] = `bytes ${offset}-${file.size - 1}/${file.size}`
      const res = await put(url, blob, headers, (sent) => onProgress((offset + sent) / file.size))
      if (res.status === 200 || res.status === 201) return { body: JSON.parse(res.text) as Done['body'] }
      if (FATAL.has(res.status)) {
        const message = (JSON.parse(res.text || '{}') as { error?: { message?: string } }).error?.message
        throw Object.assign(new Error(message ?? `Upload refused (HTTP ${res.status}).`), { fatal: true })
      }
      // Anything else (308 incomplete, 5xx, a 4xx after the browser replayed the
      // request from byte 0 on its own): ask the session how far it got and resume.
    } catch (error) {
      if ((error as { fatal?: boolean }).fatal || attempt >= MAX_RETRIES) throw error
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(16_000, 1000 * 2 ** attempt)))
    const state = await committedBytes(url, file.size)
    if (typeof state !== 'number') return state
    offset = state
  }
}
