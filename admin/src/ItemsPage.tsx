import { useState } from 'react'
import { BrandIcon, Button, DialogTrigger, Popover, SortableList, ToggleButton, ToggleButtonGroup } from '@wesang/ui'
import type { ItemKind } from '@wesang/shared'
import { youtubeVideoId } from '@wesang/shared'
import { api, mediaUrl, type AdminItem, type Platform } from './api'
import { ImportPage } from './ImportPage'
import { ItemEditor } from './ItemEditor'

interface ItemsPageProps {
  items: AdminItem[]
  platforms: Platform[]
  onItemsChange: (items: AdminItem[]) => void
}

/** `session` keeps the editor mounted when a new item becomes an existing one. */
type Editing = { item: AdminItem | null; session: number } | null

export function ItemsPage({ items, platforms, onItemsChange }: ItemsPageProps) {
  const [kind, setKind] = useState<ItemKind>('clip')
  const [editing, setEditing] = useState<Editing>(null)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [isImporting, setImporting] = useState(false)
  const visible = items.filter((item) => item.kind === kind)
  const missingFrames = items.filter(
    (item) => item.frameKeys.length === 0 && item.links.some((link) => youtubeVideoId(link.url)),
  ).length

  async function backfillFrames() {
    setStatus('Fetching frames from YouTube…')
    try {
      const { filled, candidates } = await api.backfillFrames()
      onItemsChange(await api.items())
      setStatus(`Frames added to ${filled} of ${candidates} item${candidates === 1 ? '' : 's'}.`)
    } catch (cause) {
      setStatus(null)
      setError(cause instanceof Error ? cause.message : 'Could not fetch frames.')
    }
  }



  const upsert = (saved: AdminItem) => {
    const exists = items.some((item) => item.id === saved.id)
    onItemsChange(exists ? items.map((item) => (item.id === saved.id ? saved : item)) : [...items, saved])
  }
  if (isImporting) {
    return (
      <ImportPage
        onClose={() => setImporting(false)}
        onImported={(item) => {
          upsert(item)
          setKind('clip')
        }}
      />
    )
  }

  if (editing) {
    return (
      <ItemEditor
        key={editing.session}
        item={editing.item}
        defaultKind={kind}
        platforms={platforms}
        onCancel={() => setEditing(null)}
        onItemChange={(changed) => {
          upsert(changed)
          setEditing({ ...editing, item: changed })
        }}
        onSaved={(saved) => {
          upsert(saved)
          setKind(saved.kind)
          // A new item stays open so a cover can be added; edits close the form.
          setEditing(editing.item ? null : { ...editing, item: saved })
        }}
      />
    )
  }

  async function reorder(next: AdminItem[]) {
    const previous = items
    const others = items.filter((item) => item.kind !== kind)
    onItemsChange([...others, ...next.map((item, sortOrder) => ({ ...item, sortOrder }))])
    try {
      await api.reorderItems(next.map((item) => item.id))
    } catch {
      onItemsChange(previous)
      setError('Could not save the new order.')
    }
  }

  async function togglePublished(item: AdminItem) {
    try {
      const saved = await api.setPublished(item.id, !item.isPublished)
      onItemsChange(items.map((candidate) => (candidate.id === saved.id ? saved : candidate)))
    } catch {
      setError(`Could not ${item.isPublished ? 'hide' : 'publish'} “${item.title}”.`)
    }
  }

  async function remove(item: AdminItem) {
    try {
      await api.deleteItem(item.id)
      onItemsChange(items.filter((candidate) => candidate.id !== item.id))
    } catch {
      setError(`Could not delete “${item.title}”.`)
    }
  }

  return (
    <section className="page">
      <div className="page-toolbar">
        <ToggleButtonGroup
          aria-label="Type"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[kind]}
          onSelectionChange={(keys) => setKind([...keys][0] as ItemKind)}
        >
          <ToggleButton id="clip">Clips</ToggleButton>
          <ToggleButton id="profile">Profiles</ToggleButton>
        </ToggleButtonGroup>
        <div className="editor-actions">
          {missingFrames > 0 && (
            <Button variant="secondary" isDisabled={status?.endsWith('…')} onPress={backfillFrames}>
              Fetch missing frames ({missingFrames})
            </Button>
          )}
          <Button variant="secondary" onPress={() => setImporting(true)}>
            Import from YouTube
          </Button>
          <Button onPress={() => setEditing({ item: null, session: Date.now() })}>New {kind}</Button>
        </div>
      </div>

      {status && (
        <p className="editor-hint" role="status">
          {status}
        </p>
      )}

      {error && <p className="editor-error" role="alert">{error}</p>}

      <SortableList
        aria-label={kind === 'clip' ? 'Clips' : 'Profiles'}
        items={visible}
        getTextValue={(item) => item.title}
        onReorder={reorder}
        renderEmptyState={() => <p className="editor-hint">Nothing here yet.</p>}
      >
        {(item) => (
          <>
            {item.thumbnailKey ? (
              <img className="row-cover" src={mediaUrl(item.thumbnailKey)} alt="" />
            ) : (
              <span className="row-cover" />
            )}
            <span className="row-title" data-hidden={item.isPublished ? undefined : ''}>
              {item.title}
            </span>
            {!item.isPublished && <span className="row-badge">Hidden</span>}
            <span className="row-links">
              {item.links.map((link) => (
                <BrandIcon key={link.platform} brand={link.platform} label={link.platform} />
              ))}
            </span>
            <Button
              variant="secondary"
              aria-label={`${item.isPublished ? 'Hide' : 'Publish'} ${item.title}`}
              onPress={() => togglePublished(item)}
            >
              {item.isPublished ? 'Hide' : 'Publish'}
            </Button>
            <Button variant="secondary" onPress={() => setEditing({ item, session: Date.now() })}>
              Edit
            </Button>
            <DialogTrigger>
              <Button variant="secondary" aria-label={`Delete ${item.title}`}>
                Delete
              </Button>
              <Popover placement="bottom end" aria-label={`Delete ${item.title}?`}>
                {({ close }) => (
                  <div className="confirm">
                    <p>Delete “{item.title}” and its links?</p>
                    <div className="editor-actions">
                      <Button
                        onPress={() => {
                          close()
                          void remove(item)
                        }}
                      >
                        Delete
                      </Button>
                      <Button variant="secondary" onPress={close}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </Popover>
            </DialogTrigger>
          </>
        )}
      </SortableList>
    </section>
  )
}
