import { LINKS_REGISTRY_FILE, type LinksRegistry, type LinksRegistryResult } from '@wesang/shared'
import { childByName, fileText, updateFileText } from './google-drive.ts'
import { rootId, SERVICE_FOLDER } from './songs.ts'

// `_WeSang/links.json`: every song's links, written by the app only and read by agents (so they need not search the
// web for a song's video or page). The database is the main copy; this file is its picture for the library. The
// service account cannot create files (no storage of its own): Eugene made the file and shared it as Editor.

const NOTE = 'Written by the We Sang app from its database; do not edit (it is overwritten). To add a link made outside the app, list it in the song package (links) — see app/contract.md.'

interface Row {
  id: string
  title: string
  drive_folder_name: string | null
  is_published: number
}

/** What the file says now, from the database. */
export async function linksRegistry(db: D1Database): Promise<LinksRegistry> {
  const [{ results: songs }, { results: posts }, { results: links }] = await db.batch([
    db.prepare(`SELECT id, title, drive_folder_name, is_published FROM items WHERE kind = 'song' ORDER BY sort_order, created_at`),
    db.prepare(`SELECT item_id, platform, remote_url, label, visibility, visibility_checked_at FROM posts WHERE status = 'published' AND remote_url IS NOT NULL ORDER BY created_at`),
    db.prepare('SELECT item_id, platform, url FROM item_links ORDER BY sort_order'),
  ]) as [
    D1Result<Row>,
    D1Result<{ item_id: string; platform: string; remote_url: string; label: string; visibility: string | null; visibility_checked_at: string | null }>,
    D1Result<{ item_id: string; platform: string; url: string }>,
  ]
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
        links: [
          ...own.map((post) => ({
            platform: post.platform,
            url: post.remote_url,
            ...(post.label ? { label: post.label } : {}),
            ...(post.visibility ? { visibility: post.visibility } : {}),
            ...(post.visibility_checked_at ? { checkedAt: post.visibility_checked_at } : {}),
          })),
          // The song's links for the site that no post holds (added by hand in the We Sang tab).
          ...links.filter((link) => link.item_id === song.id && !own.some((post) => post.remote_url === link.url)).map((link) => ({ platform: link.platform, url: link.url })),
        ],
      }
    }),
  }
}

/** What the file says, but when. */
const withoutTime = (registry: LinksRegistry) => JSON.stringify({ ...registry, updatedAt: null })

/** Writes `_WeSang/links.json` when what it says changed (found by name, written in place); else leaves it. */
export async function writeLinksRegistry(env: Env): Promise<LinksRegistryResult> {
  const root = await rootId(env.DB)
  if (!root) return { written: false, reason: 'Set the Google Drive root folder in Settings first.' }
  const service = await childByName(env, root, SERVICE_FOLDER, true)
  const file = service && (await childByName(env, service.id, LINKS_REGISTRY_FILE))
  if (!file || file.name !== LINKS_REGISTRY_FILE) {
    return { written: false, reason: `No ${SERVICE_FOLDER}/${LINKS_REGISTRY_FILE}: create it on Drive and share it with the service account as Editor.` }
  }
  const registry = await linksRegistry(env.DB)
  const now = await fileText(env, file.id).catch(() => '')
  try {
    if (withoutTime(JSON.parse(now) as LinksRegistry) === withoutTime(registry)) return { written: false, reason: 'Already up to date.', songs: registry.songs.length }
  } catch {
    // Empty or not ours: written over.
  }
  await updateFileText(env, file.id, `${JSON.stringify(registry, null, 2)}\n`)
  console.log(JSON.stringify({ message: 'Links registry written', songs: registry.songs.length, links: registry.songs.reduce((sum, song) => sum + song.links.length, 0) }))
  return { written: true, songs: registry.songs.length }
}
