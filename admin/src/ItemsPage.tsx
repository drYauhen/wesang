import { useState } from 'react'
import { useNavigate } from 'react-router'
import { BrandIcon, Button, Icon, Link, LinkButton, MenuItem, MenuSection, MenuSeparator, MoreMenu, SortableList, SplitButton, Thumbnail, ToggleButton, ToggleButtonGroup } from '@wesang/ui'
import type { ItemKind } from '@wesang/shared'
import { SONG_SOURCES, youtubeVideoId } from '@wesang/shared'
import { api, smallCoverUrl, titleOf, type AdminItem } from './api'
import { ConfirmModal } from './ConfirmModal'
import { NewSongDialog } from './NewSongDialog'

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
  // The item asked about stays while the modal closes (its title must not blink).
  const [deleting, setDeleting] = useState<AdminItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const navigate = useNavigate()
  const visible = items.filter((item) => item.kind === kind)
  const missingFrames = items.filter(
    (item) => item.frameKeys.length === 0 && item.links.some((link) => youtubeVideoId(link.url)),
  ).length
  const missingSmallCovers = items.filter((item) => item.thumbnailKey && !item.coverSmallKey).length

  /** New song asks: from a Drive song folder (filled from it) or empty; then its page opens. */
  const [isNewSongOpen, setNewSongOpen] = useState(false)
  function onSongCreated(song: AdminItem) {
    onItemsChange([...items, song])
    navigate(`/items/${song.id}`)
  }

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

  async function backfillSmallCovers() {
    setStatus('Making small covers…')
    try {
      const { filled, candidates } = await api.backfillSmallCovers()
      onItemsChange(await api.items())
      setStatus(`Small covers made for ${filled} of ${candidates} item${candidates === 1 ? '' : 's'}.`)
    } catch (cause) {
      setStatus(null)
      setError(cause instanceof Error ? cause.message : 'Could not make small covers.')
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
      setError(`Could not ${item.isPublished ? 'hide' : 'publish'} “${titleOf(item)}”.`)
    }
  }

  async function remove(item: AdminItem) {
    try {
      await api.deleteItem(item.id)
      onItemsChange(items.filter((candidate) => candidate.id !== item.id))
    } catch {
      setError(`Could not delete “${titleOf(item)}”.`)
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
          {missingSmallCovers > 0 && (
            <Button variant="secondary" isDisabled={status?.endsWith('…')} onPress={backfillSmallCovers}>
              Make small covers ({missingSmallCovers})
            </Button>
          )}
          {kind === 'song' ? (
            // From a Drive song folder or empty (the dialog asks), or started from a video already on a platform.
            <>
              <SplitButton
                onPress={() => setNewSongOpen(true)}
                menuLabel="New song from a platform"
                menu={SONG_SOURCES.filter((source) => !source.disabled).map((source) => (
                  <MenuItem key={source.id} id={source.id} href={`/items/import/${source.id}`} textValue={`From ${source.label}`}>
                    <BrandIcon brand={source.id} /> From {source.label}
                  </MenuItem>
                ))}
              >
                New song
              </SplitButton>
              <NewSongDialog songs={items} isOpen={isNewSongOpen} onOpenChange={setNewSongOpen} onCreated={onSongCreated} />
            </>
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
        getTextValue={(item) => titleOf(item)}
        onReorder={reorder}
        renderEmptyState={() => <p className="editor-hint">Nothing here yet.</p>}
      >
        {(item) => (
          <>
            {/* The picture and the title open the item. */}
            <Link className="row-open" href={`/items/${item.id}`}>
              <Thumbnail src={smallCoverUrl(item)} />
              <span className="row-title" data-hidden={item.isPublished ? undefined : ''}>
                {titleOf(item)}
              </span>
            </Link>
            {item.isPublished && <Icon name="eye" label="On the site" className="row-visible" />}
            <span className="row-links">
              {item.links.map((link) => (
                <BrandIcon key={link.platform} brand={link.platform} label={link.platform} />
              ))}
            </span>
            <MoreMenu
              aria-label={`${titleOf(item)} actions`}
              onAction={(key) => {
                if (key !== 'delete') return
                setDeleting(item)
                setIsDeleting(true)
              }}
            >
              {/* Hidden is a state of the item, not an action: a toggle. */}
              <MenuSection
                selectionMode="multiple"
                shouldCloseOnSelect
                selectedKeys={item.isPublished ? [] : ['hidden']}
                onSelectionChange={(keys) => {
                  const hidden = keys !== 'all' && keys.has('hidden')
                  if (hidden === item.isPublished) void togglePublished(item)
                }}
              >
                <MenuItem id="hidden" textValue="Hidden on the site">
                  Hidden on the site
                </MenuItem>
              </MenuSection>
              <MenuSeparator />
              <MenuSection>
                <MenuItem id="delete" textValue="Delete" isDanger>
                  <Icon name="trash" />
                  Delete…
                </MenuItem>
              </MenuSection>
            </MoreMenu>
          </>
        )}
      </SortableList>

      <ConfirmModal
        title={`Delete “${deleting ? titleOf(deleting) : ''}”?`}
        isOpen={isDeleting}
        onOpenChange={setIsDeleting}
        action="Delete"
        onConfirm={() => deleting && void remove(deleting)}
      >
        It goes from the admin and the site for good: its links, posts and their statistics, its videos’ binding and its images. Nothing is deleted on
        the platforms or on Google Drive.
      </ConfirmModal>
    </section>
  )
}
