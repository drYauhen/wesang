import { Hono } from 'hono'
import { coversByName, fileRole, HOOK_KINDS_FILE, isVideoCoverName, isPackageFileName, linkPlatform, packageLinkChanges, parseHookKinds, settingsFromRows, validateSongPackage, type DriveFolderContents, type HookKind, type Post, type SongPackage, type SongPackageResponse, type DriveSongFolder, type DriveFolderCoversResponse, type DriveImage, type DriveVideo, type ErrorResponse, type SongVideo, type SongVideoCover, type SongVideosResponse } from '@wesang/shared'
import type { AccessVariables } from '../access.ts'
import { addLinkPost, changeLinkPost, songLinkPosts } from '../posts.ts'
import { childByName, DriveError, DriveNotConfiguredError, driveStream, driveThumbnail, folderCoverFiles, fileText, folderImages, folderInfo, folderTextFiles, folderVideos, rootFolders } from './google-drive.ts'

// A song's videos on Drive: the folder it is bound to and the files confirmed
// from it. Binding is always explicit (PUT with the checked file ids).

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

interface VideoRow {
  file_id: string
  name: string
  path: string
  mime_type: string
  size_bytes: number | null
  duration_ms: number | null
  width: number | null
  height: number | null
  md5: string | null
  modified_time: string | null
  confirmed_at: string
}

interface CoverRow {
  video_file_id: string
  file_id: string
  name: string
  path: string
  mime_type: string
  size_bytes: number | null
  width: number | null
  height: number | null
  modified_time: string | null
  confirmed_at: string
}

const fail = (status: 404 | 409 | 412 | 422 | 502, error: string) => Response.json({ error } satisfies ErrorResponse, { status })

const driveFail = (error: unknown) =>
  fail(error instanceof DriveNotConfiguredError ? 412 : 502, error instanceof Error ? error.message : String(error))

export async function rootId(db: D1Database) {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  return settingsFromRows(results).driveRootFolder
}

const stored = (row: VideoRow): DriveVideo & { confirmedAt: string } => ({
  fileId: row.file_id,
  name: row.name,
  path: row.path,
  mimeType: row.mime_type,
  sizeBytes: row.size_bytes,
  durationSeconds: row.duration_ms === null ? null : row.duration_ms / 1000,
  width: row.width,
  height: row.height,
  md5: row.md5,
  modifiedTime: row.modified_time,
  confirmedAt: row.confirmed_at,
})

const storedCover = (row: CoverRow): DriveImage & { confirmedAt: string } => ({
  fileId: row.file_id,
  name: row.name,
  path: row.path,
  mimeType: row.mime_type,
  sizeBytes: row.size_bytes,
  width: row.width,
  height: row.height,
  modifiedTime: row.modified_time,
  confirmedAt: row.confirmed_at,
})

export const driveSongs = new Hono<AdminEnv>()

/** Drive thumbnails are asked at 2× the largest `Thumbnail` (48 px). */
const THUMBNAIL_SIZE = 96

/** The root's folders, each with the song bound to it (one folder per song). */
driveSongs.get('/drive/song-folders', async (c) => {
  const root = await rootId(c.env.DB)
  if (!root) return fail(412, 'Set the Google Drive root folder in Settings first.')
  try {
    const { folders } = await rootFolders(c.env, root)
    const { results } = await c.env.DB.prepare('SELECT id, title, drive_folder_id FROM items WHERE drive_folder_id IS NOT NULL').all<{
      id: string
      title: string
      drive_folder_id: string
    }>()
    const bound = new Map(results.map((row) => [row.drive_folder_id, row]))
    return c.json<{ folders: DriveSongFolder[] }>({
      folders: folders.map((folder) => ({ ...folder, itemId: bound.get(folder.id)?.id ?? null, itemTitle: bound.get(folder.id)?.title ?? null })),
    })
  } catch (error) {
    return driveFail(error)
  }
})

/** The covers of the root's folders not bound to a song yet (the bound ones show the song's own small cover). */
driveSongs.get('/drive/song-folders/covers', async (c) => {
  const root = await rootId(c.env.DB)
  if (!root) return fail(412, 'Set the Google Drive root folder in Settings first.')
  try {
    const [{ folders }, { results }] = await Promise.all([
      rootFolders(c.env, root),
      c.env.DB.prepare('SELECT drive_folder_id FROM items WHERE drive_folder_id IS NOT NULL').all<{ drive_folder_id: string }>(),
    ])
    const bound = new Set(results.map((row) => row.drive_folder_id))
    const covers = await folderCoverFiles(
      c.env,
      folders.filter((folder) => !bound.has(folder.id)).map((folder) => folder.id),
      (name) => fileRole(name)?.toLowerCase() === 'cover',
    )
    return c.json<DriveFolderCoversResponse>({ covers: Object.fromEntries(covers) })
  } catch (error) {
    return driveFail(error)
  }
})

/** Drive's small picture of an image (a folder's cover in the New song list); `?v=` (its modifiedTime) makes the URL change with the file. */
driveSongs.get('/drive/thumbnails/:fileId', async (c) => {
  try {
    const thumbnail = await driveThumbnail(c.env, c.req.param('fileId'), THUMBNAIL_SIZE)
    if (!thumbnail) return fail(404, 'Google Drive has no thumbnail for this file (yet).')
    // Private (the admin only); a new version of the file comes with a new ?v=.
    thumbnail.headers.set('cache-control', 'private, max-age=604800, immutable')
    return thumbnail
  } catch (error) {
    return driveFail(error)
  }
})

/** The videos and video covers of a folder of the root, live (for the binding dialog). */
driveSongs.get('/drive/folders/:folderId/videos', async (c) => {
  const root = await rootId(c.env.DB)
  if (!root) return fail(412, 'Set the Google Drive root folder in Settings first.')
  try {
    const folder = await folderInfo(c.env, c.req.param('folderId'))
    if (!folder.parents.includes(root)) return fail(422, 'Choose a folder directly inside the root folder.')
    const [videos, covers] = await Promise.all([folderVideos(c.env, folder.id), folderVideoCovers(c.env, folder.id)])
    return c.json<{ videos: DriveVideo[]; covers: DriveImage[] }>({ videos, covers })
  } catch (error) {
    return driveFail(error)
  }
})

/** The song's folder and confirmed videos with their covers, compared with Drive now (missing, changed). */
driveSongs.get('/items/:id/videos', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const item = await db.prepare(`SELECT drive_folder_id, drive_folder_name FROM items WHERE id = ? AND kind = 'song'`).bind(id).first<{
    drive_folder_id: string | null
    drive_folder_name: string | null
  }>()
  if (!item) return fail(404, 'No such song.')
  const [{ results }, { results: coverRows }] = await Promise.all([
    db.prepare('SELECT * FROM song_videos WHERE item_id = ? ORDER BY path, name').bind(id).all<VideoRow>(),
    db.prepare('SELECT * FROM song_video_covers WHERE item_id = ? ORDER BY path, name').bind(id).all<CoverRow>(),
  ])
  const folder = item.drive_folder_id ? { id: item.drive_folder_id, name: item.drive_folder_name ?? '' } : null
  if (!folder) return c.json<SongVideosResponse>({ folder: null, videos: [], driveError: null })

  let live: Map<string, DriveVideo> | null = null
  let liveCovers: Map<string, DriveImage> | null = null
  let driveError: string | null = null
  try {
    const [info, list, coverList] = await Promise.all([
      folderInfo(c.env, folder.id),
      folderVideos(c.env, folder.id),
      coverRows.length > 0 ? folderVideoCovers(c.env, folder.id) : Promise.resolve([]),
    ])
    live = new Map(list.map((video) => [video.fileId, video]))
    liveCovers = new Map(coverList.map((cover) => [cover.fileId, cover]))
    // The folder is bound by id: a rename on Drive only changes the name shown.
    if (info.name !== folder.name) {
      folder.name = info.name
      await db.prepare('UPDATE items SET drive_folder_name = ? WHERE id = ?').bind(info.name, id).run()
    }
  } catch (error) {
    driveError = error instanceof Error ? error.message : String(error)
  }
  const coversOf = (videoFileId: string): SongVideoCover[] =>
    coverRows
      .filter((row) => row.video_file_id === videoFileId)
      .map((row) => {
        const now = liveCovers?.get(row.file_id)
        return now ? { ...now, confirmedAt: row.confirmed_at, missing: false } : { ...storedCover(row), missing: liveCovers !== null }
      })
  const videos: SongVideo[] = results.map((row) => {
    const own = stored(row)
    const now = live?.get(row.file_id)
    const covers = coversOf(row.file_id)
    // The current facts when Drive answered; a renamed file keeps its binding.
    return now
      ? { ...now, confirmedAt: own.confirmedAt, covers, missing: false, changed: Boolean(own.md5 && now.md5 && own.md5 !== now.md5) }
      : { ...own, covers, missing: live !== null, changed: false }
  })
  // Keep the stored facts current (the relay checks ranges against the stored size), except md5:
  // it stays the one confirmed, to tell a replaced file.
  const current = results.flatMap((row) => {
    const now = live?.get(row.file_id)
    return now && (now.name !== row.name || now.path !== row.path || now.sizeBytes !== row.size_bytes || now.modifiedTime !== row.modified_time) ? [now] : []
  })
  if (current.length > 0) {
    await db.batch(
      current.map((video) =>
        db
          .prepare(
            `UPDATE song_videos SET name = ?, path = ?, mime_type = ?, size_bytes = ?, duration_ms = ?, width = ?, height = ?, modified_time = ?
             WHERE item_id = ? AND file_id = ?`,
          )
          .bind(
            video.name,
            video.path,
            video.mimeType,
            video.sizeBytes,
            video.durationSeconds === null ? null : Math.round(video.durationSeconds * 1000),
            video.width,
            video.height,
            video.modifiedTime,
            id,
            video.fileId,
          ),
      ),
    )
  }
  const currentCovers = coverRows.flatMap((row) => {
    const now = liveCovers?.get(row.file_id)
    return now && (now.name !== row.name || now.path !== row.path || now.sizeBytes !== row.size_bytes || now.modifiedTime !== row.modified_time) ? [now] : []
  })
  if (currentCovers.length > 0) {
    await db.batch(
      currentCovers.map((cover) =>
        db
          .prepare(`UPDATE song_video_covers SET name = ?, path = ?, mime_type = ?, size_bytes = ?, width = ?, height = ?, modified_time = ? WHERE item_id = ? AND file_id = ?`)
          .bind(cover.name, cover.path, cover.mimeType, cover.sizeBytes, cover.width, cover.height, cover.modifiedTime, id, cover.fileId),
      ),
    )
  }
  return c.json<SongVideosResponse>({ folder, videos, driveError })
})

/** Video file id → the ids of its covers (pictures of the folder whose role is `CoverVideo`). */
export type VideoCoverIds = Record<string, string[]>

/**
 * Binds the song to a folder of the root and exactly these of its videos (the files dialog's confirm; New song from a
 * folder, here and in the agents' tool, with all of them), and, when `covers` is given, exactly these covers of each
 * (a video kept keeps its covers without it; an unbound video's go with it). Drive errors are thrown.
 */
export async function bindSongVideos(
  env: Env,
  id: string,
  folderId: string,
  fileIds: string[],
  by: string,
  covers?: VideoCoverIds,
): Promise<{ ok: true; folder: { id: string; name: string }; videos: number } | { ok: false; status: 404 | 409 | 412 | 422; error: string }> {
  const db = env.DB
  if (!(await db.prepare(`SELECT 1 FROM items WHERE id = ? AND kind = 'song'`).bind(id).first())) return { ok: false, status: 404, error: 'No such song.' }
  const root = await rootId(db)
  if (!root) return { ok: false, status: 412, error: 'Set the Google Drive root folder in Settings first.' }
  const folder = await folderInfo(env, folderId)
  if (!folder.parents.includes(root)) return { ok: false, status: 422, error: 'Choose a folder directly inside the root folder.' }
  const other = await db.prepare('SELECT title FROM items WHERE drive_folder_id = ? AND id != ?').bind(folder.id, id).first<{ title: string }>()
  if (other) return { ok: false, status: 409, error: `This folder belongs to “${other.title}”.` }
  const wanted = new Set(fileIds)
  const asked = Object.values(covers ?? {}).flat()
  const [videos, pictures] = await Promise.all([folderVideos(env, folder.id), asked.length > 0 ? folderVideoCovers(env, folder.id) : Promise.resolve([])])
  const chosen = videos.filter((video) => wanted.has(video.fileId))
  if (chosen.length !== wanted.size) return { ok: false, status: 422, error: 'Some of the chosen files are not videos of this folder (any more). Reload the list.' }
  if (Object.keys(covers ?? {}).some((video) => !wanted.has(video))) return { ok: false, status: 422, error: 'A cover belongs to a video: check the video too.' }
  const byId = new Map(pictures.map((picture) => [picture.fileId, picture]))
  if (asked.some((cover) => !byId.has(cover))) return { ok: false, status: 422, error: 'Some of the chosen pictures are not video covers of this folder (any more). Reload the list.' }

  await db.batch([
    db.prepare('UPDATE items SET drive_folder_id = ?, drive_folder_name = ?, updated_at = ' + NOW + ' WHERE id = ?').bind(folder.id, folder.name, id),
    // Only the chosen files stay (their covers with them); the ones kept keep their confirmation date.
    db.prepare(`DELETE FROM song_video_covers WHERE item_id = ? AND video_file_id NOT IN (SELECT value FROM json_each(?))`).bind(id, JSON.stringify([...wanted])),
    db
      .prepare(`DELETE FROM song_videos WHERE item_id = ? AND file_id NOT IN (SELECT value FROM json_each(?))`)
      .bind(id, JSON.stringify([...wanted])),
    ...chosen.map((video) =>
      db
        .prepare(
          `INSERT INTO song_videos (id, item_id, file_id, name, path, mime_type, size_bytes, duration_ms, width, height, md5, modified_time)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (item_id, file_id) DO UPDATE SET name = excluded.name, path = excluded.path, mime_type = excluded.mime_type,
             size_bytes = excluded.size_bytes, duration_ms = excluded.duration_ms, width = excluded.width, height = excluded.height,
             md5 = excluded.md5, modified_time = excluded.modified_time`,
        )
        .bind(
          crypto.randomUUID(),
          id,
          video.fileId,
          video.name,
          video.path,
          video.mimeType,
          video.sizeBytes,
          video.durationSeconds === null ? null : Math.round(video.durationSeconds * 1000),
          video.width,
          video.height,
          video.md5,
          video.modifiedTime,
        ),
    ),
    ...(covers ? coverStatements(db, id, Object.fromEntries(chosen.map((video) => [video.fileId, (covers[video.fileId] ?? []).map((cover) => byId.get(cover)!)]))) : []),
  ])
  console.log(JSON.stringify({ message: 'Song videos bound', item: id, folder: folder.id, files: chosen.length, covers: covers ? asked.length : 'kept', by }))
  return { ok: true, folder: { id: folder.id, name: folder.name }, videos: chosen.length }
}

/** Exactly these covers of each video bound (the ones kept keep their confirmation date). */
function coverStatements(db: D1Database, id: string, covers: Record<string, DriveImage[]>) {
  const pairs = Object.entries(covers).flatMap(([video, pictures]) => pictures.map((picture) => ({ video, picture })))
  return [
    db
      .prepare(`DELETE FROM song_video_covers WHERE item_id = ? AND (video_file_id || '/' || file_id) NOT IN (SELECT value FROM json_each(?))`)
      .bind(id, JSON.stringify(pairs.map(({ video, picture }) => `${video}/${picture.fileId}`))),
    ...pairs.map(({ video, picture }) =>
      db
        .prepare(
          `INSERT INTO song_video_covers (id, item_id, video_file_id, file_id, name, path, mime_type, size_bytes, width, height, modified_time)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (item_id, video_file_id, file_id) DO UPDATE SET name = excluded.name, path = excluded.path, mime_type = excluded.mime_type,
             size_bytes = excluded.size_bytes, width = excluded.width, height = excluded.height, modified_time = excluded.modified_time`,
        )
        .bind(crypto.randomUUID(), id, video, picture.fileId, picture.name, picture.path, picture.mimeType, picture.sizeBytes, picture.width, picture.height, picture.modifiedTime),
    ),
  ]
}

/**
 * The covers of the song's bound videos, as their names say (`coversByName`: `[CoverVideo, Teaser, 9x16]` → the
 * `[Video, Teaser, 9x16]` video), the videos left as they are (an agent's bind_video_covers): what each video has now,
 * and the folder's covers named for none of them.
 */
export async function bindVideoCoversByName(
  env: Env,
  id: string,
  by: string,
): Promise<{ videos: Array<{ video: string; covers: DriveImage[] }>; unmatched: DriveImage[] } | string> {
  const db = env.DB
  const item = await db.prepare(`SELECT title, drive_folder_id FROM items WHERE id = ? AND kind = 'song'`).bind(id).first<{ title: string; drive_folder_id: string | null }>()
  if (!item) return 'No such song.'
  if (!item.drive_folder_id) return `"${item.title}" has no Drive folder: bind it in the app first (We Sang tab → Videos → Bind a Drive folder…).`
  const [pictures, { results: videos }] = await Promise.all([
    folderVideoCovers(env, item.drive_folder_id),
    db.prepare('SELECT file_id AS fileId, name FROM song_videos WHERE item_id = ? ORDER BY path, name').bind(id).all<{ fileId: string; name: string }>(),
  ])
  if (videos.length === 0) return `"${item.title}" has no videos bound: a cover belongs to a video, so bind the videos first.`
  const named = coversByName(videos, pictures)
  const byId = new Map(pictures.map((picture) => [picture.fileId, picture]))
  const covers = Object.fromEntries(Object.entries(named).map(([video, ids]) => [video, ids.map((cover) => byId.get(cover)!)]))
  await db.batch(coverStatements(db, id, covers))
  const used = new Set(Object.values(named).flat())
  console.log(JSON.stringify({ message: 'Video covers bound by name', item: id, covers: used.size, by }))
  return { videos: videos.map((video) => ({ video: video.name, covers: covers[video.fileId] ?? [] })), unmatched: pictures.filter((picture) => !used.has(picture.fileId)) }
}

const isIds = (value: unknown): value is string[] => Array.isArray(value) && value.every((file) => typeof file === 'string')
const isCoverIds = (value: unknown): value is VideoCoverIds =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every(isIds)

/** Body: { folderId, fileIds, covers? } (covers: video file id → cover file ids). Binds the song to the folder and exactly these files (the confirm of the dialog). */
driveSongs.put('/items/:id/videos', async (c) => {
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { folderId?: unknown; fileIds?: unknown; covers?: unknown }
  if (typeof body.folderId !== 'string' || !isIds(body.fileIds) || (body.covers !== undefined && !isCoverIds(body.covers))) {
    return fail(422, 'Expected { folderId, fileIds, covers? }.')
  }
  try {
    const result = await bindSongVideos(c.env, c.req.param('id'), body.folderId, body.fileIds, c.get('email'), body.covers)
    return result.ok ? c.json({ ok: true }) : fail(result.status, result.error)
  } catch (error) {
    if (error instanceof DriveError || error instanceof DriveNotConfiguredError) return driveFail(error)
    throw error
  }
})

/** A bound video for the admin's player (byte ranges, so seeking works). Only files bound to this song. */
driveSongs.on(['GET', 'HEAD'], '/items/:id/videos/:fileId/stream', async (c) => {
  const { id, fileId } = c.req.param()
  const bound = await c.env.DB.prepare('SELECT 1 FROM song_videos WHERE item_id = ? AND file_id = ?').bind(id, fileId).first()
  if (!bound) return fail(404, 'Not a video of this song.')
  try {
    return await driveStream(c.env, fileId, c.req.header('range') ?? null, c.req.method === 'HEAD' ? 'HEAD' : 'GET')
  } catch (error) {
    return driveFail(error)
  }
})

/** Unbinds the song from its folder and all its videos (with their covers). */
driveSongs.delete('/items/:id/videos', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  await db.batch([
    db.prepare('DELETE FROM song_videos WHERE item_id = ?').bind(id),
    db.prepare('DELETE FROM song_video_covers WHERE item_id = ?').bind(id),
    db.prepare(`UPDATE items SET drive_folder_id = NULL, drive_folder_name = NULL, updated_at = ${NOW} WHERE id = ?`).bind(id),
  ])
  return c.body(null, 204)
})

/** The library's service folder in the root (the dictionaries the app reads). */
export const SERVICE_FOLDER = '_WeSang'

/** The hook kinds of the library (`_WeSang/hook-kinds.json`): kinds, or why they could not be read. No file = no kinds yet. */
export async function readHookKinds(env: Env): Promise<{ kinds: HookKind[] | null; error?: string }> {
  const root = await rootId(env.DB)
  if (!root) return { kinds: null, error: 'Set the Google Drive root folder in Settings first.' }
  try {
    const service = await childByName(env, root, SERVICE_FOLDER, true)
    const file = service && (await childByName(env, service.id, HOOK_KINDS_FILE))
    if (!file) return { kinds: [] }
    const parsed = parseHookKinds(JSON.parse(await fileText(env, file.id)))
    if (!parsed.ok) return { kinds: null, error: `${SERVICE_FOLDER}/${HOOK_KINDS_FILE}: ${Object.entries(parsed.errors).map(([path, message]) => `${path} ${message}`).join('; ')}` }
    return { kinds: parsed.kinds }
  } catch (error) {
    if (error instanceof DriveError) throw error
    return { kinds: null, error: `${SERVICE_FOLDER}/${HOOK_KINDS_FILE}: ${error instanceof Error ? error.message : String(error)}` }
  }
}

/**
 * The song package (`<song>.json`) at the top of a song folder, parsed and checked. With `checkKinds`, its hooks
 * against the library's hook kinds too (three more Drive calls; New song from a folder skips it — its budget of calls
 * goes to the videos).
 */
export async function readPackage(env: Env, folder: { id: string; name: string }, checkKinds = false): Promise<SongPackageResponse> {
  const dictionary = checkKinds ? await readHookKinds(env) : { kinds: null }
  const kindInfo = { hookKinds: dictionary.kinds, ...(dictionary.error ? { hookKindsError: dictionary.error } : {}) }
  const candidates = (await folderTextFiles(env, folder.id)).filter((file) => isPackageFileName(file.name))
  // More than one: the one named after the folder, else the newest.
  const file = candidates.find((candidate) => candidate.name === `${folder.name}.json`) ?? candidates.sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime))[0]
  if (!file) return { folder, file: null, package: null, errors: null, ...kindInfo }
  const meta = { id: file.id, name: file.name, modifiedTime: file.modifiedTime }
  let raw: unknown
  try {
    raw = JSON.parse(await fileText(env, file.id))
  } catch (error) {
    if (error instanceof DriveError) throw error
    return { folder, file: meta, package: null, errors: { '': `Not valid JSON: ${error instanceof Error ? error.message : String(error)}` }, ...kindInfo }
  }
  const result = validateSongPackage(raw, dictionary.kinds?.map((kind) => kind.id))
  return result.ok
    ? { folder, file: meta, package: result.value, errors: null, ...kindInfo }
    : { folder, file: meta, package: null, errors: result.errors as Record<string, string>, ...kindInfo }
}

/** The pictures of a song folder whose role is `Cover` ("Off Duty [Cover].jpg"), by name. */
export const folderCovers = async (env: Env, folderId: string) => (await folderPictures(env, folderId)).covers

/** The pictures of a song folder whose role is `CoverVideo` ("Off Duty [CoverVideo, 9x16].jpg"), by name. */
export const folderVideoCovers = async (env: Env, folderId: string) => (await folderPictures(env, folderId)).videoCovers

/** A song folder's song covers and video covers, from one reading of its pictures. */
export async function folderPictures(env: Env, folderId: string): Promise<{ covers: DriveImage[]; videoCovers: DriveImage[] }> {
  const images = await folderImages(env, folderId)
  return { covers: images.filter((image) => fileRole(image.name)?.toLowerCase() === 'cover'), videoCovers: images.filter((image) => isVideoCoverName(image.name)) }
}

/** The package's submission day kept on the song when it says another (it is a fact, not a text to load: no button). */
export async function keepSubmittedOn(db: D1Database, itemId: string, pkg: SongPackage, current: string | null) {
  const day = pkg.release?.submittedOn ?? null
  if (day === null || day === current) return
  await db.prepare(`UPDATE items SET release_submitted_on = ?, updated_at = ${NOW} WHERE id = ?`).bind(day, itemId).run()
  console.log(JSON.stringify({ message: 'Release submission day taken from the package', item: itemId, day }))
}

/**
 * The song's package (its bound folder's), with its links against the song's. Whenever the app reads it, it keeps
 * its submission day (release.submittedOn).
 */
export async function songPackage(env: Env, itemId: string): Promise<SongPackageResponse | null> {
  const item = await env.DB.prepare(`SELECT drive_folder_id, drive_folder_name, release_submitted_on FROM items WHERE id = ? AND kind = 'song'`)
    .bind(itemId)
    .first<{ drive_folder_id: string | null; drive_folder_name: string | null; release_submitted_on: string | null }>()
  if (!item) return null
  if (!item.drive_folder_id) return { folder: null, file: null, package: null, errors: null, hookKinds: null }
  const read = await readPackage(env, { id: item.drive_folder_id, name: item.drive_folder_name ?? '' }, true)
  if (!read.package) return read
  await keepSubmittedOn(env.DB, itemId, read.package, item.release_submitted_on)
  const own = (await songLinkPosts(env.DB, itemId)).flatMap((post) => (post.remoteUrl ? [{ platform: post.platform, url: post.remoteUrl }] : []))
  return { ...read, links: packageLinkChanges(read.package.links, own) }
}

const SUBMISSIONS_PER_PASS = 10

/**
 * Once a day (cron): the packages of the songs with no submission day and not in any store yet (a new release), for
 * their release.submittedOn — so a day written by an agent needs no button. Older songs fall back to the stores' date.
 */
export async function readSubmissionDays(env: Env): Promise<void> {
  const { results } = await env.DB.prepare(
    `SELECT id, drive_folder_id, drive_folder_name FROM items
     WHERE kind = 'song' AND drive_folder_id IS NOT NULL AND release_submitted_on IS NULL
       AND NOT EXISTS (SELECT 1 FROM json_each(COALESCE(json_extract(release_check, '$.stores'), '[]')) WHERE json_extract(value, '$.found') = 1)
     ORDER BY created_at DESC LIMIT ?`,
  )
    .bind(SUBMISSIONS_PER_PASS)
    .all<{ id: string; drive_folder_id: string; drive_folder_name: string | null }>()
  let found = 0
  for (const row of results) {
    const read = await readPackage(env, { id: row.drive_folder_id, name: row.drive_folder_name ?? '' })
    if (read.package?.release?.submittedOn) found++
    if (read.package) await keepSubmittedOn(env.DB, row.id, read.package, null)
  }
  console.log(JSON.stringify({ message: 'Release submission days read', songs: results.length, found }))
}

/** The song package (`<song>.json`) in the song's bound folder, parsed and checked. */
driveSongs.get('/items/:id/package', async (c) => {
  try {
    const read = await songPackage(c.env, c.req.param('id'))
    return read ? c.json<SongPackageResponse>(read) : fail(404, 'No such song.')
  } catch (error) {
    return driveFail(error)
  }
})

/**
 * The package's links into the song, read again from Drive here (so `source` = package means it): a new one is added,
 * a changed one replaced only when its platform is in `replace`; none removed. `by`: who, when the link does not say.
 * The route below and the agents' tool (mcp.ts, which never replaces: that stays Eugene's choice).
 */
export async function applyPackageLinks(
  env: Env,
  id: string,
  replace: string[],
  by: string,
): Promise<{ ok: true; posts: Post[]; changed: string[] } | { ok: false; status: 404 | 422; error: string }> {
  const read = await songPackage(env, id)
  if (!read) return { ok: false, status: 404, error: 'No such song.' }
  if (!read.package) return { ok: false, status: 422, error: read.errors ? `${read.file?.name ?? 'The package'} cannot be used.` : 'The song has no package.' }
  const db = env.DB
  const own = await songLinkPosts(db, id)
  const posts: Post[] = []
  const changed: string[] = []
  for (const change of read.links ?? []) {
    const spec = linkPlatform(change.platform)
    const link = read.package.links?.find((candidate) => candidate.platform === change.platform)
    if (!spec || !change.url || !link) continue
    const addedBy = link.addedBy ?? read.package.updatedBy ?? by
    if (change.change === 'new') posts.push(await addLinkPost(db, id, spec, change.url, 'package', addedBy))
    const post = own.find((candidate) => candidate.platform === change.platform)
    if (change.change === 'changed' && post) {
      if (replace.includes(change.platform)) posts.push(await changeLinkPost(db, post, change.url, 'package', addedBy))
      else changed.push(change.platform)
    }
  }
  console.log(JSON.stringify({ message: 'Package links applied', item: id, posts: posts.map((post) => post.platform), by }))
  return { ok: true, posts, changed }
}

/** Body: { replace: [platform…] }. See applyPackageLinks. */
driveSongs.post('/items/:id/package-links', async (c) => {
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { replace?: unknown }
  const replace = Array.isArray(body.replace) ? body.replace.filter((platform): platform is string => typeof platform === 'string') : []
  try {
    const result = await applyPackageLinks(c.env, c.req.param('id'), replace, c.get('email'))
    return result.ok ? c.json<{ posts: Post[] }>({ posts: result.posts }) : fail(result.status, result.error)
  } catch (error) {
    return driveFail(error)
  }
})

/** All a new song can take from a folder of the root: its package, videos and covers (New song → From a Drive folder). */
driveSongs.get('/drive/folders/:folderId/contents', async (c) => {
  const root = await rootId(c.env.DB)
  if (!root) return fail(412, 'Set the Google Drive root folder in Settings first.')
  try {
    const info = await folderInfo(c.env, c.req.param('folderId'))
    if (!info.parents.includes(root)) return fail(422, 'Choose a folder directly inside the root folder.')
    const folder = { id: info.id, name: info.name }
    const [bound, pkg, videos, pictures] = await Promise.all([
      c.env.DB.prepare('SELECT id, title FROM items WHERE drive_folder_id = ?').bind(folder.id).first<{ id: string; title: string }>(),
      readPackage(c.env, folder),
      folderVideos(c.env, folder.id),
      folderPictures(c.env, folder.id),
    ])
    return c.json<DriveFolderContents>({ folder, itemId: bound?.id ?? null, itemTitle: bound?.title ?? null, package: pkg, videos, ...pictures })
  } catch (error) {
    return driveFail(error)
  }
})

/** A cover picture of the song's bound folder, for the browser to bring to the stored size and upload. */
driveSongs.get('/items/:id/drive-cover/:fileId', async (c) => {
  const { id, fileId } = c.req.param()
  const item = await c.env.DB.prepare(`SELECT drive_folder_id FROM items WHERE id = ? AND kind = 'song'`).bind(id).first<{ drive_folder_id: string | null }>()
  if (!item?.drive_folder_id) return fail(404, 'The song has no Drive folder.')
  try {
    if (!(await folderCovers(c.env, item.drive_folder_id)).some((cover) => cover.fileId === fileId)) return fail(404, 'Not a cover of this song’s folder.')
    return await driveStream(c.env, fileId, null, 'GET')
  } catch (error) {
    return driveFail(error)
  }
})

/** The library's hook kinds, for the song form and the posts' hook choice. */
driveSongs.get('/drive/hook-kinds', async (c) => {
  try {
    return c.json(await readHookKinds(c.env))
  } catch (error) {
    return driveFail(error)
  }
})
