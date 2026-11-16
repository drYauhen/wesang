import { useState } from 'react'
import { Button, FileTrigger, Form, LinkButton, MenuItem, Modal, MoreMenu, SearchField, Select, TextField, VisuallyHidden } from '@wesang/ui'
import { isEmptyDiff, tagKey, type LibraryTag, type TagLibraryDiff, type TagLibraryResponse } from '@wesang/shared'
import { api, ApiError } from './api'
import { ConfirmModal } from './ConfirmModal'
import { reloadTagLibrary, setTagLibrary, UNCATEGORISED, useTagLibrary } from './tagLibrary'
import { toasts } from './toasts'

// The tag library (docs/tags.md): by category, with how many songs use each tag, so the gaps show. Tags are added,
// edited and removed here one at a time; the whole library goes to an agent as tags.json (Export) and comes back
// (Import: a preview of what changes, then it replaces the library; the previous one can be restored).

type Editing = { tag: LibraryTag | null; categoryId: string | null }

/** Case and accents aside. */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
const contains = (text: string, part: string) => fold(text).includes(fold(part))

export function TagsPage() {
  const library = useTagLibrary()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Editing | null>(null)
  const [importing, setImporting] = useState<{ file: string; diff: TagLibraryDiff } | null>(null)
  const [isRestoring, setRestoring] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!library) {
    return (
      <section className="page">
        <h2 className="settings-heading">Tags</h2>
        <p>Loading…</p>
      </section>
    )
  }

  const typed = query.trim()
  const matches = (tag: LibraryTag) => !typed || contains(tag.tag, typed) || tag.aliases.some((alias) => contains(alias, typed))
  const used = library.tags.filter((tag) => (library.usage[tagKey(tag.tag)] ?? 0) > 0).length
  const loose = library.tags.filter((tag) => tag.categoryId === null)
  const sections = [
    ...(loose.length > 0 ? [{ id: null, name: UNCATEGORISED.name, description: 'Added on the go: give each a category.' }] : []),
    ...library.categories.map((category) => ({ id: category.id as string | null, name: category.name, description: category.description })),
  ]

  async function readImport(files: FileList | null) {
    const file = files?.[0]
    if (!file) return
    setError(null)
    try {
      const text = await file.text()
      setImporting({ file: text, diff: await api.previewTagImport(text) })
    } catch (cause) {
      setError(importError(cause))
    }
  }

  async function restore() {
    setError(null)
    try {
      setTagLibrary(await api.restoreTags())
      toasts.add({ title: 'The previous library is back.' })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not restore.')
    }
  }

  return (
    <section className="page tags-page">
      <h2 className="settings-heading">Tags</h2>
      <p className="editor-hint">
        {library.tags.length} tags in {library.categories.length} categories, {used} on songs. Songs pick their tags from here; a tag not in the library
        stays on its song, marked ?. Edit one at a time here, or the whole library with an agent: Export tags.json, let the agent change it, Import it back.
      </p>

      <div className="editor-actions">
        <Button onPress={() => setEditing({ tag: null, categoryId: library.categories[0]?.id ?? null })}>Add a tag</Button>
        <LinkButton variant="secondary" href="/api/tags/export">
          Export tags.json
        </LinkButton>
        <FileTrigger acceptedFileTypes={['application/json', '.json']} onSelect={(files) => void readImport(files)}>
          <Button variant="secondary">Import tags.json…</Button>
        </FileTrigger>
        {library.previous && (
          <MoreMenu aria-label="Library actions" onAction={(key) => key === 'restore' && setRestoring(true)}>
            <MenuItem id="restore" isDanger>
              Restore the library before the last import…
            </MenuItem>
          </MoreMenu>
        )}
      </div>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}

      <SearchField label="Find a tag" value={query} onChange={setQuery} className="tags-search" />

      {sections.map((section) => {
        const all = library.tags.filter((tag) => tag.categoryId === section.id)
        const shown = all.filter(matches)
        if (typed && shown.length === 0) return null
        const inUse = all.filter((tag) => (library.usage[tagKey(tag.tag)] ?? 0) > 0).length
        return (
          <section key={section.id ?? 'none'} className="tags-category" aria-labelledby={`tags-${section.id ?? 'none'}`}>
            <div className="tags-category-head">
              <h3 className="tags-category-title" id={`tags-${section.id ?? 'none'}`}>
                {section.name}
              </h3>
              <span className="editor-hint">
                {all.length} {all.length === 1 ? 'tag' : 'tags'}, {inUse} on songs
              </span>
              {section.id !== null && (
                <Button variant="secondary" onPress={() => setEditing({ tag: null, categoryId: section.id })} aria-label={`Add a tag to ${section.name}`}>
                  Add
                </Button>
              )}
            </div>
            {section.description && <p className="editor-hint">{section.description}</p>}
            {all.length === 0 ? (
              <p className="tags-empty">No tags yet.</p>
            ) : (
              <ul className="tags-list">
                {shown.map((tag) => {
                  const count = library.usage[tagKey(tag.tag)] ?? 0
                  return (
                    <li key={tagKey(tag.tag)} className="tags-item">
                      <Button variant="secondary" className="tags-chip" data-unused={count === 0 || undefined} onPress={() => setEditing({ tag, categoryId: tag.categoryId })}>
                        {tag.tag}
                        <span className="tags-chip-count" aria-hidden="true">
                          {count}
                        </span>
                        <VisuallyHidden>, on {count === 1 ? 'one song' : `${count} songs`}</VisuallyHidden>
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}

      <TagEditModal library={library} editing={editing} onClose={() => setEditing(null)} />
      <ImportModal
        importing={importing}
        onClose={() => setImporting(null)}
        onImported={(next) => {
          setTagLibrary(next)
          setImporting(null)
          toasts.add({ title: `Library imported: ${next.tags.length} tags.` })
        }}
      />
      <ConfirmModal title="Restore the previous library?" isOpen={isRestoring} onOpenChange={setRestoring} action="Restore" onConfirm={() => void restore()}>
        The library goes back to how it was before the last import ({library.previous ? new Date(`${library.previous.savedAt}Z`).toLocaleString() : ''}). The
        current one is kept, so this can be undone the same way. Songs keep their tags.
      </ConfirmModal>
    </section>
  )
}

function importError(cause: unknown) {
  if (cause instanceof SyntaxError) return 'Not a JSON file.'
  if (cause instanceof ApiError && Object.keys(cause.fields).length > 0) return `${cause.message}: ${Object.values(cause.fields).join(' ')}`
  return cause instanceof Error ? cause.message : 'Could not read the file.'
}

interface TagEditModalProps {
  library: TagLibraryResponse
  editing: Editing | null
  onClose: () => void
}

/** A tag added or edited: its spelling, category, aliases, note; removing it is in its ⋯. */
function TagEditModal({ library, editing, onClose }: TagEditModalProps) {
  return (
    <Modal title={editing?.tag ? `Tag: ${editing.tag.tag}` : 'Add a tag'} isOpen={editing !== null} onOpenChange={(open) => !open && onClose()}>
      {editing && <TagEditForm key={editing.tag?.tag ?? 'new'} library={library} editing={editing} onClose={onClose} />}
    </Modal>
  )
}

function TagEditForm({ library, editing, onClose }: { library: TagLibraryResponse; editing: Editing; onClose: () => void }) {
  const original = editing.tag
  const [tag, setTag] = useState(original?.tag ?? '')
  const [categoryId, setCategoryId] = useState(editing.categoryId ?? UNCATEGORISED.id)
  const [aliases, setAliases] = useState(original?.aliases.join(', ') ?? '')
  const [note, setNote] = useState(original?.note ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isSaving, setSaving] = useState(false)
  const [isRemoving, setRemoving] = useState(false)
  const count = original ? (library.usage[tagKey(original.tag)] ?? 0) : 0
  const options = [...library.categories.map((category) => ({ id: category.id, label: category.name })), { id: UNCATEGORISED.id, label: UNCATEGORISED.name }]

  async function save() {
    setSaving(true)
    setErrors({})
    const input = {
      tag,
      categoryId: categoryId === UNCATEGORISED.id ? null : categoryId,
      aliases: aliases.split(',').map((alias) => alias.trim()).filter(Boolean),
      note: note || null,
    }
    try {
      if (original) await api.updateTag(tagKey(original.tag), input)
      else await api.addTag(input)
      reloadTagLibrary()
      onClose()
    } catch (cause) {
      setErrors(cause instanceof ApiError && Object.keys(cause.fields).length > 0 ? (cause.fields as Record<string, string>) : { form: cause instanceof Error ? cause.message : 'Could not save.' })
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!original) return
    try {
      await api.removeTag(tagKey(original.tag))
      reloadTagLibrary()
      toasts.add({ title: `“${original.tag}” removed from the library.` })
      onClose()
    } catch (cause) {
      setErrors({ form: cause instanceof Error ? cause.message : 'Could not remove.' })
    }
  }

  return (
    <div className="tags-edit">
      {original && (
        <div className="tags-edit-head">
          <span className="editor-hint">{count === 0 ? 'On no song.' : `On ${count} ${count === 1 ? 'song' : 'songs'}.`}</span>
          <MoreMenu aria-label="Tag actions" onAction={(key) => key === 'remove' && setRemoving(true)}>
            <MenuItem id="remove" isDanger>
              Remove from the library…
            </MenuItem>
          </MoreMenu>
        </div>
      )}
      <Form
        validationErrors={errors}
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
        className="tags-edit-form"
      >
        <TextField name="tag" label="Tag" description="As written on a song, lower case words: woman power (→ #WomanPower)." value={tag} onChange={setTag} autoFocus />
        <Select label="Category" options={options} value={categoryId} onChange={setCategoryId} />
        <TextField name="aliases" label="Aliases" description="Other spellings that find it, comma separated. Never written on a song." value={aliases} onChange={setAliases} />
        <TextField name="note" label="Note" value={note} onChange={setNote} />
      {errors.form && (
        <p className="editor-error" role="alert">
          {errors.form}
        </p>
      )}
        <div className="editor-actions">
          <Button type="submit" isDisabled={isSaving || !tag.trim()}>
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
          <Button variant="secondary" onPress={onClose}>
            Cancel
          </Button>
        </div>
      </Form>
      <ConfirmModal title="Remove the tag?" isOpen={isRemoving} onOpenChange={setRemoving} action="Remove" onConfirm={() => void remove()}>
        “{original?.tag}” leaves the library. {count > 0 ? `The ${count === 1 ? 'song keeps it' : `${count} songs keep it`}, marked ? (not in the library).` : ''}
      </ConfirmModal>
    </div>
  )
}

interface ImportModalProps {
  importing: { file: string; diff: TagLibraryDiff } | null
  onClose: () => void
  onImported: (library: TagLibraryResponse) => void
}

const DIFF_LINES: Array<[keyof TagLibraryDiff, string]> = [
  ['addedCategories', 'New categories'],
  ['renamedCategories', 'Renamed categories'],
  ['removedCategories', 'Categories removed (their tags too, unless listed elsewhere)'],
  ['added', 'Tags added'],
  ['removed', 'Tags removed (songs keep them, marked ?)'],
  ['moved', 'Moved to another category'],
  ['changed', 'Spelling, aliases or note changed'],
]

/** What an import changes, before it replaces the library. */
function ImportModal({ importing, onClose, onImported }: ImportModalProps) {
  const [isSaving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const diff = importing?.diff

  async function apply() {
    if (!importing) return
    setSaving(true)
    setError(null)
    try {
      onImported(await api.importTags(importing.file))
    } catch (cause) {
      setError(importError(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Import tags.json" size="lg" isOpen={importing !== null} onOpenChange={(open) => !open && onClose()}>
      {({ close }) =>
        diff && (
          <>
            {isEmptyDiff(diff) ? (
              <p>The file is the same as the library: nothing would change.</p>
            ) : (
              <>
                <p className="editor-hint">The library is replaced by the file. The current one is kept and can be restored (Tags → ⋯).</p>
                <dl className="tags-diff">
                  {DIFF_LINES.filter(([key]) => diff[key].length > 0).map(([key, label]) => (
                    <div key={key} className="tags-diff-row">
                      <dt className="tags-diff-label">
                        {label}: {diff[key].length}
                      </dt>
                      <dd className="tags-diff-list">{diff[key].slice(0, 60).join(', ') + (diff[key].length > 60 ? ` and ${diff[key].length - 60} more` : '')}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            {error && (
              <p className="editor-error" role="alert">
                {error}
              </p>
            )}
            <div className="editor-actions">
              <Button onPress={() => void apply()} isDisabled={isSaving || isEmptyDiff(diff)}>
                {isSaving ? 'Importing…' : 'Replace the library'}
              </Button>
              <Button variant="secondary" onPress={close}>
                Cancel
              </Button>
            </div>
          </>
        )
      }
    </Modal>
  )
}
