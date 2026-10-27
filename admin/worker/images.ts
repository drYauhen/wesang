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

/** Hosts we import remote covers from (oEmbed / API thumbnails, store covers). Prevents fetching arbitrary URLs. */
const IMPORT_HOSTS = [
  /^i\.ytimg\.com$/,
  /^img\.youtube\.com$/,
  /(^|\.)tiktokcdn(-[a-z]+)?\.com$/,
  /^i\.vimeocdn\.com$/,
  // Instagram Reel thumbnails (Graph API thumbnail_url).
  /(^|\.)cdninstagram\.com$/,
  /(^|\.)fbcdn\.net$/,
  // Release covers from the stores (the song's Release block).
  /^cdn-images\.dzcdn\.net$/,
  /^is\d+-ssl\.mzstatic\.com$/,
]

export function isImportableImageUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && IMPORT_HOSTS.some((host) => host.test(url.hostname))
  } catch {
    return false
  }
}

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1]
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8)
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)

function jpegSize(b: Uint8Array) {
  let i = 2
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null
    const marker = b[i + 1]
    // SOF0–SOF15 carry the frame size (C4, C8, CC are other markers).
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { width: u16be(b, i + 7), height: u16be(b, i + 5) }
    }
    i += 2 + u16be(b, i + 2)
  }
  return null
}

function webpSize(b: Uint8Array) {
  const chunk = ascii(b, 12, 16)
  if (chunk === 'VP8 ') return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff }
  if (chunk === 'VP8L') {
    return {
      width: 1 + (((b[22] & 0x3f) << 8) | b[21]),
      height: 1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6)),
    }
  }
  if (chunk === 'VP8X') return { width: 1 + u24le(b, 24), height: 1 + u24le(b, 27) }
  return null
}

function avifSize(b: Uint8Array) {
  // 'ispe' boxes: size, 'ispe', version/flags, width, height. Grid tiles, thumbnails and
  // alpha planes have their own; the full image is the largest one.
  let best: { width: number; height: number } | null = null
  for (let i = 4; i + 16 < Math.min(b.length, 65536); i++) {
    if (b[i] !== 0x69 || ascii(b, i, i + 4) !== 'ispe') continue
    const size = { width: u32be(b, i + 8), height: u32be(b, i + 12) }
    if (!best || size.width * size.height > best.width * best.height) best = size
  }
  return best
}

/** Pixel size from the file header, or null if it cannot be read. */
export function imageSize(bytes: Uint8Array, type: string): { width: number; height: number } | null {
  const size =
    type === 'image/png'
      ? { width: u32be(bytes, 16), height: u32be(bytes, 20) }
      : type === 'image/gif'
        ? { width: u16le(bytes, 6), height: u16le(bytes, 8) }
        : type === 'image/jpeg'
          ? jpegSize(bytes)
          : type === 'image/webp'
            ? webpSize(bytes)
            : type === 'image/avif'
              ? avifSize(bytes)
              : null
  return size && size.width > 0 && size.height > 0 ? size : null
}

/** Hover preview videos browsers play everywhere: MP4 (not QuickTime) and WebM. */
export function detectVideo(b: Uint8Array): { type: string; ext: string } | { error: string } | null {
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { type: 'video/webm', ext: 'webm' }
  if (ascii(b, 4, 8) === 'ftyp') {
    if (ascii(b, 8, 12) === 'qt  ') return { error: 'QuickTime (.mov) does not play in every browser. Export as MP4 or WebM.' }
    return { type: 'video/mp4', ext: 'mp4' }
  }
  return null
}
