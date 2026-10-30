import { API_HEADERS, isSessionEnd, sessionEnded } from './session'

// Sends a file in chunks to the admin Worker (TikTok relay, R2 multipart for
// Instagram), with progress and a few retries per chunk.

const MAX_RETRIES = 3

export interface ChunkPlan {
  chunkSize: number
  chunkCount: number
  /** Where and how to send chunk `index` (bytes start…end-1). */
  request: (index: number, start: number, end: number) => { url: string; headers?: Record<string, string> }
}

function put(url: string, blob: Blob, headers: Record<string, string>, onProgress: (sent: number) => void) {
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    // Our API: Access answers 401 when the session is over (see session.ts).
    const all = url.startsWith('/api/') ? { ...API_HEADERS, ...headers } : headers
    for (const [name, value] of Object.entries(all)) xhr.setRequestHeader(name, value)
    xhr.upload.onprogress = (event) => onProgress(event.loaded)
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText })
    xhr.onerror = () => reject(new Error('Network error'))
    xhr.send(blob)
  })
}

/** `{ error }` from our Worker, or the platform's raw answer. */
function errorText(text: string) {
  try {
    return (JSON.parse(text) as { error?: string }).error ?? text.slice(0, 300)
  } catch {
    return text.slice(0, 300)
  }
}

/** Returns the response body of every chunk. */
export async function chunkedUpload(plan: ChunkPlan, file: File, onProgress: (fraction: number) => void): Promise<string[]> {
  const answers: string[] = []
  for (let index = 0; index < plan.chunkCount; index++) {
    const start = index * plan.chunkSize
    // The last chunk runs to the end (TikTok: the remainder rides with it).
    const end = index === plan.chunkCount - 1 ? file.size : start + plan.chunkSize
    const { url, headers = {} } = plan.request(index, start, end)
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await put(url, file.slice(start, end), headers, (sent) => onProgress((start + sent) / file.size))
        if (res.status >= 200 && res.status < 300) {
          answers.push(res.text)
          break
        }
        if (url.startsWith('/api/') && isSessionEnd(res.status)) {
          sessionEnded()
          throw Object.assign(new Error('Your session has ended: sign in again.'), { fatal: true })
        }
        if (res.status < 500 || attempt >= MAX_RETRIES) {
          const message = errorText(res.text)
          throw Object.assign(new Error(message || `Upload refused (HTTP ${res.status}).`), { fatal: true })
        }
      } catch (error) {
        if ((error as { fatal?: boolean }).fatal || attempt >= MAX_RETRIES) throw error
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt))
    }
  }
  onProgress(1)
  return answers
}
