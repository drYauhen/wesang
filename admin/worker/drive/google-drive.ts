import type { DriveImage, DriveVideo } from '@wesang/shared'

// Google Drive as the songs' video source, read through a service account that
// Eugene shares only the root folder with (Viewer): the admin sees that folder
// and nothing else of the Drive. Key: the GOOGLE_DRIVE_SERVICE_ACCOUNT secret
// (the service account's JSON key). Scope: drive.readonly — except one write: `_WeSang/songs.json`, the one file
// Eugene shared with it as Editor (`updateFileText`, scope drive; tested 2026-11-02). A service account has no
// storage of its own, so it can update that file but not create one.

const SCOPE = 'https://www.googleapis.com/auth/drive.readonly'
const WRITE_SCOPE = 'https://www.googleapis.com/auth/drive'
const API = 'https://www.googleapis.com/drive/v3'

export class DriveNotConfiguredError extends Error {}
export class DriveError extends Error {}

interface ServiceAccount {
  client_email: string
  private_key: string
}

export function serviceAccount(env: Env): ServiceAccount | null {
  const raw = (env as { GOOGLE_DRIVE_SERVICE_ACCOUNT?: string }).GOOGLE_DRIVE_SERVICE_ACCOUNT
  if (!raw) return null
  try {
    const key = JSON.parse(raw) as Partial<ServiceAccount>
    return key.client_email && key.private_key ? { client_email: key.client_email, private_key: key.private_key } : null
  } catch {
    return null
  }
}

const base64url = (bytes: Uint8Array | string) =>
  btoa(typeof bytes === 'string' ? bytes : String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

/** "-----BEGIN PRIVATE KEY-----…" → the PKCS#8 bytes. */
function pemToDer(pem: string): Uint8Array {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  return Uint8Array.from(atob(body), (char) => char.charCodeAt(0))
}

/** Google's answers worth asking again (Drive's "Unknown Error." is a 500): its guidance is to retry with a growing pause. */
const TRANSIENT = new Set([429, 500, 502, 503, 504])
const RETRY_PAUSES_MS = [500, 1500]

/**
 * `fetch` to Google, asked again up to twice on a transient answer or a network failure (with a short, jittered
 * pause): parallel calls (an agent's tools run at once) sometimes get one. A request body must be re-sendable (a
 * string or a form), as all of ours are.
 */
async function googleFetch(url: string, init: RequestInit = {}): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const pause = RETRY_PAUSES_MS[attempt]
    try {
      const res = await fetch(url, init)
      if (!TRANSIENT.has(res.status) || pause === undefined) return res
      await res.body?.cancel()
    } catch (error) {
      if (pause === undefined) throw error
    }
    await new Promise((resolve) => setTimeout(resolve, pause * (0.75 + Math.random() / 2)))
  }
}

/** A short-lived access token: a JWT signed with the service account's key, exchanged at Google (OAuth 2.0 JWT bearer). */
async function accessToken(env: Env, scope = SCOPE): Promise<string> {
  const account = serviceAccount(env)
  if (!account) throw new DriveNotConfiguredError('Add the GOOGLE_DRIVE_SERVICE_ACCOUNT secret (the service account JSON key) to the admin Worker.')
  const now = Math.floor(Date.now() / 1000)
  const unsigned = `${base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64url(
    JSON.stringify({ iss: account.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  )}`
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(account.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)))
  const res = await googleFetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${base64url(signature)}` }),
  })
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; error_description?: string; error?: string }
  if (!res.ok || !data.access_token) throw new DriveError(`Google refused the service account: ${data.error_description ?? data.error ?? `HTTP ${res.status}`}`)
  return data.access_token
}

async function driveGet<T>(token: string, path: string, params: Record<string, string>): Promise<T> {
  const res = await googleFetch(`${API}/${path}?${new URLSearchParams({ supportsAllDrives: 'true', ...params })}`, { headers: { authorization: `Bearer ${token}` } })
  if (res.status === 404) throw new DriveError('Not found, or not shared with the service account.')
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } }
  if (!res.ok) throw new DriveError(`Google Drive: ${data.error?.message ?? `HTTP ${res.status}`}`)
  return data
}

export interface DriveFolder {
  id: string
  name: string
  modifiedTime: string
}

const FOLDER = 'application/vnd.google-apps.folder'

/**
 * Names starting with `_` or `.` are not ours to read: a service folder
 * (`_WeSang`), something parked or temporary, the system's own files. Skipped
 * everywhere — song folders, their subfolders, their files.
 */
const isIgnored = (name: string) => name.startsWith('_') || name.startsWith('.')

/** The root folder and its direct subfolders (the songs' folders). */
export async function rootFolders(env: Env, rootId: string): Promise<{ root: { id: string; name: string }; folders: DriveFolder[] }> {
  const token = await accessToken(env)
  const root = await driveGet<{ id: string; name: string; mimeType: string }>(token, `files/${encodeURIComponent(rootId)}`, { fields: 'id,name,mimeType' })
  if (root.mimeType !== FOLDER) throw new DriveError(`“${root.name}” is a file, not a folder.`)
  const folders: DriveFolder[] = []
  let pageToken: string | undefined
  do {
    const page = await driveGet<{ files?: DriveFolder[]; nextPageToken?: string }>(token, 'files', {
      q: `'${rootId}' in parents and mimeType = '${FOLDER}' and trashed = false`,
      fields: 'nextPageToken,files(id,name,modifiedTime)',
      orderBy: 'name',
      pageSize: '1000',
      includeItemsFromAllDrives: 'true',
      ...(pageToken ? { pageToken } : {}),
    })
    folders.push(...(page.files ?? []).filter((folder) => !isIgnored(folder.name)))
    pageToken = page.nextPageToken
  } while (pageToken)
  return { root, folders }
}

interface DriveFileRow {
  id: string
  name: string
  mimeType: string
  size?: string
  md5Checksum?: string
  modifiedTime?: string
  videoMediaMetadata?: { width?: number; height?: number; durationMillis?: string }
}

/** A folder's name and parents (to check it belongs to the root). */
export async function folderInfo(env: Env, folderId: string): Promise<{ id: string; name: string; parents: string[] }> {
  const token = await accessToken(env)
  const folder = await driveGet<{ id: string; name: string; mimeType: string; parents?: string[] }>(token, `files/${encodeURIComponent(folderId)}`, {
    fields: 'id,name,mimeType,parents',
  })
  if (folder.mimeType !== FOLDER) throw new DriveError(`“${folder.name}” is not a folder.`)
  return { id: folder.id, name: folder.name, parents: folder.parents ?? [] }
}

/**
 * The video files of a folder and its subfolders (breadth first). Bounded so a
 * deep tree stays within the Workers subrequest limit (50 per request).
 */
export async function folderVideos(env: Env, folderId: string, limits = { depth: 4, listings: 40 }): Promise<DriveVideo[]> {
  const token = await accessToken(env)
  const videos: DriveVideo[] = []
  const queue: Array<{ id: string; path: string; depth: number }> = [{ id: folderId, path: '', depth: 0 }]
  let listings = 0
  while (queue.length > 0 && listings < limits.listings) {
    const { id, path, depth } = queue.shift()!
    let pageToken: string | undefined
    do {
      listings++
      const page = await driveGet<{ files?: DriveFileRow[]; nextPageToken?: string }>(token, 'files', {
        q: `'${id}' in parents and trashed = false and (mimeType = '${FOLDER}' or mimeType contains 'video/')`,
        fields: 'nextPageToken,files(id,name,mimeType,size,md5Checksum,modifiedTime,videoMediaMetadata(width,height,durationMillis))',
        orderBy: 'name',
        pageSize: '1000',
        includeItemsFromAllDrives: 'true',
        ...(pageToken ? { pageToken } : {}),
      })
      for (const file of page.files ?? []) {
        if (isIgnored(file.name)) continue
        if (file.mimeType === FOLDER) {
          if (depth < limits.depth) queue.push({ id: file.id, path: path ? `${path}/${file.name}` : file.name, depth: depth + 1 })
          continue
        }
        const meta = file.videoMediaMetadata
        videos.push({
          fileId: file.id,
          name: file.name,
          path,
          mimeType: file.mimeType,
          sizeBytes: file.size ? Number(file.size) : null,
          durationSeconds: meta?.durationMillis ? Math.round(Number(meta.durationMillis) / 100) / 10 : null,
          width: meta?.width ?? null,
          height: meta?.height ?? null,
          md5: file.md5Checksum ?? null,
          modifiedTime: file.modifiedTime ?? null,
        })
      }
      pageToken = page.nextPageToken
    } while (pageToken && listings < limits.listings)
  }
  return videos
}

/** The pictures of a folder and its subfolders (breadth first, like `folderVideos`), with their pixel size. */
export async function folderImages(env: Env, folderId: string, limits = { depth: 2, listings: 10 }): Promise<DriveImage[]> {
  const token = await accessToken(env)
  const images: DriveImage[] = []
  const queue: Array<{ id: string; path: string; depth: number }> = [{ id: folderId, path: '', depth: 0 }]
  let listings = 0
  while (queue.length > 0 && listings < limits.listings) {
    const { id, path, depth } = queue.shift()!
    listings++
    const page = await driveGet<{ files?: Array<DriveFileRow & { imageMediaMetadata?: { width?: number; height?: number } }> }>(token, 'files', {
      q: `'${id}' in parents and trashed = false and (mimeType = '${FOLDER}' or mimeType contains 'image/')`,
      fields: 'files(id,name,mimeType,size,modifiedTime,imageMediaMetadata(width,height))',
      orderBy: 'name',
      pageSize: '1000',
      includeItemsFromAllDrives: 'true',
    })
    for (const file of page.files ?? []) {
      if (isIgnored(file.name)) continue
      if (file.mimeType === FOLDER) {
        if (depth < limits.depth) queue.push({ id: file.id, path: path ? `${path}/${file.name}` : file.name, depth: depth + 1 })
        continue
      }
      images.push({
        fileId: file.id,
        name: file.name,
        path,
        mimeType: file.mimeType,
        sizeBytes: file.size ? Number(file.size) : null,
        width: file.imageMediaMetadata?.width ?? null,
        height: file.imageMediaMetadata?.height ?? null,
        modifiedTime: file.modifiedTime ?? null,
      })
    }
  }
  return images
}

/** Bytes start…end-1 of a Drive file, as a stream of known length (for passing on to an upload). */
export async function driveRange(env: Env, fileId: string, start: number, end: number): Promise<ReadableStream<Uint8Array>> {
  const token = await accessToken(env)
  const res = await googleFetch(`${API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, {
    headers: { authorization: `Bearer ${token}`, range: `bytes=${start}-${end - 1}` },
  })
  if (res.status !== 206 && res.status !== 200) throw new DriveError(`Google Drive refused the download (HTTP ${res.status}).`)
  if (!res.body) throw new DriveError('Google Drive sent no data.')
  // A fixed length, so the next hop gets Content-Length instead of a chunked body.
  const { readable, writable } = new FixedLengthStream(end - start)
  void res.body.pipeTo(writable).catch(() => undefined)
  return readable
}

/**
 * A Drive file as an HTTP response for a <video> element: the browser's Range
 * header goes to Drive, the answer (206 with Content-Range, or 200) comes back
 * as it is, streamed — seeking works and only the watched part is moved.
 */
export async function driveStream(env: Env, fileId: string, range: string | null, method: 'GET' | 'HEAD'): Promise<Response> {
  const token = await accessToken(env)
  const res = await googleFetch(`${API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(range ? { range } : {}) },
  })
  if (!res.ok && res.status !== 206) throw new DriveError(`Google Drive refused the file (HTTP ${res.status}).`)
  const headers = new Headers()
  for (const name of ['content-type', 'content-length', 'content-range', 'last-modified', 'etag']) {
    const value = res.headers.get(name)
    if (value) headers.set(name, value)
  }
  headers.set('accept-ranges', 'bytes')
  // Private: the admin only, never kept by a shared cache.
  headers.set('cache-control', 'private, max-age=300')
  return new Response(method === 'HEAD' ? null : res.body, { status: res.status, headers })
}

/** Text files at the top of a folder (no subfolders): name, id, size, modified. */
export async function folderTextFiles(env: Env, folderId: string): Promise<Array<{ id: string; name: string; size: number; modifiedTime: string }>> {
  const token = await accessToken(env)
  const data = await driveGet<{ files?: Array<{ id: string; name: string; size?: string; modifiedTime: string; mimeType: string }> }>(token, 'files', {
    q: `'${folderId}' in parents and trashed = false and mimeType != '${FOLDER}'`,
    fields: 'files(id,name,size,modifiedTime,mimeType)',
    pageSize: '200',
    includeItemsFromAllDrives: 'true',
  })
  return (data.files ?? [])
    .filter((file) => !isIgnored(file.name) && !file.mimeType.startsWith('video/') && !file.mimeType.startsWith('audio/') && !file.mimeType.startsWith('application/vnd.google-apps'))
    .map((file) => ({ id: file.id, name: file.name, size: Number(file.size ?? 0), modifiedTime: file.modifiedTime }))
}

/** A small file's content as text (refused above `maxBytes`). */
export async function fileText(env: Env, fileId: string, maxBytes = 256 * 1024): Promise<string> {
  const token = await accessToken(env)
  const res = await googleFetch(`${API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, { headers: { authorization: `Bearer ${token}` } })
  if (!res.ok) throw new DriveError(`Google Drive: HTTP ${res.status} reading the file.`)
  if (Number(res.headers.get('content-length') ?? 0) > maxBytes) throw new DriveError('The file is too large for a song package.')
  return res.text()
}

/** Replaces a text file's content in place (it keeps its id); the file must be one the service account may edit. */
export async function updateFileText(env: Env, fileId: string, text: string, contentType = 'application/json'): Promise<void> {
  const token = await accessToken(env, WRITE_SCOPE)
  const res = await googleFetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&supportsAllDrives=true&fields=id`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${token}`, 'content-type': contentType },
    body: text,
  })
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } }
    throw new DriveError(`Google Drive refused the write: ${data.error?.message ?? `HTTP ${res.status}`}`)
  }
}

/** A file or folder of a folder by its exact name (the first, if several); null = none. Names starting with `_` are found too. */
export async function childByName(env: Env, parentId: string, name: string, folder = false): Promise<{ id: string; name: string } | null> {
  const token = await accessToken(env)
  const quoted = name.replaceAll('\\', '\\\\').replaceAll("'", "\\'")
  const data = await driveGet<{ files?: Array<{ id: string; name: string }> }>(token, 'files', {
    q: `'${parentId}' in parents and name = '${quoted}' and trashed = false and mimeType ${folder ? '=' : '!='} '${FOLDER}'`,
    fields: 'files(id,name)',
    pageSize: '1',
    includeItemsFromAllDrives: 'true',
  })
  return data.files?.[0] ?? null
}

/** Parents per listing: Drive takes `'a' in parents or 'b' in parents …` in one query; kept short so the URL stays small. */
const PARENTS_PER_QUERY = 40

/**
 * The cover of each of these song folders (`isCover` on the file name), found level by level with one listing for
 * many folders at once — the song folder, its subfolders, theirs (depth 2, like `folderImages`); the shallowest
 * first, then by name (what a new song from the folder takes). A few listings for the whole root, not one per folder.
 */
export async function folderCoverFiles(
  env: Env,
  folderIds: string[],
  isCover: (name: string) => boolean,
  depth = 2,
): Promise<Map<string, { fileId: string; modifiedTime: string }>> {
  const token = await accessToken(env)
  const covers = new Map<string, { fileId: string; modifiedTime: string }>()
  // A folder to list → the song folder it belongs to.
  let level = new Map(folderIds.map((id) => [id, id]))
  for (let current = 0; current <= depth && level.size > 0; current++) {
    const next = new Map<string, string>()
    const found: Array<{ song: string; id: string; name: string; modifiedTime: string }> = []
    const ids = [...level.keys()]
    for (let start = 0; start < ids.length; start += PARENTS_PER_QUERY) {
      const parents = ids.slice(start, start + PARENTS_PER_QUERY).map((id) => `'${id}' in parents`).join(' or ')
      let pageToken: string | undefined
      do {
        const page = await driveGet<{ files?: Array<{ id: string; name: string; mimeType: string; parents?: string[]; modifiedTime: string }>; nextPageToken?: string }>(
          token,
          'files',
          {
            q: `(${parents}) and trashed = false and (mimeType = '${FOLDER}' or mimeType contains 'image/')`,
            fields: 'nextPageToken,files(id,name,mimeType,parents,modifiedTime)',
            pageSize: '1000',
            includeItemsFromAllDrives: 'true',
            ...(pageToken ? { pageToken } : {}),
          },
        )
        for (const file of page.files ?? []) {
          const song = file.parents?.map((parent) => level.get(parent)).find(Boolean)
          if (!song || isIgnored(file.name) || covers.has(song)) continue
          if (file.mimeType === FOLDER) next.set(file.id, song)
          else if (isCover(file.name)) found.push({ song, id: file.id, name: file.name, modifiedTime: file.modifiedTime })
        }
        pageToken = page.nextPageToken
      } while (pageToken)
    }
    found.sort((a, b) => a.name.localeCompare(b.name))
    for (const file of found) if (!covers.has(file.song)) covers.set(file.song, { fileId: file.id, modifiedTime: file.modifiedTime })
    // Folders whose cover is found are not looked into further.
    level = new Map([...next].filter(([, song]) => !covers.has(song)))
  }
  return covers
}

/**
 * Drive's own small picture of an image file (`thumbnailLink`, made by Drive; its `=s<px>` suffix sets the size),
 * fetched here: the link is short-lived and not meant for a browser (CORS). null = Drive has none (yet).
 */
export async function driveThumbnail(env: Env, fileId: string, size: number): Promise<Response | null> {
  const token = await accessToken(env)
  const file = await driveGet<{ mimeType: string; thumbnailLink?: string }>(token, `files/${encodeURIComponent(fileId)}`, { fields: 'mimeType,thumbnailLink' })
  if (!file.mimeType.startsWith('image/') || !file.thumbnailLink) return null
  const link = /=s\d+$/.test(file.thumbnailLink) ? file.thumbnailLink.replace(/=s\d+$/, `=s${size}`) : `${file.thumbnailLink}=s${size}`
  const res = await googleFetch(link, { headers: { authorization: `Bearer ${token}` } })
  if (!res.ok || !res.body) throw new DriveError(`Google Drive refused the thumbnail (HTTP ${res.status}).`)
  return new Response(res.body, { headers: { 'content-type': res.headers.get('content-type') ?? 'image/jpeg' } })
}
