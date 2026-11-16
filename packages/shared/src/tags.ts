// The tag library: our own vocabulary of tags, sorted into categories (genres, moods, relationships…), so a tag is
// picked rather than made up, and the gaps show. The app keeps it in D1 (`tag_categories`, `tags`) and edits it
// there; `tags.json` (TagLibraryFile, tag-library.schema.json) is only how it travels to an agent and back —
// export, change, import (the whole library is replaced, the previous one kept for undo). Songs keep their tags
// as text: a tag that leaves the library stays on the songs, shown as unknown. See docs/tags.md.

import { LIMITS } from './admin.ts'

export interface TagCategory {
  /** A slug, stable across imports (`genre`, `relationships`). */
  id: string
  name: string
  /** What belongs here, for whoever adds tags (an agent too). */
  description: string | null
}

export interface LibraryTag {
  /** As it is written on a song (`woman power`); its hashtag is derived (#WomanPower). */
  tag: string
  /** null: Uncategorised (added on the go, to sort). */
  categoryId: string | null
  /** Other spellings that find it in a search (`break up` → `breakup`). Never written on a song. */
  aliases: string[]
  note: string | null
}

/** The library as the admin reads it: categories in their order, tags alphabetically. */
export interface TagLibrary {
  categories: TagCategory[]
  tags: LibraryTag[]
}

export interface TagLibraryResponse extends TagLibrary {
  /** Songs carrying each tag (by `tagKey`; their own tags and their texts for videos). */
  usage: Record<string, number>
  /** When the library was last replaced by an import, if a previous one can be restored. */
  previous: { savedAt: string } | null
}

/** A tag in `tags.json`: the text alone, or with its aliases / note. */
export type TagLibraryFileTag = string | { tag: string; aliases?: string[]; note?: string }

/** `tags.json`: what is exported, and what an import must look like. */
export interface TagLibraryFile {
  version: 1
  categories: Array<{ id: string; name: string; description?: string; tags: TagLibraryFileTag[] }>
  /** Tags of no category yet. */
  uncategorised?: TagLibraryFileTag[]
}

export const TAG_LIBRARY_MAX_TAGS = 5000
export const TAG_LIBRARY_MAX_CATEGORIES = 50
export const TAG_CATEGORY_NAME_MAX = 40
export const TAG_NOTE_MAX = 200

/**
 * What makes two tags the same: the hashtag they make, case aside (`Progressive Rock`, `progressive-rock` and
 * `progressiverock` are all #ProgressiveRock).
 */
export const tagKey = (tag: string) => tag.split(/[^\p{L}\p{N}]+/u).join('').toLocaleLowerCase()

const CATEGORY_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const byTag = (a: LibraryTag, b: LibraryTag) => a.tag.localeCompare(b.tag, 'en', { sensitivity: 'base' })

/** One tag of the library checked: its text and its key, or why not. */
export function tagError(tag: unknown): string | null {
  if (typeof tag !== 'string' || !tag.trim()) return 'A tag is a non-empty text.'
  if (tag.trim().length > LIMITS.tag) return `At most ${LIMITS.tag} characters.`
  if (!tagKey(tag)) return 'A tag needs a letter or a digit.'
  if (tag.includes(',')) return 'No commas in a tag.'
  return null
}

/** `tags.json` read: the library, or every problem found (with where). */
export function parseTagLibraryFile(raw: unknown): { ok: true; value: TagLibrary } | { ok: false; errors: string[] } {
  const errors: string[] = []
  if (!isObject(raw)) return { ok: false, errors: ['Expected an object { "version": 1, "categories": [...] }.'] }
  if (raw.version !== 1) errors.push('version: must be 1.')
  for (const key of Object.keys(raw)) if (!['version', 'categories', 'uncategorised', '$schema'].includes(key)) errors.push(`${key}: unknown field.`)
  if (!Array.isArray(raw.categories)) return { ok: false, errors: [...errors, 'categories: a list expected.'] }
  if (raw.categories.length > TAG_LIBRARY_MAX_CATEGORIES) errors.push(`categories: at most ${TAG_LIBRARY_MAX_CATEGORIES}.`)

  const categories: TagCategory[] = []
  const tags: LibraryTag[] = []
  const seen = new Map<string, string>()

  const readTags = (list: unknown, categoryId: string | null, at: string) => {
    if (!Array.isArray(list)) return void errors.push(`${at}: a list of tags expected.`)
    list.forEach((entry, index) => {
      const where = `${at}[${index}]`
      const item = typeof entry === 'string' ? { tag: entry } : entry
      if (!isObject(item)) return void errors.push(`${where}: a text or { "tag", "aliases", "note" } expected.`)
      for (const key of Object.keys(item)) if (!['tag', 'aliases', 'note'].includes(key)) errors.push(`${where}.${key}: unknown field.`)
      const problem = tagError(item.tag)
      if (problem) return void errors.push(`${where}: ${problem}`)
      const tag = (item.tag as string).trim().replace(/\s+/g, ' ')
      const key = tagKey(tag)
      if (seen.has(key)) return void errors.push(`${where}: "${tag}" is already in the library (as "${seen.get(key)}" — the same hashtag).`)
      seen.set(key, tag)
      const aliases = item.aliases ?? []
      if (!Array.isArray(aliases) || aliases.some((alias) => tagError(alias))) return void errors.push(`${where}.aliases: a list of tags expected.`)
      if (item.note !== undefined && (typeof item.note !== 'string' || item.note.length > TAG_NOTE_MAX)) errors.push(`${where}.note: a text of at most ${TAG_NOTE_MAX} characters.`)
      tags.push({
        tag,
        categoryId,
        aliases: [...new Set((aliases as string[]).map((alias) => alias.trim()).filter((alias) => tagKey(alias) !== key))],
        note: typeof item.note === 'string' && item.note.trim() ? item.note.trim() : null,
      })
    })
  }

  const ids = new Set<string>()
  raw.categories.forEach((entry, index) => {
    const at = `categories[${index}]`
    if (!isObject(entry)) return void errors.push(`${at}: { "id", "name", "description", "tags" } expected.`)
    for (const key of Object.keys(entry)) if (!['id', 'name', 'description', 'tags'].includes(key)) errors.push(`${at}.${key}: unknown field.`)
    const { id, name, description } = entry
    if (typeof id !== 'string' || !CATEGORY_ID.test(id)) return void errors.push(`${at}.id: a slug expected (lower case, digits, dashes: "people-identity").`)
    if (ids.has(id)) return void errors.push(`${at}.id: "${id}" twice.`)
    ids.add(id)
    if (typeof name !== 'string' || !name.trim() || name.trim().length > TAG_CATEGORY_NAME_MAX) errors.push(`${at}.name: a text of 1–${TAG_CATEGORY_NAME_MAX} characters.`)
    if (description !== undefined && typeof description !== 'string') errors.push(`${at}.description: a text expected.`)
    categories.push({ id, name: typeof name === 'string' ? name.trim() : '', description: typeof description === 'string' && description.trim() ? description.trim() : null })
    readTags(entry.tags, id, `${at}.tags`)
  })
  if (raw.uncategorised !== undefined) readTags(raw.uncategorised, null, 'uncategorised')
  if (tags.length > TAG_LIBRARY_MAX_TAGS) errors.push(`At most ${TAG_LIBRARY_MAX_TAGS} tags.`)

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: { categories, tags: tags.sort(byTag) } }
}

const fileTag = (tag: LibraryTag): TagLibraryFileTag =>
  tag.aliases.length > 0 || tag.note ? { tag: tag.tag, ...(tag.aliases.length > 0 ? { aliases: tag.aliases } : {}), ...(tag.note ? { note: tag.note } : {}) } : tag.tag

/** The library as `tags.json`. */
export function toTagLibraryFile(library: TagLibrary): TagLibraryFile {
  const sorted = [...library.tags].sort(byTag)
  const of = (categoryId: string | null) => sorted.filter((tag) => tag.categoryId === categoryId).map(fileTag)
  const uncategorised = of(null)
  return {
    version: 1,
    categories: library.categories.map((category) => ({
      id: category.id,
      name: category.name,
      ...(category.description ? { description: category.description } : {}),
      tags: of(category.id),
    })),
    ...(uncategorised.length > 0 ? { uncategorised } : {}),
  }
}

export interface TagLibraryDiff {
  addedCategories: string[]
  removedCategories: string[]
  /** `old → new` names of a category kept by its id. */
  renamedCategories: string[]
  added: string[]
  removed: string[]
  /** A tag now in another category: `tag: from → to`. */
  moved: string[]
  /** Aliases or note changed, or the spelling (same hashtag). */
  changed: string[]
}

/** What an import would change, for the preview before it replaces the library. */
export function tagLibraryDiff(current: TagLibrary, next: TagLibrary): TagLibraryDiff {
  const name = (library: TagLibrary, id: string | null) => (id ? (library.categories.find((category) => category.id === id)?.name ?? id) : 'Uncategorised')
  const before = new Map(current.tags.map((tag) => [tagKey(tag.tag), tag]))
  const after = new Map(next.tags.map((tag) => [tagKey(tag.tag), tag]))
  const oldCategories = new Map(current.categories.map((category) => [category.id, category]))
  const diff: TagLibraryDiff = { addedCategories: [], removedCategories: [], renamedCategories: [], added: [], removed: [], moved: [], changed: [] }
  for (const category of next.categories) {
    const old = oldCategories.get(category.id)
    if (!old) diff.addedCategories.push(category.name)
    else if (old.name !== category.name) diff.renamedCategories.push(`${old.name} → ${category.name}`)
  }
  for (const category of current.categories) if (!next.categories.some((other) => other.id === category.id)) diff.removedCategories.push(category.name)
  for (const [key, tag] of after) {
    const old = before.get(key)
    if (!old) diff.added.push(tag.tag)
    else {
      if (old.categoryId !== tag.categoryId) diff.moved.push(`${tag.tag}: ${name(current, old.categoryId)} → ${name(next, tag.categoryId)}`)
      if (old.tag !== tag.tag || old.note !== tag.note || old.aliases.join('|') !== tag.aliases.join('|')) diff.changed.push(tag.tag)
    }
  }
  for (const [key, tag] of before) if (!after.has(key)) diff.removed.push(tag.tag)
  return diff
}

export const isEmptyDiff = (diff: TagLibraryDiff) => Object.values(diff).every((list) => list.length === 0)

/** One tag added or edited in the admin. */
export interface TagInput {
  tag: string
  categoryId: string | null
  aliases: string[]
  note: string | null
}

export function validateTagInput(raw: unknown): { ok: true; value: TagInput } | { ok: false; errors: Record<string, string> } {
  if (!isObject(raw)) return { ok: false, errors: { tag: 'Expected { tag, categoryId, aliases, note }.' } }
  const errors: Record<string, string> = {}
  const problem = tagError(raw.tag)
  if (problem) errors.tag = problem
  if (raw.categoryId !== null && raw.categoryId !== undefined && typeof raw.categoryId !== 'string') errors.categoryId = 'A category id or null.'
  const aliases = raw.aliases ?? []
  if (!Array.isArray(aliases) || aliases.some((alias) => tagError(alias))) errors.aliases = 'A list of tags.'
  if (raw.note !== null && raw.note !== undefined && (typeof raw.note !== 'string' || raw.note.length > TAG_NOTE_MAX)) errors.note = `At most ${TAG_NOTE_MAX} characters.`
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  const tag = (raw.tag as string).trim().replace(/\s+/g, ' ')
  return {
    ok: true,
    value: {
      tag,
      categoryId: typeof raw.categoryId === 'string' && raw.categoryId ? raw.categoryId : null,
      aliases: [...new Set((aliases as string[]).map((alias) => alias.trim()).filter((alias) => alias && tagKey(alias) !== tagKey(tag)))],
      note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : null,
    },
  }
}
