import { useEffect, useSyncExternalStore } from 'react'
import { tagKey, type TagLibraryResponse } from '@wesang/shared'
import type { TagFieldGroup, TagFieldOption } from '@wesang/ui'
import { api } from './api'

// One copy of the tag library for the whole admin: the Tags page and every tags field read the same, so a tag added
// from a song shows on the page and in the other fields at once. Asked once, again after a change.

let library: TagLibraryResponse | null = null
let asked = false
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((listener) => listener())

export function reloadTagLibrary(): void {
  asked = true
  api
    .tagLibrary()
    .then((response) => {
      library = response
      emit()
    })
    .catch(() => undefined)
}

/** Takes an answer the server already gave (an import, a restore). */
export function setTagLibrary(next: TagLibraryResponse): void {
  library = next
  emit()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The library, null until it came. */
export function useTagLibrary(): TagLibraryResponse | null {
  const current = useSyncExternalStore(subscribe, () => library)
  useEffect(() => {
    if (!asked) reloadTagLibrary()
  }, [])
  return current
}

export const UNCATEGORISED = { id: 'uncategorised', name: 'Uncategorised' }

/** The library as a TagField takes it: options with their category, the categories as groups (Uncategorised last, if any). */
export function tagFieldProps(current: TagLibraryResponse | null): { options?: TagFieldOption[]; groups?: TagFieldGroup[]; tagKey: (tag: string) => string } {
  if (!current) return { tagKey }
  const hasLoose = current.tags.some((tag) => tag.categoryId === null)
  return {
    tagKey,
    options: current.tags.map((tag) => ({ tag: tag.tag, group: tag.categoryId ?? UNCATEGORISED.id, aliases: tag.aliases })),
    groups: [...current.categories.map(({ id, name }) => ({ id, name })), ...(hasLoose ? [UNCATEGORISED] : [])],
  }
}

/** Tags of a list not in the library (none while it has not come). */
export function unknownTags(tags: string[], current: TagLibraryResponse | null): string[] {
  if (!current) return []
  const known = new Set(current.tags.map((tag) => tagKey(tag.tag)))
  return tags.filter((tag) => !known.has(tagKey(tag)))
}
