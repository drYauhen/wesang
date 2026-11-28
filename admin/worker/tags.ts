import { Hono } from 'hono'
import {
  parseTagLibraryFile,
  tagKey,
  tagLibraryDiff,
  toTagLibraryFile,
  validateTagInput,
  type ErrorResponse,
  type LibraryTag,
  type TagCategory,
  type TagLibrary,
  type TagLibraryDiff,
  type TagLibraryResponse,
} from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { childByName, DriveError, fileText } from './drive/google-drive.ts'
import { rootId, SERVICE_FOLDER } from './drive/songs.ts'

// The tag library (docs/tags.md): read and edited here one tag at a time; replaced as a whole by an import of
// tags.json, the previous library kept for undo (tag_library_versions, the newest few).

export const tags = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

/** Versions kept for undo. */
const VERSIONS_KEPT = 10
/** Rows per INSERT: D1 binds at most 100 parameters a statement. */
const ROWS_PER_INSERT = 20

type TagRow = { tag: string; category_id: string | null; aliases: string; note: string | null }

export async function readTagLibrary(db: D1Database): Promise<TagLibrary> {
  const [categories, rows] = await db.batch([
    db.prepare('SELECT id, name, description FROM tag_categories ORDER BY sort_order, name'),
    db.prepare('SELECT tag, category_id, aliases, note FROM tags ORDER BY tag COLLATE NOCASE'),
  ])
  return {
    categories: categories.results as TagCategory[],
    tags: (rows.results as TagRow[]).map((row) => ({ tag: row.tag, categoryId: row.category_id, aliases: JSON.parse(row.aliases) as string[], note: row.note })),
  }
}

/** The tags on songs (their own and their texts for videos), by tagKey: the spelling first met and the songs' titles. */
export async function tagsOnSongs(db: D1Database): Promise<Map<string, { tag: string; songs: string[] }>> {
  const { results } = await db
    .prepare(`SELECT title, tags, video_texts FROM items WHERE kind = 'song' ORDER BY title COLLATE NOCASE`)
    .all<{ title: string; tags: string; video_texts: string | null }>()
  const onSongs = new Map<string, { tag: string; songs: string[] }>()
  for (const row of results) {
    const texts = row.video_texts ? (JSON.parse(row.video_texts) as Array<{ tags: string[] }>) : []
    const own = new Map<string, string>()
    for (const tag of [...(JSON.parse(row.tags) as string[]), ...texts.flatMap((text) => text.tags)]) if (!own.has(tagKey(tag))) own.set(tagKey(tag), tag)
    for (const [key, tag] of own) {
      const entry = onSongs.get(key) ?? { tag, songs: [] }
      entry.songs.push(row.title)
      onSongs.set(key, entry)
    }
  }
  return onSongs
}

/** Songs carrying each tag, by tagKey. */
async function tagUsage(db: D1Database): Promise<Record<string, number>> {
  return Object.fromEntries([...(await tagsOnSongs(db))].map(([key, { songs }]) => [key, songs.length]))
}

async function response(db: D1Database): Promise<TagLibraryResponse> {
  const [library, usage, previous] = await Promise.all([
    readTagLibrary(db),
    tagUsage(db),
    db.prepare('SELECT saved_at AS savedAt FROM tag_library_versions ORDER BY id DESC LIMIT 1').first<{ savedAt: string }>(),
  ])
  return { ...library, usage, previous }
}

/** The library replaced by another, in one transaction. */
function replaceStatements(db: D1Database, library: TagLibrary): D1PreparedStatement[] {
  const statements = [db.prepare('DELETE FROM tags'), db.prepare('DELETE FROM tag_categories')]
  library.categories.forEach((category, index) =>
    statements.push(db.prepare('INSERT INTO tag_categories (id, name, description, sort_order) VALUES (?, ?, ?, ?)').bind(category.id, category.name, category.description, index)),
  )
  for (let start = 0; start < library.tags.length; start += ROWS_PER_INSERT) {
    const chunk = library.tags.slice(start, start + ROWS_PER_INSERT)
    statements.push(
      db
        .prepare(`INSERT INTO tags (tag_key, tag, category_id, aliases, note) VALUES ${chunk.map(() => '(?, ?, ?, ?, ?)').join(', ')}`)
        .bind(...chunk.flatMap((tag) => [tagKey(tag.tag), tag.tag, tag.categoryId, JSON.stringify(tag.aliases), tag.note])),
    )
  }
  return statements
}

/** Keeps the current library as a version, then replaces it; older versions beyond the kept few go. */
export async function replaceLibrary(db: D1Database, next: TagLibrary, by: string) {
  const current = await readTagLibrary(db)
  await db.batch([
    db.prepare('INSERT INTO tag_library_versions (file, saved_by) VALUES (?, ?)').bind(JSON.stringify(toTagLibraryFile(current)), by),
    db.prepare(`DELETE FROM tag_library_versions WHERE id NOT IN (SELECT id FROM tag_library_versions ORDER BY id DESC LIMIT ${VERSIONS_KEPT})`),
    ...replaceStatements(db, next),
  ])
}

const invalidFile = (errors: string[]) => ({ error: 'Not a tag library', fields: Object.fromEntries(errors.slice(0, 50).map((message, index) => [String(index), message])) })

tags.get('/', async (c) => c.json<TagLibraryResponse>(await response(c.env.DB)))

/** tags.json as a download. */
tags.get('/export', async (c) => {
  const file = toTagLibraryFile(await readTagLibrary(c.env.DB))
  return c.body(JSON.stringify(file, null, 2) + '\n', 200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Disposition': 'attachment; filename="tags.json"',
  })
})

/** Body: tags.json. What an import would change; nothing is written. */
tags.post('/import/preview', async (c) => {
  const parsed = parseTagLibraryFile(await c.req.json().catch(() => null))
  if (!parsed.ok) return c.json<ErrorResponse>(invalidFile(parsed.errors), 422)
  return c.json<{ diff: TagLibraryDiff }>({ diff: tagLibraryDiff(await readTagLibrary(c.env.DB), parsed.value) })
})

/** Body: tags.json. Replaces the whole library; the previous one can be restored. */
tags.post('/import', async (c) => {
  const parsed = parseTagLibraryFile(await c.req.json().catch(() => null))
  if (!parsed.ok) return c.json<ErrorResponse>(invalidFile(parsed.errors), 422)
  await replaceLibrary(c.env.DB, parsed.value, c.get('email'))
  console.log(JSON.stringify({ message: 'Tag library imported', categories: parsed.value.categories.length, tags: parsed.value.tags.length, by: c.get('email') }))
  return c.json<TagLibraryResponse>(await response(c.env.DB))
})

/** Back to the library before the last import (the current one is kept in its place, so a restore can be undone too). */
tags.post('/restore', async (c) => {
  const db = c.env.DB
  const version = await db.prepare('SELECT id, file FROM tag_library_versions ORDER BY id DESC LIMIT 1').first<{ id: number; file: string }>()
  if (!version) return c.json<ErrorResponse>({ error: 'No previous library to restore.' }, 404)
  const parsed = parseTagLibraryFile(JSON.parse(version.file))
  if (!parsed.ok) return c.json<ErrorResponse>(invalidFile(parsed.errors), 422)
  await db.prepare('DELETE FROM tag_library_versions WHERE id = ?').bind(version.id).run()
  await replaceLibrary(db, parsed.value, c.get('email'))
  console.log(JSON.stringify({ message: 'Tag library restored', by: c.get('email') }))
  return c.json<TagLibraryResponse>(await response(db))
})

async function categoryExists(db: D1Database, id: string | null) {
  return id === null || (await db.prepare('SELECT 1 FROM tag_categories WHERE id = ?').bind(id).first()) !== null
}

/** Body: TagInput. A new tag; 409 if one making the same hashtag is there. */
tags.post('/', async (c) => {
  const db = c.env.DB
  const result = validateTagInput(await c.req.json().catch(() => null))
  if (!result.ok) return c.json<ErrorResponse>({ error: 'Invalid input', fields: result.errors }, 422)
  const tag = result.value
  if (!(await categoryExists(db, tag.categoryId))) return c.json<ErrorResponse>({ error: 'Invalid input', fields: { categoryId: 'No such category.' } }, 422)
  const existing = await db.prepare('SELECT tag FROM tags WHERE tag_key = ?').bind(tagKey(tag.tag)).first<{ tag: string }>()
  if (existing) return c.json<ErrorResponse>({ error: 'Invalid input', fields: { tag: `Already in the library as "${existing.tag}".` } }, 409)
  await db
    .prepare('INSERT INTO tags (tag_key, tag, category_id, aliases, note) VALUES (?, ?, ?, ?, ?)')
    .bind(tagKey(tag.tag), tag.tag, tag.categoryId, JSON.stringify(tag.aliases), tag.note)
    .run()
  console.log(JSON.stringify({ message: 'Tag added', tag: tag.tag, category: tag.categoryId, by: c.get('email') }))
  return c.json<LibraryTag>(tag, 201)
})

/** Body: TagInput. Edits the tag with this key (its spelling, category, aliases, note). */
tags.put('/:key', async (c) => {
  const db = c.env.DB
  const key = c.req.param('key')
  const result = validateTagInput(await c.req.json().catch(() => null))
  if (!result.ok) return c.json<ErrorResponse>({ error: 'Invalid input', fields: result.errors }, 422)
  const tag = result.value
  if (!(await categoryExists(db, tag.categoryId))) return c.json<ErrorResponse>({ error: 'Invalid input', fields: { categoryId: 'No such category.' } }, 422)
  const nextKey = tagKey(tag.tag)
  if (nextKey !== key) {
    const existing = await db.prepare('SELECT tag FROM tags WHERE tag_key = ?').bind(nextKey).first<{ tag: string }>()
    if (existing) return c.json<ErrorResponse>({ error: 'Invalid input', fields: { tag: `Already in the library as "${existing.tag}".` } }, 409)
  }
  const { meta } = await db
    .prepare('UPDATE tags SET tag_key = ?, tag = ?, category_id = ?, aliases = ?, note = ? WHERE tag_key = ?')
    .bind(nextKey, tag.tag, tag.categoryId, JSON.stringify(tag.aliases), tag.note, key)
    .run()
  if (meta.changes === 0) return c.json<ErrorResponse>({ error: 'No such tag.' }, 404)
  console.log(JSON.stringify({ message: 'Tag edited', key, tag: tag.tag, category: tag.categoryId, by: c.get('email') }))
  return c.json<LibraryTag>(tag)
})

/** Removes a tag from the library; songs keep it (shown as unknown). */
tags.delete('/:key', async (c) => {
  const key = c.req.param('key')
  const { meta } = await c.env.DB.prepare('DELETE FROM tags WHERE tag_key = ?').bind(key).run()
  if (meta.changes === 0) return c.json<ErrorResponse>({ error: 'No such tag.' }, 404)
  console.log(JSON.stringify({ message: 'Tag removed', key, by: c.get('email') }))
  return c.body(null, 204)
})

/** One tag as an agent asks for it (MCP update_tag_library): a field left out keeps the tag's own (or the default for a new one). */
export interface TagChange {
  tag: string
  /** A category id; null = Uncategorised. */
  category?: string | null
  aliases?: string[]
  note?: string | null
}

export interface TagChangePlan {
  diff: TagLibraryDiff
  /** Tags on songs the library would still lack (the gaps). */
  stillUnknown: string[]
  fingerprint: string
}

/** Changes asked at once, at most. */
export const TAG_CHANGES_MAX = 200

/**
 * Tags added, edited or removed one by one, on top of the library as it is now (the rest kept, categories untouched):
 * what would change, and a fingerprint of the library and the changes, so applying writes only what was shown.
 */
export async function planTagChanges(db: D1Database, changes: TagChange[], remove: string[]): Promise<{ ok: true; plan: TagChangePlan; next: TagLibrary } | { ok: false; errors: string[] }> {
  if (changes.length + remove.length === 0) return { ok: false, errors: ['Nothing to change: give tags and / or remove.'] }
  if (changes.length + remove.length > TAG_CHANGES_MAX) return { ok: false, errors: [`At most ${TAG_CHANGES_MAX} changes at once.`] }
  const current = await readTagLibrary(db)
  const categories = new Set(current.categories.map((category) => category.id))
  const tags = new Map(current.tags.map((tag) => [tagKey(tag.tag), tag]))
  const errors: string[] = []
  const touched = new Set<string>()
  for (const change of changes) {
    const key = typeof change.tag === 'string' ? tagKey(change.tag) : ''
    if (touched.has(key)) {
      errors.push(`"${change.tag}": asked twice (one hashtag).`)
      continue
    }
    touched.add(key)
    const old = tags.get(key)
    const result = validateTagInput({
      tag: change.tag,
      categoryId: change.category !== undefined ? change.category : (old?.categoryId ?? null),
      aliases: change.aliases ?? old?.aliases ?? [],
      note: change.note !== undefined ? change.note : (old?.note ?? null),
    })
    if (!result.ok) {
      errors.push(`"${change.tag}": ${Object.values(result.errors).join(' ')}`)
      continue
    }
    if (result.value.categoryId && !categories.has(result.value.categoryId)) {
      errors.push(`"${change.tag}": no category "${result.value.categoryId}" (there are: ${[...categories].join(', ')}; null = Uncategorised).`)
      continue
    }
    tags.set(key, result.value)
  }
  for (const tag of remove) {
    const key = tagKey(tag)
    if (touched.has(key)) errors.push(`"${tag}": both changed and removed.`)
    else if (!tags.delete(key)) errors.push(`"${tag}": not in the library, nothing to remove.`)
  }
  if (errors.length > 0) return { ok: false, errors }
  const next: TagLibrary = { categories: current.categories, tags: [...tags.values()].sort((a, b) => a.tag.localeCompare(b.tag)) }
  return { ok: true, plan: await plan(db, current, next, [changes, remove]), next }
}

/** What replacing `current` by `next` changes, the song tags `next` lacks, and a fingerprint of both and `asked`. */
async function plan(db: D1Database, current: TagLibrary, next: TagLibrary, asked: unknown): Promise<TagChangePlan> {
  const known = new Set(next.tags.map((tag) => tagKey(tag.tag)))
  const stillUnknown = [...(await tagsOnSongs(db))].filter(([key]) => !known.has(key)).map(([, { tag }]) => tag)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([toTagLibraryFile(current), asked])))
  const fingerprint = [...new Uint8Array(digest).slice(0, 8)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return { diff: tagLibraryDiff(current, next), stillUnknown, fingerprint }
}

/** The library folder's tag files: `_WeSang/tags/`. */
export const TAGS_FOLDER = 'tags'
/** A tag file's name there: no path, `.json`. */
const TAG_FILE_NAME = /^[^/\\]+\.json$/i

/**
 * A whole tags.json from `_WeSang/tags/<name>` (MCP import_tag_library), checked, on top of the library as it is now:
 * what replacing the library with it would change, and a fingerprint of the library and the file, so applying writes
 * only what was shown.
 */
export async function planTagImport(env: Env, name: string): Promise<{ ok: true; plan: TagChangePlan; next: TagLibrary } | { ok: false; errors: string[] }> {
  const where = `${SERVICE_FOLDER}/${TAGS_FOLDER}/${name}`
  if (!TAG_FILE_NAME.test(name)) return { ok: false, errors: [`"${name}": a file name in ${SERVICE_FOLDER}/${TAGS_FOLDER}/ ending in .json, no path (e.g. tags-2026-11-27.json).`] }
  const root = await rootId(env.DB)
  if (!root) return { ok: false, errors: ['The Google Drive root folder is not set in the app (Settings).'] }
  let text: string
  try {
    const service = await childByName(env, root, SERVICE_FOLDER, true)
    const folder = service && (await childByName(env, service.id, TAGS_FOLDER, true))
    const file = folder && (await childByName(env, folder.id, name))
    if (!file) return { ok: false, errors: [`${where} not found (just written? Drive takes about 30 seconds to upload it: try again).`] }
    text = await fileText(env, file.id, 1024 * 1024)
  } catch (error) {
    if (error instanceof DriveError) return { ok: false, errors: [`${where}: ${error.message}`] }
    throw error
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    return { ok: false, errors: [`${where} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`] }
  }
  const parsed = parseTagLibraryFile(raw)
  if (!parsed.ok) return { ok: false, errors: parsed.errors.slice(0, 50).map((message) => `${where}: ${message}`) }
  const current = await readTagLibrary(env.DB)
  return { ok: true, plan: await plan(env.DB, current, parsed.value, toTagLibraryFile(parsed.value)), next: parsed.value }
}
