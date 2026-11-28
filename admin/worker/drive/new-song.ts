import { coversByName, folderProfile, profileIdOf, songSlug, validateItemInput, type DriveImage, type DriveVideo, type Post, type SongPackageResponse } from '@wesang/shared'
import { shrinkCoverBytes, storeCover } from '../covers.ts'
import { createItem } from '../items.ts'
import { driveStream, folderVideos, rootFolders } from './google-drive.ts'
import { applyPackageLinks, bindSongVideos, folderCovers, folderPictures, keepSubmittedOn, readPackage, rootId } from './songs.ts'

// New song from a Drive folder on the server, for the agents (MCP: check_song_folder, create_song_from_folder): what
// New song → From a Drive folder does in the browser (admin/src/songFromFolder.ts) — the song, hidden, from its
// package; bound to the folder with all its videos; its [Cover] as the cover; the package's links in. Nothing is
// published. The report says what the folder has and what good practice still wants (workflow.md → A song's folder
// ready), so an agent can tell Eugene before creating.

const COVER_MIN = 1024

export interface SongFolderReport {
  folder: { id: string; name: string }
  /** Already a song in the app (bound to this folder, or one with the same title). */
  inApp: { id: string; title: string; bound: boolean } | null
  package: { file: string | null; errors: Record<string, string> | null }
  /** The song's title as it would be created. */
  title: string
  has: {
    description: boolean
    tags: number
    hooks: number
    language: string | null
    videos: string[]
    cover: string | null
    /** Video covers (`[CoverVideo, 9x16]`): optional; each bound to the videos its name is for (notes: one for none). */
    videoCovers: string[]
    submittedOn: string | null
    links: string[]
  }
  /** The package's profile (none = the default): what `missing` expects follows it. */
  profile: string
  /** Good practice not met yet: not required, but worth finishing before the song is created. */
  missing: string[]
  /** Choices the app would make without asking (several covers or videos, a small cover). */
  notes: string[]
}

interface Folder {
  report: SongFolderReport
  read: SongPackageResponse
  videos: DriveVideo[]
  covers: DriveImage[]
  videoCovers: DriveImage[]
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

/** The root's folder by its name (exact, else as a page name would spell it), with what it holds. */
async function inspect(env: Env, name: string): Promise<Folder | string> {
  const root = await rootId(env.DB)
  if (!root) return 'The app has no Google Drive root folder (Settings → Google Drive).'
  const { folders } = await rootFolders(env, root)
  const slug = songSlug(name)
  const found = folders.find((folder) => folder.name === name) ?? folders.find((folder) => slug !== '' && songSlug(folder.name) === slug)
  if (!found) return `No song folder "${name}" in the media library's root.`
  const folder = { id: found.id, name: found.name }

  const [read, videos, { covers, videoCovers }, { results: songs }] = await Promise.all([
    readPackage(env, folder, true),
    folderVideos(env, folder.id),
    folderPictures(env, folder.id),
    env.DB.prepare(`SELECT id, title, drive_folder_id FROM items WHERE kind = 'song'`).all<{ id: string; title: string; drive_folder_id: string | null }>(),
  ])
  const pkg = read.package
  const title = pkg?.song.title ?? folder.name
  const bound = songs.find((song) => song.drive_folder_id === folder.id)
  const same = songs.find((song) => songSlug(song.title) === songSlug(title))
  const inApp = bound ? { id: bound.id, title: bound.title, bound: true } : same ? { id: same.id, title: same.title, bound: false } : null

  const cover = covers[0] ?? null
  // What the folder's profile expects (a video folder: no release, no song cover); an unknown id is the package's error.
  const profile = folderProfile(pkg?.song.profile)
  const wantsRelease = profile?.release !== 'never'
  const coverRule = profile?.cover ?? 'expected'
  const missing: string[] = []
  const notes: string[] = []
  if (!read.file) missing.push(`no package (${folder.name}.json): the title would be the folder's name, nothing else filled`)
  if (pkg) {
    if (!pkg.song.description?.trim()) missing.push('no description in the package')
    if (!pkg.song.tags?.length) missing.push('no tags in the package')
    if (!pkg.song.hooks?.length) missing.push('no hooks in the package (optional: titles go without one)')
    if (wantsRelease && !pkg.release?.submittedOn) missing.push('no release.submittedOn (write it once the release is submitted to DistroKid)')
  }
  if (videos.length === 0) missing.push('no video in the folder')
  if (coverRule === 'expected' && !cover) missing.push(`no cover (a picture named "${folder.name} [Cover]…")`)
  if (coverRule === 'thumb' && !cover) missing.push(`no thumbnail (desirable, not required: a square picture of at least ${COVER_MIN} px named "${folder.name} [Cover, Thumb]…", so the folder is easy to tell apart in the app)`)
  if (covers.length > 1) notes.push(`${plural(covers.length, 'cover')}: "${cover?.name}" would be taken (${covers.map((image) => image.name).join(', ')})`)
  if (coverRule === 'none' && cover) notes.push(`profile ${profile?.id} needs no song cover, but "${cover.name}" would be taken as the song's cover (rename it with _ to leave it out)`)
  if (coverRule !== 'none' && cover?.width && cover.height && (cover.width !== cover.height || cover.width < COVER_MIN)) notes.push(`the cover is ${cover.width} × ${cover.height}: not a square of at least ${COVER_MIN} px`)
  const named = coversByName(videos, videoCovers)
  const used = new Set(Object.values(named).flat())
  const orphans = videoCovers.filter((image) => !used.has(image.fileId))
  if (orphans.length > 0) notes.push(`${plural(orphans.length, 'video cover')} named for no video, not bound (${orphans.map((image) => image.name).join(', ')}): a cover belongs to a video ([CoverVideo, 9x16] → any 9x16 video; [CoverVideo, Teaser, 9x16] → [Video, Teaser, 9x16])`)
  if (videos.length > 1) notes.push(`${plural(videos.length, 'video')} would all be bound (${videos.map((video) => video.name).join(', ')}); one not for publishing is unchecked in Edit files…`)

  return {
    read,
    videos,
    covers,
    videoCovers,
    report: {
      folder,
      inApp,
      package: { file: read.file?.name ?? null, errors: read.errors },
      title,
      profile: profileIdOf(pkg?.song.profile),
      has: {
        description: Boolean(pkg?.song.description?.trim()),
        tags: pkg?.song.tags?.length ?? 0,
        hooks: pkg?.song.hooks?.length ?? 0,
        language: pkg?.song.language ?? null,
        videos: videos.map((video) => video.name),
        cover: cover?.name ?? null,
        videoCovers: videoCovers.map((image) => image.name),
        submittedOn: pkg?.release?.submittedOn ?? null,
        links: (pkg?.links ?? []).map((link) => link.platform),
      },
      missing,
      notes,
    },
  }
}

/** What the folder would give a new song, and what good practice still wants. Reads only. */
export async function songFolderReport(env: Env, name: string): Promise<SongFolderReport | string> {
  const found = await inspect(env, name)
  return typeof found === 'string' ? found : found.report
}

/** The picture from Drive as the song's cover, brought to the stored size (the old cover's files go). */
async function takeCover(env: Env, id: string, cover: DriveImage) {
  const res = await driveStream(env, cover.fileId, null, 'GET')
  if (!res.ok) throw new Error(`Drive answered ${res.status}`)
  const stored = await storeCover(env, id, await shrinkCoverBytes(env, new Uint8Array(await res.arrayBuffer())))
  if (!stored.ok) throw new Error(stored.error)
}

export interface TakenCover {
  file: string
  /** The cover before and after, as stored (null: none). */
  before: { width: number | null; height: number | null } | null
  after: { width: number | null; height: number | null }
  notes: string[]
}

/**
 * An existing song's cover from its bound folder's `[Cover]` (an agent's take_cover, on Eugene's request): replaces the
 * cover there is. `file`: which one when the folder has several (its name), else the first.
 */
export async function coverFromFolder(env: Env, id: string, file: string | null): Promise<TakenCover | string> {
  const row = await env.DB.prepare(`SELECT title, drive_folder_id, thumbnail_key, cover_width, cover_height FROM items WHERE id = ? AND kind = 'song'`)
    .bind(id)
    .first<{ title: string; drive_folder_id: string | null; thumbnail_key: string | null; cover_width: number | null; cover_height: number | null }>()
  if (!row) return 'No such song.'
  if (!row.drive_folder_id) return `"${row.title}" has no Drive folder: bind it in the app first (We Sang tab → Videos → Bind a Drive folder…).`
  const covers = await folderCovers(env, row.drive_folder_id)
  if (covers.length === 0) return `"${row.title}"'s folder has no cover (a picture named "<song> [Cover]…" in Image/).`
  const cover = file ? covers.find((image) => image.name === file) : covers[0]
  if (!cover) return `No cover "${file}" in the folder. Covers: ${covers.map((image) => image.name).join(', ')}.`
  const notes: string[] = []
  if (!file && covers.length > 1) notes.push(`${plural(covers.length, 'cover')} in the folder, "${cover.name}" taken (${covers.map((image) => image.name).join(', ')}); name another with file`)
  if (cover.width && cover.height && (cover.width !== cover.height || cover.width < COVER_MIN)) notes.push(`the cover is ${cover.width} × ${cover.height}: not a square of at least ${COVER_MIN} px`)
  await takeCover(env, id, cover)
  const after = await env.DB.prepare('SELECT cover_width, cover_height FROM items WHERE id = ?').bind(id).first<{ cover_width: number | null; cover_height: number | null }>()
  return {
    file: cover.name,
    before: row.thumbnail_key ? { width: row.cover_width, height: row.cover_height } : null,
    after: { width: after?.cover_width ?? null, height: after?.cover_height ?? null },
    notes,
  }
}

export interface CreatedSong {
  song: { id: string; title: string }
  report: SongFolderReport
  /** What was filled: the package's fields, the videos, the cover, the links. */
  filled: string[]
  /** A step that failed after the song existed (the song stays; the step is for the admin). */
  failed: string[]
  /** The package's links taken in (their pages to read). */
  linkPosts: Post[]
}

/**
 * Creates the song (hidden from the site) from the folder. Refused when the folder is bound or a song has its title
 * (no duplicates), or when its package cannot be used (it must be fixed first, not dropped silently).
 */
export async function createSongFromFolder(env: Env, name: string, by: string): Promise<CreatedSong | string> {
  const found = await inspect(env, name)
  if (typeof found === 'string') return found
  const { report, read, videos, covers, videoCovers } = found
  if (report.inApp) {
    return report.inApp.bound
      ? `The folder "${report.folder.name}" is already the song "${report.inApp.title}" in the app.`
      : `The app already has a song "${report.inApp.title}" (not bound to this folder). Bind it in the app (Edit files…), do not create a second one.`
  }
  if (read.errors) return `${read.file?.name ?? 'The package'} cannot be used: ${Object.entries(read.errors).map(([path, error]) => `${path || '(file)'}: ${error}`).join('; ')}. Fix it first.`

  const song = read.package?.song
  const input = validateItemInput({
    kind: 'song',
    isPublished: false,
    title: report.title,
    description: song?.description ?? null,
    publishedAt: null,
    tags: song?.tags ?? [],
    links: [],
    language: song?.language ?? null,
    audioLanguage: song?.audioLanguage ?? null,
    hooks: song?.hooks ?? [],
    videoTexts: read.package?.videoTexts ?? [],
    comments: song?.comments ?? [],
    profile: song?.profile ?? null,
  })
  if (!input.ok) return `The package's song does not fit the app: ${Object.entries(input.errors).map(([path, error]) => `${path}: ${error}`).join('; ')}.`

  const id = await createItem(env.DB, input.value)
  console.log(JSON.stringify({ message: 'Item created from a Drive folder', id, folder: report.folder.name, by }))
  const filled: string[] = []
  const failed: string[] = []
  if (song) filled.push(['title', song.description && 'description', song.tags?.length && plural(song.tags.length, 'tag'), song.hooks?.length && plural(song.hooks.length, 'hook'), song.comments?.length && plural(song.comments.length, 'comment')].filter(Boolean).join(', '))
  if (read.package) await keepSubmittedOn(env.DB, id, read.package, null)
  if (read.package?.release?.submittedOn) filled.push(`submitted on ${read.package.release.submittedOn}`)

  const step = async (what: string, run: () => Promise<string | null>) => {
    try {
      const done = await run()
      if (done) filled.push(done)
    } catch (error) {
      failed.push(`${what}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  await step('binding the folder', async () => {
    const covers = coversByName(videos, videoCovers)
    const bound = await bindSongVideos(env, id, report.folder.id, videos.map((video) => video.fileId), by, covers)
    if (!bound.ok) throw new Error(bound.error)
    const count = new Set(Object.values(covers).flat()).size
    return `folder bound${videos.length > 0 ? ` with ${plural(videos.length, 'video')}` : ' (no videos yet)'}${count > 0 ? `, ${plural(count, 'video cover')} with their videos` : ''}`
  })

  const cover = covers[0]
  if (cover) {
    await step('the cover', async () => {
      await takeCover(env, id, cover)
      return `cover from "${cover.name}"`
    })
  }

  let linkPosts: Post[] = []
  if (read.package?.links?.length) {
    await step('the package links', async () => {
      const applied = await applyPackageLinks(env, id, [], by)
      if (!applied.ok) throw new Error(applied.error)
      linkPosts = applied.posts
      return applied.posts.length > 0 ? `links: ${applied.posts.map((post) => post.platform).join(', ')}` : null
    })
  }

  return { song: { id, title: report.title }, report, filled, failed, linkPosts }
}
