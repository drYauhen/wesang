import { useState } from 'react'
import { BrandIcon, Button, DialogTrigger, Popover, SortableList, ToggleButton, ToggleButtonGroup } from '@wesang/ui'
import type { ItemKind } from '@wesang/shared'
import { api, type AdminItem, type Platform } from './api'
import { ItemEditor } from './ItemEditor'

interface ItemsPageProps {
  items: AdminItem[]
  platforms: Platform[]
  onItemsChange: (items: AdminItem[]) => void
}

type Editing = { item: AdminItem | null } | null

export function ItemsPage({ items, platforms, onItemsChange }: ItemsPageProps) {
  const [kind, setKind] = useState<ItemKind>('clip')
  const [editing, setEditing] = useState<Editing>(null)
  const [error, setError] = useState<string | null>(null)
  const visible = items.filter((item) => item.kind === kind)

  if (editing) {
    return (
      <ItemEditor
        key={editing.item?.id ?? 'new'}
        item={editing.item}
        defaultKind={kind}
        platforms={platforms}
        onCancel={() => setEditing(null)}
        onSaved={(saved) => {
          const exists = items.some((item) => item.id === saved.id)
          onItemsChange(exists ? items.map((item) => (item.id === saved.id ? saved : item)) : [...items, saved])
          setKind(saved.kind)
          setEditing(null)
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
        <Button onPress={() => setEditing({ item: null })}>New {kind}</Button>
      </div>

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
            <span className="row-title">{item.title}</span>
            <span className="row-links">
              {item.links.map((link) => (
                <BrandIcon key={link.platform} brand={link.platform} label={link.platform} />
              ))}
            </span>
            <Button variant="secondary" onPress={() => setEditing({ item })}>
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
