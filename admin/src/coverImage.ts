// The song cover's stored size: 1024 px is enough for the site on a retina screen
// and keeps a cover around 200–300 KB as JPEG. The stores give it at this size too.

export const COVER_SIZE = 1024

const QUALITY = 0.86

/** A file that is already small enough is kept as it is. */
const SMALL_BYTES = 400 * 1024

/**
 * A picked image brought to at most COVER_SIZE on its longer side, as JPEG. Kept as
 * it is when it already fits and is light, when it is a GIF (may be animated), or
 * when the browser cannot read it (the server then says what is wrong).
 */
export async function shrinkCover(file: File): Promise<File> {
  if (file.type === 'image/gif') return file
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return file
  }
  const scale = Math.min(1, COVER_SIZE / Math.max(bitmap.width, bitmap.height))
  if (scale === 1 && file.size <= SMALL_BYTES) {
    bitmap.close()
    return file
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')
  if (!context) return file
  // JPEG has no transparency: a transparent PNG gets a white background, not a black one.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
  if (!blob || blob.size >= file.size) return file
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
}

/** A store's cover URL at the cover's size (Apple: …/100x100bb.jpg, Deezer: …/250x250-000000-80-0-0.jpg). */
export const storeCoverAtSize = (url: string) =>
  url.replace(/\/\d+x\d+bb\./, `/${COVER_SIZE}x${COVER_SIZE}bb.`).replace(/\/\d+x\d+-/, `/${COVER_SIZE}x${COVER_SIZE}-`)
