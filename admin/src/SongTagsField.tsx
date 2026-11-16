import { useState } from 'react'
import { Button, Modal, Select, TagField } from '@wesang/ui'
import { LIMITS } from '@wesang/shared'
import { api, ApiError } from './api'
import { reloadTagLibrary, tagFieldProps, unknownTags, UNCATEGORISED, useTagLibrary } from './tagLibrary'
import { toasts } from './toasts'

interface SongTagsFieldProps {
  label?: string
  value: string[]
  onChange: (tags: string[]) => void
  description?: string
  errorMessage?: string
}

/**
 * A song's tags (or a text for videos'), picked from the tag library (docs/tags.md). A tag not in it stays — marked
 * unknown — and "Add to the library…" takes such tags in, each into a category.
 */
export function SongTagsField({ label = 'Tags', value, onChange, description, errorMessage }: SongTagsFieldProps) {
  const library = useTagLibrary()
  const unknown = unknownTags(value, library)
  const [isAdding, setAdding] = useState(false)

  return (
    <div className="song-tags">
      <TagField label={label} value={value} onChange={onChange} maxTags={LIMITS.tags} description={description} errorMessage={errorMessage} {...tagFieldProps(library)} />
      {unknown.length > 0 && (
        <div className="editor-actions">
          <span className="editor-hint">
            {unknown.length === 1 ? 'One tag is' : `${unknown.length} tags are`} not in the library (marked ?).
          </span>
          <Button variant="secondary" onPress={() => setAdding(true)}>
            Add to the library…
          </Button>
        </div>
      )}
      <AddTagsModal tags={unknown} isOpen={isAdding} onOpenChange={setAdding} />
    </div>
  )
}

interface AddTagsModalProps {
  tags: string[]
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** Tags into the library, each with its category (none = Uncategorised, to sort later on the Tags page). */
function AddTagsModal({ tags, isOpen, onOpenChange }: AddTagsModalProps) {
  const library = useTagLibrary()
  const [categories, setCategories] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)
  const options = [...(library?.categories ?? []).map((category) => ({ id: category.id, label: category.name })), { id: UNCATEGORISED.id, label: UNCATEGORISED.name }]

  async function save(close: () => void) {
    setSaving(true)
    setError(null)
    const failed: string[] = []
    for (const tag of tags) {
      const category = categories[tag] ?? UNCATEGORISED.id
      try {
        await api.addTag({ tag, categoryId: category === UNCATEGORISED.id ? null : category, aliases: [], note: null })
      } catch (cause) {
        // Already there (another field added it meanwhile): fine.
        if (!(cause instanceof ApiError && cause.status === 409)) failed.push(`${tag}: ${cause instanceof Error ? cause.message : 'not added'}`)
      }
    }
    setSaving(false)
    reloadTagLibrary()
    if (failed.length > 0) return setError(failed.join(' '))
    toasts.add({ title: tags.length === 1 ? `“${tags[0]}” added to the library.` : `${tags.length} tags added to the library.` })
    close()
  }

  return (
    <Modal title="Add to the tag library" isOpen={isOpen} onOpenChange={onOpenChange}>
      {({ close }) => (
        <>
          <p className="editor-hint">Choose a category for each; Uncategorised waits on the Tags page to be sorted.</p>
          <div className="tags-add-list">
            {tags.map((tag) => (
              <Select
                key={tag}
                label={tag}
                options={options}
                value={categories[tag] ?? UNCATEGORISED.id}
                onChange={(id) => setCategories((current) => ({ ...current, [tag]: id }))}
              />
            ))}
          </div>
          {error && (
            <p className="editor-error" role="alert">
              {error}
            </p>
          )}
          <div className="editor-actions">
            <Button onPress={() => void save(close)} isDisabled={isSaving || tags.length === 0}>
              {isSaving ? 'Adding…' : 'Save'}
            </Button>
            <Button variant="secondary" onPress={close}>
              Cancel
            </Button>
          </div>
        </>
      )}
    </Modal>
  )
}
