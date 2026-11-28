import { pageReading, profileIdOf, SONGS_REGISTRY_FILE, youtubeMusicTrackUrl, youtubeTrackUrl, type RegistryLink, type RegistryRelease, type ReleaseCheck, type ReleaseStore, type AttentionNotice, type SongsRegistry, type SongsRegistryResult } from '@wesang/shared'
import { childByName, fileText, updateFileText } from './google-drive.ts'
import { currentAttention } from '../attention.ts'
import { rootId, SERVICE_FOLDER } from './songs.ts'

// `_WeSang/songs.json`: what the app knows about every song — its release, where it is published and what it says
// there —, written by the app only and read by agents (so they need not search the web). The database is the main
// copy; this file is its picture for the library. The service account cannot create files (no storage of its own):
// Eugene made the file and shared it as Editor.

const NOTE =
  'Written by the We Sang app from its database; do not edit (it is overwritten). To add a link made outside the app, list it in the song package (links), or add a post on X or Kling with MCP add_post_link — see app/contract.md.'

interface SongRow {
  id: string
  title: string
  drive_folder_name: string | null
  is_published: number
  profile: string | null
  isrc: string | null
  upc: string | null
  release_check: string | null
  youtube_track: string | null
}

interface PostRow {
  item_id: string
  platform: string
  remote_url: string
  label: string
  visibility: string | null
  visibility_checked_at: string | null
  published_at: string | null
  title: string
  description: string
  tags: string
  hook: string | null
  options: string
  comment: string | null
  comment_at: string | null
}

/** The stores' answers made one: Apple's first (its copyright has the ℗ and the year), Deezer's for what Apple lacks. */
function release(song: SongRow): RegistryRelease | null {
  if (!song.isrc && !song.upc && !song.youtube_track) return null
  const check = song.release_check ? (JSON.parse(song.release_check) as ReleaseCheck) : null
  const found = (check?.stores ?? []).filter((store) => store.found)
  const order: ReleaseStore['store'][] = ['apple', 'deezer']
  found.sort((a, b) => order.indexOf(a.store) - order.indexOf(b.store))
  const first = <K extends keyof ReleaseStore>(key: K) => found.map((store) => store[key]).find((value) => value !== null && value !== undefined) ?? null
  return {
    isrc: song.isrc,
    upc: song.upc,
    copyright: first('copyright') as string | null,
    label: found.find((store) => store.store === 'deezer')?.copyright ?? null,
    releaseTitle: first('releaseTitle') as string | null,
    recordType: first('recordType') as string | null,
    releaseDate: first('releaseDate') as string | null,
    genre: first('genre') as string | null,
    durationMs: first('durationMs') as number | null,
    explicit: first('explicit') as boolean | null,
    stores: found.map((store) => ({ store: store.store, url: store.url, ...(store.firstSeenAt ? { firstSeenAt: store.firstSeenAt } : {}) })),
    checkedAt: check?.checkedAt ?? null,
    ...(song.youtube_track ? { youtube: youtubeTrackUrl(song.youtube_track), youtubeMusic: youtubeMusicTrackUrl(song.youtube_track) } : {}),
  }
}

function link(post: PostRow): RegistryLink {
  const tags = JSON.parse(post.tags) as string[]
  const reading = pageReading(JSON.parse(post.options) as Record<string, unknown>)
  return {
    platform: post.platform,
    url: post.remote_url,
    ...(post.label ? { label: post.label } : {}),
    ...(post.visibility ? { visibility: post.visibility } : {}),
    ...(post.visibility_checked_at ? { checkedAt: post.visibility_checked_at } : {}),
    ...(post.published_at ? { publishedAt: post.published_at } : {}),
    ...(post.title ? { title: post.title } : {}),
    ...(post.description ? { description: post.description } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    ...(post.comment ? { comment: post.comment } : {}),
    ...(post.comment_at ? { commentPostedAt: post.comment_at } : {}),
    ...(post.hook ? { hook: post.hook } : {}),
    ...(reading
      ? { page: { videoId: reading.videoId, bio: reading.bio, stores: reading.stores, ...(Object.keys(reading.storesSeen).length > 0 ? { storesSeen: reading.storesSeen } : {}), ...(reading.doubled.length > 0 ? { doubled: reading.doubled } : {}), readAt: reading.readAt } }
      : {}),
  }
}

const attentionOf = (notices: AttentionNotice[], songId: string) => {
  const own = notices.filter((notice) => notice.songId === songId).map((notice) => ({ kind: notice.kind, message: notice.message }))
  return own.length > 0 ? { attention: own } : {}
}

/** What the file says now, from the database. */
export async function songsRegistry(db: D1Database): Promise<SongsRegistry> {
  const [{ results: songs }, { results: posts }, { results: links }] = (await db.batch([
    db.prepare(`SELECT id, title, drive_folder_name, is_published, profile, isrc, upc, youtube_track, release_check FROM items WHERE kind = 'song' ORDER BY sort_order, created_at`),
    db.prepare(
      `SELECT item_id, platform, remote_url, label, visibility, visibility_checked_at, published_at, title, description, tags, hook, options, comment, comment_at
       FROM posts WHERE status = 'published' AND remote_url IS NOT NULL ORDER BY created_at`,
    ),
    db.prepare('SELECT item_id, platform, url FROM item_links ORDER BY sort_order'),
  ])) as [D1Result<SongRow>, D1Result<PostRow>, D1Result<{ item_id: string; platform: string; url: string }>]
  const notices = await currentAttention(db)
  return {
    version: 1,
    note: NOTE,
    updatedAt: new Date().toISOString(),
    songs: songs.map((song) => {
      const own = posts.filter((post) => post.item_id === song.id)
      return {
        title: song.title,
        folder: song.drive_folder_name,
        onSite: song.is_published === 1,
        profile: profileIdOf(song.profile),
        release: release(song),
        links: [
          ...own.map(link),
          // The song's links for the site that no post holds (added by hand in the We Sang tab).
          ...links.filter((row) => row.item_id === song.id && !own.some((post) => post.remote_url === row.url)).map((row) => ({ platform: row.platform, url: row.url })),
        ],
        ...attentionOf(notices, song.id),
      }
    }),
  }
}

/** What the file says, but when. */
const withoutTime = (registry: SongsRegistry) => JSON.stringify({ ...registry, updatedAt: null })

/** Writes `_WeSang/songs.json` when what it says changed (found by name, written in place); else leaves it. */
export async function writeSongsRegistry(env: Env): Promise<SongsRegistryResult> {
  const root = await rootId(env.DB)
  if (!root) return { written: false, reason: 'Set the Google Drive root folder in Settings first.' }
  const service = await childByName(env, root, SERVICE_FOLDER, true)
  const file = service && (await childByName(env, service.id, SONGS_REGISTRY_FILE))
  if (!file || file.name !== SONGS_REGISTRY_FILE) {
    return { written: false, reason: `No ${SERVICE_FOLDER}/${SONGS_REGISTRY_FILE}: create it on Drive and share it with the service account as Editor.` }
  }
  const registry = await songsRegistry(env.DB)
  const now = await fileText(env, file.id).catch(() => '')
  try {
    if (withoutTime(JSON.parse(now) as SongsRegistry) === withoutTime(registry)) return { written: false, reason: 'Already up to date.', songs: registry.songs.length }
  } catch {
    // Empty or not ours: written over.
  }
  const text = `${JSON.stringify(registry, null, 2)}\n`
  await updateFileText(env, file.id, text)
  console.log(JSON.stringify({ message: 'Songs registry written', songs: registry.songs.length, links: registry.songs.reduce((sum, song) => sum + song.links.length, 0), bytes: text.length }))
  return { written: true, songs: registry.songs.length }
}
