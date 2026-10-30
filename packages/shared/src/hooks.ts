// A song's hooks: optional additions to its title for the platforms ("Dead — a 60s girl-group ballad"),
// so an abstract title says what it is or why to click. The song's own title stays clean (the site, the
// stores); a post's title is the platform's title template over the title and one hook.
// Every hook is of a kind from one dictionary of the library (_WeSang/hook-kinds.json): a kind says why
// such a hook exists, so the same reasons repeat from song to song instead of a new label each time.
// A song has at most one hook of each kind; the kind is the hook's id (a post remembers it).

import type { FieldErrors } from './admin.ts'

export interface SongHook {
  /** A kind of the dictionary, e.g. `genre`. */
  kind: string
  text: string
}

export interface HookKind {
  id: string
  name: string
  /** Why hooks of this kind exist and when to write one. */
  purpose: string
  example?: string
}

/** The dictionary's file, in the library's service folder `_WeSang/`. */
export const HOOK_KINDS_FILE = 'hook-kinds.json'
export const HOOK_KINDS_VERSION = 1

/** A kind id: lowercase letters, digits and hyphens (`genre`, `era-and-style`). */
export const HOOK_KIND_ID = /^[a-z][a-z0-9-]{0,31}$/
export const HOOK_MAX_LENGTH = 100

/** A post's choice "no hook" (never a kind id); a post with no choice takes the song's first hook. */
export const NO_HOOK = 'none'

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Checks a list of hooks (a package's `song.hooks`, a song's form). Error keys: `<path>.<index>.kind|text`.
 * With `kinds`, a kind must be one of them.
 */
export function hookErrors(raw: unknown, path: string, kinds?: string[]): FieldErrors {
  const errors: FieldErrors = {}
  if (!Array.isArray(raw)) return { [path]: 'A list of hooks expected.' }
  const seen = new Set<string>()
  raw.forEach((hook, index) => {
    if (!isObject(hook)) return void (errors[`${path}.${index}`] = 'A hook is { "kind", "text" }.')
    for (const key of Object.keys(hook)) if (key !== 'kind' && key !== 'text') errors[`${path}.${index}.${key}`] = 'Unknown field.'
    const { kind, text } = hook
    if (typeof kind !== 'string' || !HOOK_KIND_ID.test(kind) || kind === NO_HOOK) errors[`${path}.${index}.kind`] = 'A kind id like genre (lowercase, digits, hyphens).'
    else if (seen.has(kind)) errors[`${path}.${index}.kind`] = `Only one hook of the kind ${kind}.`
    else if (kinds && !kinds.includes(kind)) errors[`${path}.${index}.kind`] = `Unknown kind ${kind} (_WeSang/${HOOK_KINDS_FILE}: ${kinds.join(', ') || 'none yet'}).`
    if (typeof kind === 'string') seen.add(kind)
    if (typeof text !== 'string' || !text.trim()) errors[`${path}.${index}.text`] = 'The hook’s text is required.'
    else if (text.trim().length > HOOK_MAX_LENGTH) errors[`${path}.${index}.text`] = `At most ${HOOK_MAX_LENGTH} characters.`
  })
  return errors
}

/** Trimmed hooks of a list already checked. */
export const cleanHooks = (hooks: SongHook[]): SongHook[] => hooks.map((hook) => ({ kind: hook.kind, text: hook.text.trim() }))

/** The dictionary file (`{ "version": 1, "kinds": [...] }`) checked; errors are paths like `kinds.2.id`. */
export function parseHookKinds(raw: unknown): { ok: true; kinds: HookKind[] } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {}
  if (!isObject(raw)) return { ok: false, errors: { '': 'Not a JSON object.' } }
  if (raw.version !== HOOK_KINDS_VERSION) errors.version = `Version ${HOOK_KINDS_VERSION} expected.`
  if (!Array.isArray(raw.kinds)) errors.kinds = 'A list of kinds expected.'
  const kinds: HookKind[] = []
  const seen = new Set<string>()
  if (Array.isArray(raw.kinds)) {
    raw.kinds.forEach((kind, index) => {
      if (!isObject(kind)) return void (errors[`kinds.${index}`] = 'A kind is { "id", "name", "purpose" }.')
      const { id, name, purpose, example } = kind
      if (typeof id !== 'string' || !HOOK_KIND_ID.test(id) || id === NO_HOOK) errors[`kinds.${index}.id`] = 'An id like genre (lowercase, digits, hyphens).'
      else if (seen.has(id)) errors[`kinds.${index}.id`] = `The id ${id} is used twice.`
      if (typeof name !== 'string' || !name.trim()) errors[`kinds.${index}.name`] = 'A name is required.'
      if (typeof purpose !== 'string' || !purpose.trim()) errors[`kinds.${index}.purpose`] = 'Say why such hooks exist.'
      if (example !== undefined && typeof example !== 'string') errors[`kinds.${index}.example`] = 'Text expected.'
      if (typeof id === 'string') seen.add(id)
      if (typeof id === 'string' && typeof name === 'string' && typeof purpose === 'string') {
        kinds.push({ id, name: name.trim(), purpose: purpose.trim(), ...(typeof example === 'string' ? { example } : {}) })
      }
    })
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, kinds }
}

/** The hook a post uses: its choice (a kind), else the song's first; none when it chose none or the song has none. */
export function postHook(hooks: SongHook[], choice: string | null | undefined): SongHook | null {
  if (choice === NO_HOOK) return null
  if (choice) return hooks.find((hook) => hook.kind === choice) ?? null
  return hooks[0] ?? null
}

export const TITLE_TEMPLATE_DEFAULT = '{title} — {hook}'

/** A post's title: the template over the song's title and the hook; with no hook, just the title. */
export function renderTitle(template: string, title: string, hook: SongHook | null): string {
  if (!hook) return title
  return template.replaceAll('{title}', title).replaceAll('{hook}', hook.text).trim()
}
