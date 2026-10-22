// Sends a file in chunks through the admin Worker's relay (TikTok), with progress
// and a few retries per chunk.

const MAX_RETRIES = 3

export interface ChunkPlan {
  /** Relay endpoint of the admin Worker. */
  relayUrl: string
  /** Platform upload URL the relay forwards to. */
  uploadUrl: string
  chunkSize: number
  chunkCount: number
}

function put(url: string, blob: Blob, headers: Record<string, string>, onProgress: (sent: number) => void) {
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value)
    xhr.upload.onprogress = (event) => onProgress(event.loaded)
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText })
    xhr.onerror = () => reject(new Error('Network error'))
    xhr.send(blob)
  })
}

export async function chunkedUpload(plan: ChunkPlan, file: File, onProgress: (fraction: number) => void) {
  for (let index = 0; index < plan.chunkCount; index++) {
    const start = index * plan.chunkSize
    // The remainder rides with the last chunk.
    const end = index === plan.chunkCount - 1 ? file.size : start + plan.chunkSize
    const headers = {
      'content-type': file.type || 'video/mp4',
      'content-range': `bytes ${start}-${end - 1}/${file.size}`,
      'x-upload-url': plan.uploadUrl,
    }
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await put(plan.relayUrl, file.slice(start, end), headers, (sent) => onProgress((start + sent) / file.size))
        if (res.status === 200 || res.status === 201 || res.status === 206) break
        if (res.status < 500 || attempt >= MAX_RETRIES) throw Object.assign(new Error(res.text.slice(0, 300) || `Upload refused (HTTP ${res.status}).`), { fatal: true })
      } catch (error) {
        if ((error as { fatal?: boolean }).fatal || attempt >= MAX_RETRIES) throw error
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt))
    }
  }
  onProgress(1)
}
