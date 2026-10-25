import { useState } from 'react'
import { BrandIcon, Button, DialogTrigger, LinkButton, MenuItem, Popover, SortableList, SplitButton, ToggleButton, ToggleButtonGroup } from '@wesang/ui'
import type { ItemKind } from '@wesang/shared'
import { SONG_SOURCES, youtubeVideoId } from '@wesang/shared'
import { api, mediaUrl, type AdminItem } from './api'

interface ItemsPageProps {
  items: AdminItem[]
  kind: ItemKind
  onKindChange: (kind: ItemKind) => void
  onItemsChange: (items: AdminItem[]) => void
}

/** The items list. Editing and importing are their own routes (see routes.tsx). */
export function ItemsPage({ items, kind, onKindChange, onItemsChange }: ItemsPageProps) {
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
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
          onSelectionChange={(keys) => onKindChange([...keys][0] as ItemKind)}
        >
          <ToggleButton id="song">Songs</ToggleButton>
          <ToggleButton id="profile">Profiles</ToggleButton>
        </ToggleButtonGroup>
        <div className="editor-actions">
          {missingFrames > 0 && (
            <Button variant="secondary" isDisabled={status?.endsWith('…')} onPress={backfillFrames}>
              Fetch missing frames ({missingFrames})
            </Button>
          )}
          {kind === 'song' ? (
            // An empty song, or one started from a video already on a platform.
            <SplitButton
              href="/items/new"
              menuLabel="New song from a platform"
              menu={SONG_SOURCES.filter((source) => !source.disabled).map((source) => (
                <MenuItem key={source.id} id={source.id} href={`/items/import/${source.id}`} textValue={`From ${source.label}`}>
                  <BrandIcon brand={source.id} /> From {source.label}
                </MenuItem>
              ))}
            >
              New song
            </SplitButton>
          ) : (
            <LinkButton href="/items/new?kind=profile">New profile</LinkButton>
          )}
        </div>
      </div>

      {status && (
        <p className="editor-hint" role="status">
          {status}
        </p>
      )}

      {error && <p className="editor-error" role="alert">{error}</p>}

      <SortableList
        aria-label={kind === 'song' ? 'Songs' : 'Profiles'}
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
            <LinkButton variant="secondary" href={`/items/${item.id}`} aria-label={`Edit ${item.title}`}>
              Edit
            </LinkButton>
            <DialogTrigger>
              <Button variant="secondary" aria-label={`Delete ${item.title}`}>
                Delete
              </Button>
              <Popover placement="bottom end" aria-label={`Delete ${item.title}?`}>
                {({ close }) => (
                  <div className="confirm">
                    <p className="confirm-text">Delete “{item.title}” and its links?</p>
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
