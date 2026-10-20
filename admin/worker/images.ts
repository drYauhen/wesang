// Image checks by content, not by the declared content type.

const SIGNATURES: Array<{ type: string; ext: string; test: (b: Uint8Array) => boolean }> = [
  { type: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: 'image/png', ext: 'png', test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { type: 'image/gif', ext: 'gif', test: (b) => ascii(b, 0, 4) === 'GIF8' },
  { type: 'image/webp', ext: 'webp', test: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP' },
  { type: 'image/avif', ext: 'avif', test: (b) => ascii(b, 4, 8) === 'ftyp' && ascii(b, 8, 12).startsWith('avi') },
]

function ascii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...bytes.subarray(start, end))
}

export function detectImage(bytes: Uint8Array): { type: string; ext: string } | null {
  return SIGNATURES.find((signature) => signature.test(bytes)) ?? null
}

/** Hosts we import remote covers from (oEmbed thumbnails). Prevents fetching arbitrary URLs. */
const IMPORT_HOSTS = [/^i\.ytimg\.com$/, /^img\.youtube\.com$/, /(^|\.)tiktokcdn(-[a-z]+)?\.com$/, /^i\.vimeocdn\.com$/]

export function isImportableImageUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && IMPORT_HOSTS.some((host) => host.test(url.hostname))
  } catch {
    return false
  }
}
